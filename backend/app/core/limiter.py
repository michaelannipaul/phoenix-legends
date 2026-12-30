"""
Global Rate Limiter Configuration using slowapi.
=================================================
Provides proxy-aware IP-based request throttling to prevent brute-force and DoS attacks
without falsely lumping all users behind Render/Cloudflare into one bucket.
"""

from fastapi import Request
from slowapi import Limiter
from slowapi.util import get_remote_address


def get_real_client_ip(request: Request) -> str:
    """Extract the real client IP behind reverse proxies (Render, Cloudflare, Vercel)."""
    cf_ip = request.headers.get("cf-connecting-ip")
    if cf_ip and cf_ip.strip():
        return cf_ip.strip()

    xff = request.headers.get("x-forwarded-for")
    if xff and xff.strip():
        # Leftmost IP is the original client
        first_ip = xff.split(",")[0].strip()
        if first_ip:
            return first_ip

    real_ip = request.headers.get("x-real-ip")
    if real_ip and real_ip.strip():
        return real_ip.strip()

    return get_remote_address(request)


# Proxy-aware IP-based rate limiter
limiter = Limiter(key_func=get_real_client_ip)
