"""
Real-Time Chat WebSocket Endpoint and Connection Manager.
=========================================================
Endpoints:
  - WebSocket /api/chat/ws/{user_id} : Real-time bidirectional chat stream.
  - GET       /api/chat/messages     : Returns recent message history.
  - GET       /api/chat/stats        : Returns online connection count.
"""

from typing import Dict, List, Set, Any, Optional
from datetime import datetime, timezone
from collections import deque
import json
import logging
import os
import re
import time
import uuid
from fastapi import APIRouter, WebSocket, WebSocketDisconnect, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.db.session import SessionLocal, get_db
from app.core.config import settings
from app.core.security import decode_access_token
from app.api.deps import require_admin, get_optional_current_user, get_current_user
from app.models.user import User, UserRole
from app.models.support_ticket import SupportTicket
from app.models.tournament import Tournament, TournamentStatus, GameType
from app.schemas.support_ticket import (
    ChatAskPayload,
    ChatAskResponse,
    SupportTicketResponse,
    SupportTicketUpdate,
)

try:
    import google.generativeai as genai
except ImportError:
    genai = None

logger = logging.getLogger("chat")

router = APIRouter(prefix="/chat", tags=["Real-Time Chat & AI Support"])


class ConnectionManager:
    """
    Manages in-memory WebSocket connections and broadcasts messages.
    """
    def __init__(self, max_history: int = 50):
        # Maps user_id -> set of active WebSockets (supports multiple tabs)
        self.user_connections: Dict[str, Set[WebSocket]] = {}
        # Flat list of all active WebSockets for quick broadcasting
        self.all_connections: Set[WebSocket] = set()
        # In-memory circular buffer for recent messages
        self.history: deque = deque(maxlen=max_history)

    async def connect(self, websocket: WebSocket, user_id: str):
        await websocket.accept()
        self.all_connections.add(websocket)
        if user_id not in self.user_connections:
            self.user_connections[user_id] = set()
        self.user_connections[user_id].add(websocket)
        logger.info(f"WebSocket client connected: user_id={user_id}. Total active: {len(self.all_connections)}")

    def disconnect(self, websocket: WebSocket, user_id: str):
        self.all_connections.discard(websocket)
        if user_id in self.user_connections:
            self.user_connections[user_id].discard(websocket)
            if not self.user_connections[user_id]:
                del self.user_connections[user_id]
        # Safeguard: ensure socket is removed across all user mappings
        for uid, sockets in list(self.user_connections.items()):
            sockets.discard(websocket)
            if not sockets:
                del self.user_connections[uid]
        logger.info(f"WebSocket client disconnected: user_id={user_id}. Total active: {len(self.all_connections)}")

    async def broadcast_presence(self):
        """
        Broadcasts current live online presence count without polluting chat message history.
        """
        payload = {"type": "presence", "online_count": self.active_count}
        dead_connections = []
        for connection in list(self.all_connections):
            try:
                await connection.send_json(payload)
            except Exception:
                dead_connections.append(connection)
                self.all_connections.discard(connection)
                for uid, sockets in list(self.user_connections.items()):
                    sockets.discard(connection)
                    if not sockets:
                        del self.user_connections[uid]
                try:
                    await connection.close()
                except Exception:
                    pass

        for dead_conn in dead_connections:
            self.all_connections.discard(dead_conn)
            for uid, sockets in list(self.user_connections.items()):
                sockets.discard(dead_conn)
                if not sockets:
                    del self.user_connections[uid]

    async def broadcast(self, message: Dict[str, Any]):
        """
        Broadcasts message JSON to all connected clients.
        """
        # Append to in-memory history
        self.history.append(message)

        dead_connections = []
        for connection in list(self.all_connections):
            try:
                await connection.send_json(message)
            except Exception:
                dead_connections.append(connection)
                self.all_connections.discard(connection)
                for uid, sockets in list(self.user_connections.items()):
                    sockets.discard(connection)
                    if not sockets:
                        del self.user_connections[uid]
                try:
                    await connection.close()
                except Exception:
                    pass

        # Cleanup dead sockets
        for dead_conn in dead_connections:
            self.all_connections.discard(dead_conn)
            for uid, sockets in list(self.user_connections.items()):
                sockets.discard(dead_conn)
                if not sockets:
                    del self.user_connections[uid]

    async def send_personal_message(self, message: Dict[str, Any], websocket: WebSocket):
        try:
            await websocket.send_json(message)
        except Exception as e:
            logger.warning(f"Failed to send personal message: {e}")

    def get_history(self) -> List[Dict[str, Any]]:
        return list(self.history)

    @property
    def active_count(self) -> int:
        return len(self.all_connections)


manager = ConnectionManager(max_history=60)


def resolve_user_profile(user_id_str: str, token: Optional[str] = None) -> Dict[str, str]:
    """
    Looks up username and role in the database if user_id is numeric and verified via valid JWT token.
    Without a verified token matching the claimed user_id, identity strictly falls back to safe Spectator.
    """
    default_name = f"Spectator #{user_id_str[-4:] if len(user_id_str) >= 4 else user_id_str}"
    default_role = "player"

    try:
        claimed_id = int(user_id_str)
        # Verify caller identity against signed JWT
        if token:
            payload = decode_access_token(token)
            if payload:
                token_uid = payload.get("sub") or payload.get("id")
                if token_uid and int(token_uid) == claimed_id:
                    db = SessionLocal()
                    try:
                        user = db.query(User).filter(User.id == claimed_id).first()
                        if user and user.is_active:
                            name = user.name or user.username or user.email.split("@")[0]
                            role = user.role.value if hasattr(user.role, "value") else str(user.role)
                            return {
                                "username": name,
                                "role": role,
                                "game_id": user.game_id or "Competitor",
                            }
                    except Exception:
                        try:
                            db.rollback()
                        except Exception:
                            pass
                    finally:
                        try:
                            db.close()
                        except Exception:
                            pass
    except ValueError:
        if user_id_str.startswith("guest") or user_id_str.startswith("spectator"):
            return {
                "username": f"Spectator {user_id_str[-4:]}",
                "role": "player",
                "game_id": "Spectator",
            }
    except Exception as e:
        logger.error(f"Error resolving user profile: {e}")

    return {
        "username": default_name,
        "role": default_role,
        "game_id": "Competitor",
    }


@router.websocket("/ws/{user_id}")
async def chat_websocket_endpoint(
    websocket: WebSocket,
    user_id: str,
    token: str = Query(...),
):
    """
    WebSocket endpoint for real-time global esports chat.
    Path: /api/chat/ws/{user_id}?token={jwt_token}
    Mandatory authentication: JWT must be verified before websocket acceptance.
    """
    # 1. Reject immediately if token is missing or blank
    if not token or not token.strip():
        await websocket.close(code=status.WS_1008_POLICY_VIOLATION, reason="Authentication token is required")
        return

    # 2. Cryptographic JWT verification prior to websocket.accept()
    payload = decode_access_token(token.strip())
    if not payload:
        await websocket.close(code=status.WS_1008_POLICY_VIOLATION, reason="Invalid or expired authentication token")
        return

    # 3. Verify user in database
    token_uid = payload.get("sub") or payload.get("id")
    if not token_uid:
        await websocket.close(code=status.WS_1008_POLICY_VIOLATION, reason="Invalid token claims")
        return

    db = SessionLocal()
    try:
        user = db.query(User).filter(User.id == int(token_uid)).first()
        if not user or not user.is_active:
            await websocket.close(code=status.WS_1008_POLICY_VIOLATION, reason="User account is inactive or not found")
            return

        verified_name = user.name or user.username or user.email.split("@")[0]
        verified_role = user.role.value if hasattr(user.role, "value") else str(user.role)
        verified_game_id = user.game_id or "Competitor"
    except Exception:
        try:
            db.rollback()
        except Exception:
            pass
        raise
    finally:
        try:
            db.close()
        except Exception:
            pass

    profile = {
        "username": verified_name,
        "role": verified_role,
        "game_id": verified_game_id,
    }

    # 4. Accept connection only after successful verification
    await manager.connect(websocket, str(token_uid))
    # Broadcast updated presence immediately to all online clients
    await manager.broadcast_presence()

    # Send initial history to the newly connected client
    try:
        await manager.send_personal_message(
            {
                "type": "init",
                "user_id": user_id,
                "username": profile["username"],
                "role": profile["role"],
                "game_id": profile["game_id"],
                "history": manager.get_history(),
                "online_count": manager.active_count,
            },
            websocket,
        )
    except Exception as e:
        logger.error(f"Error sending init payload: {e}")

    # Rate limiter tracking: max 5 messages per 1.0 second window
    msg_timestamps = deque()
    MAX_MSGS_PER_SEC = 5
    WINDOW_SECONDS = 1.0

    try:
        while True:
            raw_data = await websocket.receive_text()
            if not raw_data:
                continue

            now = time.monotonic()
            # Evict timestamps outside the 1.0s window
            while msg_timestamps and (now - msg_timestamps[0]) > WINDOW_SECONDS:
                msg_timestamps.popleft()

            # Disconnect if client spams more than 5 messages per second
            if len(msg_timestamps) >= MAX_MSGS_PER_SEC:
                logger.warning(
                    f"Rate limit exceeded: user_id={user_id} spammed > 5 msgs/sec. Disconnecting."
                )
                try:
                    await websocket.send_json({
                        "type": "error",
                        "message": "Rate limit exceeded (max 5 messages per second). Disconnecting.",
                    })
                    await websocket.close(code=1008, reason="Rate limit exceeded")
                except Exception:
                    pass
                manager.disconnect(websocket, user_id)
                break

            msg_timestamps.append(now)

            # Locked to verified server-side profile identity
            msg_text = ""
            msg_username = profile["username"]
            msg_role = profile["role"]
            msg_game_id = profile["game_id"]

            try:
                parsed = json.loads(raw_data)
                if isinstance(parsed, dict):
                    # Graceful unsubscribe / presence removal
                    if parsed.get("type") in ("leave", "unsubscribe", "presence_leave"):
                        logger.info(f"Client requested graceful presence unregister: user_id={user_id}")
                        manager.disconnect(websocket, str(token_uid))
                        try:
                            await websocket.close(code=1000, reason="Client unsubscribed")
                        except Exception:
                            pass
                        break

                    msg_text = parsed.get("message") or parsed.get("text") or ""
                    # Allow non-elevated players to use their display name, but NEVER upgrade role
                    if parsed.get("username") and profile["role"] == "player":
                        custom_handle = str(parsed.get("username")).strip()
                        # Prevent spoofing official staff badges in nickname string
                        if custom_handle and not any(k in custom_handle.lower() for k in ["admin", "executive", "moderator", "phoenix staff", "founder"]):
                            msg_username = custom_handle[:30]
                else:
                    msg_text = str(parsed)
            except Exception:
                msg_text = raw_data

            msg_text = msg_text.strip()
            if not msg_text:
                continue

            # Limit message length for sanity and security
            if len(msg_text) > 500:
                msg_text = msg_text[:500]

            chat_payload = {
                "type": "message",
                "id": str(uuid.uuid4()),
                "user_id": str(user_id),
                "username": msg_username,
                "role": msg_role,
                "game_id": msg_game_id,
                "message": msg_text,
                "timestamp": datetime.now(timezone.utc).isoformat(),
            }

            await manager.broadcast(chat_payload)

    except WebSocketDisconnect:
        manager.disconnect(websocket, str(token_uid))
    except Exception as e:
        logger.warning(f"WebSocket connection error for user_id={user_id}: {e}")
        manager.disconnect(websocket, str(token_uid))
    finally:
        manager.disconnect(websocket, str(token_uid))
        await manager.broadcast_presence()


@router.get("/messages", summary="Fetch recent chat messages")
def get_chat_history() -> List[Dict[str, Any]]:
    """
    Returns the recent in-memory global chat messages.
    """
    return manager.get_history()


@router.get("/stats", summary="Fetch online chat stats")
def get_chat_stats() -> Dict[str, Any]:
    """
    Returns current active WebSocket connection counts.
    """
    return {
        "online_users": manager.active_count,
        "message_count": len(manager.history),
    }


# =========================================================================
# AI SUPPORT CHATBOT & ADMIN ESCALATION SYSTEM
# =========================================================================

ESCALATE_PROMPT_TRIGGER = "ESCALATE_TO_ADMIN"
ESCALATE_USER_NOTICE = (
    "I don't have the exact answer for that, but I have forwarded your question to the Admins. "
    "They will get back to you shortly!"
)

AI_SYSTEM_INSTRUCTION = (
    "You are the official Phoenix Legends AI Guide — a knowledgeable, friendly Football & Esports Assistant. "
    "You can answer ANY question related to:\n"
    "1. Real-world football (clubs, players, managers, tactics, formations, transfers, rules, competitions).\n"
    "2. EA Sports FC 27 & FC Mobile (meta formations, custom tactics, player roles, skill moves, OVR/squad building).\n"
    "3. Konami eFootball / PES (playstyles like Quick Counter, Long Ball Counter, Possession, Out Wide, manager boosters, player progression, formations).\n"
    "4. Phoenix Legends platform (live/upcoming tournaments from the provided context, 1v1/Co-op/Live Auction rules, UPI QR payment + screenshot verification, Dual-Game FC/PES Player Profile Card).\n\n"
    "Keep answers clear, structured, and helpful for gamers. "
    "Only reply with EXACTLY 'ESCALATE_TO_ADMIN' if the user has a personal account/payment/dispute issue needing human Admin review, "
    "asks something completely unrelated to football/gaming/esports, or requests anything illegal/harmful."
)


def _matches_any(text: str, keywords: list[str]) -> bool:
    """Match keywords with word boundaries so 'format' does not match 'formations'."""
    for kw in keywords:
        if re.search(rf"\b{re.escape(kw)}\b", text):
            return True
    return False


def _get_live_tournaments_summary(db: Optional[Session], game_filter: Optional[str] = None) -> str:
    """Fetch active/upcoming tournaments from the database for accurate AI responses."""
    if db is None:
        return (
            "Check the **Tournaments** page to view all live and upcoming EA Sports FC 27 "
            "and Konami eFootball (PES) events, prize pools, and registration details!"
        )
    query = db.query(Tournament).filter(
        Tournament.is_deleted == False,
        Tournament.status.in_([TournamentStatus.UPCOMING, TournamentStatus.ONGOING]),
    )
    if game_filter == "FC":
        query = query.filter(Tournament.game_type == GameType.FC)
    elif game_filter == "PES":
        query = query.filter(Tournament.game_type == GameType.PES)

    items = query.order_by(Tournament.start_date.asc()).limit(8).all()
    if not items:
        label = "EA Sports FC 27" if game_filter == "FC" else ("Konami eFootball (PES)" if game_filter == "PES" else "Phoenix Legends")
        return (
            f"There are currently **no open Upcoming or Ongoing {label} tournaments** right now.\n\n"
            "Keep an eye on the **Tournaments** page and join our **Phoenix Legends Family** WhatsApp community for the next tournament announcement!"
        )

    lines = []
    for t in items:
        g_label = "EA FC 27" if (t.game_type == GameType.FC or str(t.game_type).upper() == "FC") else "eFootball PES"
        fmt = "Live Auction" if t.is_auction or t.match_format == "auction" else (f"{t.team_size or 2}v{t.team_size or 2} Co-op" if t.match_format == "coop" else "1v1 Solo")
        fee_txt = "FREE" if not t.entry_fee else f"₹{t.entry_fee}"
        prize_txt = f"₹{int(t.prize_pool):,}" if t.prize_pool else "TBD"
        st_txt = t.status.value if hasattr(t.status, "value") else str(t.status)
        lines.append(f"• **{t.title}** ({g_label} • {fmt} • {st_txt}) — Entry: **{fee_txt}** | Prize Pool: **{prize_txt}**")

    header = f"Here are the current **{game_filter or 'Live & Upcoming'}** tournaments on Phoenix Legends:\n\n"
    footer = "\n\nOpen the **Tournaments** page to view rules and register (for paid events, scan the UPI QR and upload your payment screenshot)."
    return header + "\n".join(lines) + footer


def _handle_local_esports_fallback(question_lower: str, db: Optional[Session] = None) -> Optional[str]:
    """
    Intelligent tactical and rulebook fallback for Phoenix Legends esports queries
    when external LLM quota is exhausted or unreachable.
    """
    # Prohibited/illegal checks
    illegal_terms = [
        "hack", "cheat", "exploit", "steal", "ddos", "bomb", "kill", "drug",
        "pirate", "crack", "credit card", "bank account", "bypass"
    ]
    if _matches_any(question_lower, illegal_terms):
        return ESCALATE_PROMPT_TRIGGER

    # 1. Live Events, Tournaments, Schedule, Registration, Payment & Auctions (check BEFORE tactics!)
    if _matches_any(
        question_lower,
        [
            "event", "events", "tournament", "tournaments", "upcoming", "ongoing",
            "new", "live", "register", "registration", "join", "fee", "entry",
            "prize", "schedule", "bracket", "pay", "payment", "qr", "screenshot",
            "auction", "bid", "bidding",
        ],
    ):
        game_filter = None
        if _matches_any(question_lower, ["fc", "fc27", "fifa"]):
            game_filter = "FC"
        elif _matches_any(question_lower, ["pes", "efootball", "konami"]):
            game_filter = "PES"
        return _get_live_tournaments_summary(db, game_filter=game_filter)

    # 2. eFootball / PES tactics & tips (check before general FC formations so 'eFootball formations' hits PES)
    if _matches_any(
        question_lower,
        ["efootball", "pes", "possession", "quick counter", "long ball counter", "out wide", "konami"],
    ):
        return (
            "For competitive Konami eFootball (PES) gameplay on Phoenix Legends:\n\n"
            "• **Quick Counter (e.g. Xabi Alonso / Zeitzler):** Ideal for fast vertical transitions and aggressive high pressing.\n"
            "• **Long Ball Counter (LBC):** Best for tournament knockouts—keeps a compact low defensive block while launching rapid forward runs.\n"
            "• **Possession Game:** Great for patient buildup, sharp-touches, and overload triangles.\n"
            "• **Formations:** 4-2-1-3 and 4-1-2-3 (2 AMF) dominate current Division 1 setups.\n"
            "• **Manual Defending:** Master 'Match-Up' to cut passing lanes instead of over-committing with slide tackles."
        )

    # 3. EA FC tactics & formations
    if _matches_any(
        question_lower,
        ["formation", "formations", "tactic", "tactics", "meta", "4321", "4231", "4213", "press", "high press", "ovr", "tips", "squad"],
    ):
        return (
            "In competitive EA Sports FC 27, the dominant tournament meta favors balanced transitions and compact midfield control:\n\n"
            "• **4-2-1-3 / 4-3-2-1:** Premier attacking setups with quick inside-forward runs and strong central buildup.\n"
            "• **4-2-3-1 (2):** Top defensive stability with double CDMs on 'Deep-Lying Playmaker / Holding' to shut down counter-attacks.\n"
            "• **4-4-2 (Flat / Holding):** Strong wing-play balance and reliable two-striker link-up for Co-op and 1v1.\n"
            "• **Pressing & Build-Up:** Pair Balanced or Counter build-up with controlled 60–70 defensive line height to win turnovers without exposing space behind."
        )

    # 4. Rules & Formats (word-boundary match so 'formations' never triggers 'format')
    if _matches_any(question_lower, ["rule", "rules", "regulation", "regulations", "format", "formats", "match duration", "halves"]):
        return (
            "Welcome to Phoenix Legends! Here are our core competitive guidelines:\n\n"
            "• **Supported Games & Modes:** EA Sports FC 27 and Konami eFootball (PES) across 1v1 Individual, Co-op Team (2v2/3v3+), and Live Auction Draft formats.\n"
            "• **Match Format:** Standard competitive play (6-minute halves for EA Sports FC 27, 10-minute matches for Konami eFootball).\n"
            "• **Fair Play:** High-ping abuses, intentional disconnections, or glitch exploits lead to immediate disqualification.\n"
            "• **Results Verification:** Both participants must capture a clear post-match screenshot showing final stats & score.\n"
            "• **Knockouts:** Extra Time & Penalties decide tied elimination bracket matches.\n\n"
            "Check each tournament's 'Overview & Rules' tab (and attached PDF rulebook if available) for event-specific rules!"
        )

    # Unknown or outside bounds -> Trigger escalation
    return ESCALATE_PROMPT_TRIGGER


@router.post("/ask", response_model=ChatAskResponse, summary="Ask Phoenix Legends AI Esports Assistant")
def ask_ai_support(
    payload: ChatAskPayload,
    db: Session = Depends(get_db),
    current_user: Optional[User] = Depends(get_optional_current_user),
):
    """
    Submits a question to the Phoenix Legends AI Esports Assistant powered by Gemini.
    Strictly restricted to esports, rules, and football tactics.
    If the question is out of bounds or unanswered, automatically creates a SupportTicket
    and routes the issue directly to the tournament administrators.
    """
    raw_message = payload.message.strip()
    if not raw_message:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Message cannot be blank",
        )

    api_key = settings.GEMINI_API_KEY or os.getenv("GEMINI_API_KEY")
    ai_response_text: Optional[str] = None
    should_escalate = False

    if api_key and genai:
        try:
            genai.configure(api_key=api_key)
            # Candidate models in order of priority (active Gemini 2.5 / 2.0 / 1.5 models)
            candidate_models = [
                "gemini-2.5-flash",
                "gemini-2.5-flash-lite",
                "gemini-2.0-flash",
                "gemini-2.5-pro",
                "gemini-1.5-flash",
            ]
            for model_name in candidate_models:
                try:
                    model = genai.GenerativeModel(model_name, system_instruction=AI_SYSTEM_INSTRUCTION)
                    live_summary = _get_live_tournaments_summary(db)
                    prompt_with_context = (
                        f"Live Phoenix Legends Tournaments Context:\n{live_summary}\n\n"
                        f"User Question: {raw_message}"
                    )
                    response = model.generate_content(prompt_with_context)
                    if response and response.text:
                        ai_response_text = response.text.strip()
                        break
                except Exception as model_err:
                    err_msg = str(model_err)
                    # If model not found or deprecated, try next candidate
                    if "404" in err_msg or "not found" in err_msg or "no longer available" in err_msg:
                        continue
                    # If 429 quota reached, break to local fallback
                    if "429" in err_msg or "quota" in err_msg.lower():
                        logger.warning(f"Gemini API quota exceeded: {model_err}")
                        break
                    logger.warning(f"Error calling model {model_name}: {model_err}")
        except Exception as e:
            logger.error(f"Gemini configuration or execution exception: {e}")

    # If Gemini returned a response, check if it responded with ESCALATE_TO_ADMIN
    if ai_response_text:
        cleaned_upper = ai_response_text.upper()
        if ESCALATE_PROMPT_TRIGGER in cleaned_upper or cleaned_upper.strip() == ESCALATE_PROMPT_TRIGGER:
            should_escalate = True
    else:
        # Evaluate local esports helper fallback
        fallback_result = _handle_local_esports_fallback(raw_message.lower(), db=db)
        if fallback_result == ESCALATE_PROMPT_TRIGGER:
            should_escalate = True
        else:
            ai_response_text = fallback_result

    # If escalation was triggered by AI or fallback
    if should_escalate:
        user_id_val = current_user.id if current_user else None
        ticket = SupportTicket(
            user_id=user_id_val,
            question=raw_message,
            status="PENDING",
            admin_response=None,
        )
        db.add(ticket)
        db.commit()
        db.refresh(ticket)
        logger.info(f"Support ticket #{ticket.id} created for user_id={user_id_val}")

        return ChatAskResponse(
            response=ESCALATE_USER_NOTICE,
            escalated=True,
            ticket_id=ticket.id,
        )

    return ChatAskResponse(
        response=ai_response_text or ESCALATE_USER_NOTICE,
        escalated=False,
        ticket_id=None,
    )


# =========================================================================
# ADMIN SUPPORT TICKET MANAGEMENT
# =========================================================================

@router.get("/admin/tickets", response_model=List[SupportTicketResponse], summary="Fetch all support tickets (Admin)")
def get_all_support_tickets(
    ticket_status: Optional[str] = Query(None, alias="status", description="Filter by status (PENDING, RESOLVED, CLOSED)"),
    db: Session = Depends(get_db),
    admin_user: User = Depends(require_admin),
):
    """
    Admin-only endpoint to retrieve all escalated support tickets.
    """
    query = db.query(SupportTicket)
    if ticket_status:
        query = query.filter(SupportTicket.status == ticket_status.upper())

    tickets = query.order_by(SupportTicket.id.desc()).all()

    results = []
    for t in tickets:
        user_name = None
        if t.user:
            user_name = t.user.name or t.user.username or t.user.email
        results.append(
            SupportTicketResponse(
                id=t.id,
                user_id=t.user_id,
                question=t.question,
                status=t.status,
                admin_response=t.admin_response,
                created_at=t.created_at,
                updated_at=t.updated_at,
                user_name=user_name,
            )
        )
    return results


@router.put("/admin/tickets/{ticket_id}", response_model=SupportTicketResponse, summary="Update support ticket (Admin)")
def update_support_ticket(
    ticket_id: int,
    payload: SupportTicketUpdate,
    db: Session = Depends(get_db),
    admin_user: User = Depends(require_admin),
):
    """
    Admin-only endpoint to resolve or respond to a support ticket.
    """
    ticket = db.query(SupportTicket).filter(SupportTicket.id == ticket_id).first()
    if not ticket:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Support ticket #{ticket_id} not found",
        )

    if payload.status is not None:
        ticket.status = payload.status.upper()
    if payload.admin_response is not None:
        ticket.admin_response = payload.admin_response

    db.commit()
    db.refresh(ticket)

    user_name = None
    if ticket.user:
        user_name = ticket.user.name or ticket.user.username or ticket.user.email

    return SupportTicketResponse(
        id=ticket.id,
        user_id=ticket.user_id,
        question=ticket.question,
        status=ticket.status,
        admin_response=ticket.admin_response,
        created_at=ticket.created_at,
        updated_at=ticket.updated_at,
        user_name=user_name,
    )

