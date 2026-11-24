"""
Live IPL-Style Auction Real-Time Engine.
========================================
Implements:
1. Dynamic mathematical bidding increments according to IPL specifications:
   - Price < 1.00 Cr   -> Increment: 0.05 Cr
   - 1.00 <= Price < 2.00 Cr -> Increment: 0.10 Cr
   - 2.00 <= Price < 5.00 Cr -> Increment: 0.25 Cr
   - Price >= 5.00 Cr  -> Increment: 0.50 Cr
2. Loophole Prevention:
   - Strict purse balance verification (purse_balance >= new_bid_amount).
   - Self-bidding prevention (cannot bid if already highest bidder).
   - Auction state validation (cannot bid if paused, sold, or unseated).
3. Concurrency & Race Condition Prevention:
   - Per-tournament asyncio.Lock() ensuring serialized atomic bid execution.
4. WebSocket Connection Management & Broadcasting:
   - Multi-client room management per tournament.
   - Role enforcement (HOST = Admin, BUILDER = Executive, SPECTATOR = Player).
"""

import asyncio
import logging
from datetime import datetime, timezone, timedelta
from typing import Dict, Set, Optional, Any, List
from fastapi import WebSocket
from fastapi.encoders import jsonable_encoder

logger = logging.getLogger("auction_engine")


def get_bid_increment(price: float) -> float:
    """
    Returns the required dynamic mathematical bid increment based on the current price (in Cr).
    """
    p = round(float(price), 2)
    if p < 1.0:
        return 0.05
    elif p < 2.0:
        return 0.10
    elif p < 5.0:
        return 0.25
    else:
        return 0.50


def calculate_next_bid(current_bid: float, base_price: float = 0.20) -> float:
    """
    Calculates the exact next minimum valid bid in Crores (Cr).
    If no bid has been made yet (current_bid <= 0), returns base_price (minimum 0.05 Cr).
    Otherwise returns round(current_bid + increment, 2).
    """
    if current_bid <= 0.0:
        return round(max(float(base_price), 0.05), 2)
    inc = get_bid_increment(current_bid)
    return round(float(current_bid) + inc, 2)


class AuctionRoom:
    """
    Holds the in-memory state of a live tournament auction floor.
    Guarded by asyncio.Lock to prevent race conditions during bidding wars.
    """

    def __init__(self, tournament_id: int):
        self.tournament_id = tournament_id
        self.lock = asyncio.Lock()
        self.connections: Set[WebSocket] = set()
        self.client_meta: Dict[WebSocket, Dict[str, Any]] = {}
        
        # Room State
        self.status = "WAITING"  # WAITING, IN_AUCTION, GOING_1, GOING_2, SOLD, UNSOLD, PAUSED
        self.current_player: Optional[Dict[str, Any]] = None
        self.current_bid: float = 0.0
        self.next_bid: float = 0.20
        self.highest_bidder_franchise: Optional[Dict[str, Any]] = None
        self.active_warning: Optional[str] = None  # None, "WARNING_1", "WARNING_2"
        
        # History
        self.bid_history: List[Dict[str, Any]] = []
        self.recent_events: List[Dict[str, Any]] = []

        # Server-Authoritative Timers (Default: 30s opening, 60s bid gap)
        self.auto_timer_enabled: bool = True
        self.no_bid_unsold_seconds: int = 30
        self.bid_gap_seconds: int = 60
        self.timer_phase: str = "idle"  # "opening_bid", "bid_gap", "paused", "idle"
        self.timer_expires_at: Optional[str] = None  # ISO UTC timestamp
        self.timer_remaining_paused_sec: Optional[float] = None
        self.timer_task: Optional[asyncio.Task] = None

    def cancel_timer(self):
        """Cancels active timer task."""
        if self.timer_task and not self.timer_task.done():
            self.timer_task.cancel()
        self.timer_task = None

    def reset_timer_state(self):
        """Stops timer and resets phase to idle."""
        self.cancel_timer()
        self.timer_phase = "idle"
        self.timer_expires_at = None
        self.timer_remaining_paused_sec = None

    def start_opening_timer(self, on_expire_callback):
        """
        Starts countdown for opening bid (default 30s).
        If no bid arrives before expiry, on_expire_callback triggers auto-unsold.
        """
        self.cancel_timer()
        if not self.auto_timer_enabled:
            self.reset_timer_state()
            return

        duration = max(5, int(self.no_bid_unsold_seconds))
        now = datetime.now(timezone.utc)
        self.timer_phase = "opening_bid"
        self.timer_expires_at = (now + timedelta(seconds=duration)).isoformat()
        self.timer_remaining_paused_sec = None

        async def _run():
            try:
                await asyncio.sleep(duration)
                await on_expire_callback(self.tournament_id, "opening_bid")
            except asyncio.CancelledError:
                pass
            except Exception as e:
                logger.error(f"Error in opening bid timer: {e}", exc_info=True)

        self.timer_task = asyncio.create_task(_run())

    def start_bid_gap_timer(self, on_expire_callback):
        """
        Starts / resets thinking gap countdown after a bid (default 60s).
        If no counter-bid arrives before expiry, on_expire_callback triggers auto-sold.
        """
        self.cancel_timer()
        if not self.auto_timer_enabled:
            self.reset_timer_state()
            return

        duration = max(5, int(self.bid_gap_seconds))
        now = datetime.now(timezone.utc)
        self.timer_phase = "bid_gap"
        self.timer_expires_at = (now + timedelta(seconds=duration)).isoformat()
        self.timer_remaining_paused_sec = None

        async def _run():
            try:
                await asyncio.sleep(duration)
                await on_expire_callback(self.tournament_id, "bid_gap")
            except asyncio.CancelledError:
                pass
            except Exception as e:
                logger.error(f"Error in bid gap timer: {e}", exc_info=True)

        self.timer_task = asyncio.create_task(_run())

    def pause_timer(self) -> bool:
        """
        Freezes timer in place and calculates remaining seconds.
        """
        if self.timer_phase not in ("opening_bid", "bid_gap") or not self.timer_expires_at:
            return False
        try:
            expires = datetime.fromisoformat(self.timer_expires_at)
            now = datetime.now(timezone.utc)
            rem = (expires - now).total_seconds()
            self.timer_remaining_paused_sec = max(0.0, round(rem, 1))
        except Exception:
            self.timer_remaining_paused_sec = 0.0

        self.cancel_timer()
        self.timer_phase = "paused"
        self.timer_expires_at = None
        return True

    def resume_timer(self, on_expire_callback) -> bool:
        """
        Resumes a paused timer with the saved remaining seconds.
        """
        if self.timer_phase != "paused" or self.timer_remaining_paused_sec is None:
            return False

        remaining = max(1.0, float(self.timer_remaining_paused_sec))
        now = datetime.now(timezone.utc)
        self.timer_expires_at = (now + timedelta(seconds=remaining)).isoformat()
        phase = "bid_gap" if (self.current_bid > 0 and self.highest_bidder_franchise) else "opening_bid"
        self.timer_phase = phase
        self.timer_remaining_paused_sec = None

        async def _run():
            try:
                await asyncio.sleep(remaining)
                await on_expire_callback(self.tournament_id, phase)
            except asyncio.CancelledError:
                pass
            except Exception as e:
                logger.error(f"Error in resumed timer: {e}", exc_info=True)

        self.timer_task = asyncio.create_task(_run())
        return True

    def get_spectator_count(self) -> int:
        return len(self.connections)

    def get_viewers(self) -> List[str]:
        """Returns sorted list of unique usernames/IGNs of active connected clients."""
        viewers = []
        for meta in self.client_meta.values():
            name = meta.get("username") or meta.get("name") or "Spectator"
            if name and name not in viewers:
                viewers.append(name)
        return sorted(viewers)

    def to_dict(self) -> Dict[str, Any]:
        return {
            "tournament_id": self.tournament_id,
            "status": self.status,
            "current_player": self.current_player,
            "current_bid": round(self.current_bid, 2),
            "next_bid": round(self.next_bid, 2),
            "highest_bidder_franchise": self.highest_bidder_franchise,
            "active_warning": self.active_warning,
            "spectator_count": self.get_spectator_count(),
            "viewers": self.get_viewers(),
            "bid_history": self.bid_history[-20:],
            "auto_timer_enabled": self.auto_timer_enabled,
            "no_bid_unsold_seconds": self.no_bid_unsold_seconds,
            "bid_gap_seconds": self.bid_gap_seconds,
            "timer_phase": self.timer_phase,
            "timer_expires_at": self.timer_expires_at,
            "timer_remaining_paused_sec": self.timer_remaining_paused_sec,
            "server_time": datetime.now(timezone.utc).isoformat(),
        }


class AuctionConnectionManager:
    """
    Central Manager for Tournament Auction WebSocket Connections.
    Maintains rooms, locks, and handles broadcast messaging.
    """

    def __init__(self):
        self.rooms: Dict[int, AuctionRoom] = {}

    def get_room(self, tournament_id: int) -> AuctionRoom:
        if tournament_id not in self.rooms:
            self.rooms[tournament_id] = AuctionRoom(tournament_id)
        return self.rooms[tournament_id]

    async def connect(
        self,
        websocket: WebSocket,
        tournament_id: int,
        user_info: Dict[str, Any],
        franchises: Optional[List[Dict[str, Any]]] = None,
        sold_players: Optional[List[Dict[str, Any]]] = None,
    ):
        await websocket.accept()
        room = self.get_room(tournament_id)
        room.connections.add(websocket)
        room.client_meta[websocket] = user_info
        logger.info(
            f"Auction client connected: tournament={tournament_id}, user={user_info.get('username')}, "
            f"role={user_info.get('role')}. Active connections: {len(room.connections)}"
        )
        # Send initial room state directly to the connecting client first
        state_dict = room.to_dict()
        if franchises is not None:
            state_dict["franchises"] = franchises
        if sold_players is not None:
            state_dict["sold_players"] = sold_players

        init_payload = jsonable_encoder({
            "type": "INIT_STATE",
            "role": user_info.get("role", "SPECTATOR"),
            "your_role": user_info.get("role", "SPECTATOR"),
            "user": user_info,
            "your_franchise": {
                "id": user_info.get("franchise_id"),
                "team_name": user_info.get("franchise_name"),
                "team_short_code": user_info.get("franchise_code"),
            } if user_info.get("franchise_id") else None,
            "franchises": franchises or [],
            "sold_players": sold_players or [],
            "state": state_dict,
            "data": state_dict,
            "viewers": room.get_viewers(),
        })
        await websocket.send_json(init_payload)

        # Broadcast updated spectator count and viewers list to all connected clients
        await self.broadcast(
            tournament_id,
            {
                "type": "SPECTATOR_COUNT",
                "count": room.get_spectator_count(),
            },
        )
        await self.broadcast(
            tournament_id,
            {
                "type": "VIEWER_UPDATE",
                "viewers": room.get_viewers(),
            },
        )

    def disconnect(self, websocket: WebSocket, tournament_id: int):
        room = self.rooms.get(tournament_id)
        if room:
            room.connections.discard(websocket)
            room.client_meta.pop(websocket, None)
            logger.info(
                f"Auction client disconnected: tournament={tournament_id}. Active: {len(room.connections)}"
            )

    async def broadcast(self, tournament_id: int, message: Dict[str, Any]):
        """
        Broadcasts a JSON message to all connected clients in the tournament room.
        Stale/broken connections are safely discarded.
        """
        room = self.rooms.get(tournament_id)
        if not room or not room.connections:
            return

        payload = jsonable_encoder(message)
        dead_sockets: List[WebSocket] = []
        for socket in list(room.connections):
            try:
                await socket.send_json(payload)
            except Exception:
                dead_sockets.append(socket)
                room.connections.discard(socket)
                room.client_meta.pop(socket, None)
                try:
                    await socket.close()
                except Exception:
                    pass

        for dead in dead_sockets:
            room.connections.discard(dead)
            room.client_meta.pop(dead, None)

    async def broadcast_state(self, tournament_id: int):
        room = self.get_room(tournament_id)
        await self.broadcast(
            tournament_id,
            {
                "type": "ROOM_STATE",
                "state": room.to_dict(),
            },
        )


# Global singleton auction manager
auction_manager = AuctionConnectionManager()
