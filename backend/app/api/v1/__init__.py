"""
API v1 Router Aggregator.
=========================
Combines all v1 domain routers (auth, tournaments, matches, announcements) under /api.
"""

from fastapi import APIRouter
from app.api.v1.auth import router as auth_router
from app.api.v1.tournaments import router as tournaments_router, admin_router as admin_tournaments_router
from app.api.v1.announcements import router as announcements_router
from app.api.v1.matches import router as matches_router
from app.api.v1.chat import router as chat_router
from app.api.v1.settings import router as settings_router
from app.api.v1.auction import router as auction_router
from app.api.v1.support import router as support_router

api_router = APIRouter()
api_router.include_router(auth_router)
api_router.include_router(tournaments_router)
api_router.include_router(admin_tournaments_router)
api_router.include_router(announcements_router)
api_router.include_router(matches_router)
api_router.include_router(chat_router)
api_router.include_router(settings_router)
api_router.include_router(auction_router)
api_router.include_router(support_router)

