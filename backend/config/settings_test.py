"""HTTP-only test transport; the database remains PostgreSQL and Django isolates it."""
from .settings import *  # noqa: F403

SECURE_SSL_REDIRECT = False
SESSION_COOKIE_SECURE = False
CSRF_COOKIE_SECURE = False
CORS_ALLOWED_ORIGINS = ['http://localhost:5173', 'http://localhost:5174']
CSRF_TRUSTED_ORIGINS = CORS_ALLOWED_ORIGINS
