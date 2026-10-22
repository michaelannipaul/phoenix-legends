"""
Global Rate Limiter Configuration using slowapi.
=================================================
Provides IP-based request throttling to prevent brute-force and DoS attacks.
"""

from slowapi import Limiter
from slowapi.util import get_remote_address

# Default IP-based rate limiter
limiter = Limiter(key_func=get_remote_address)
