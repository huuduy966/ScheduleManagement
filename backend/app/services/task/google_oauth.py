"""Liên kết Google với state một lần, PKCE và refresh token mã hóa."""
import base64
from hashlib import sha256
import secrets
from urllib.parse import urlencode, urlparse

import httpx
from cryptography.fernet import Fernet, InvalidToken
from pydantic import SecretStr
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.config import settings
from app.services.utility.temporary_store import lock, oauth_states, clear_google_states
from app.models.user import User
from app.services.entity import users as user_entity
from app.schemas.auth import GoogleAuthUrlDto, LinkGoogleRequest
from app.services.utility.errors import AppError
from app.services.utility.google_calendar_adapter import (
    GoogleCalendarAdapterService, get_google_calendar_adapter,
)

SCOPE = "openid email https://www.googleapis.com/auth/calendar"


def config():
    if not (settings.GOOGLE_CLIENT_ID and settings.GOOGLE_CLIENT_SECRET
            and settings.GOOGLE_REDIRECT_URI and settings.GOOGLE_TOKEN_ENCRYPTION_KEY):
        raise AppError(500)
    uri = urlparse(settings.GOOGLE_REDIRECT_URI)
    if (not uri.hostname or uri.username or uri.password or uri.fragment
            or not (uri.scheme == 'https' or (uri.scheme == 'http' and uri.hostname in ('localhost', '127.0.0.1', '::1')))):
        raise AppError(500)
    try:
        cipher = Fernet(settings.GOOGLE_TOKEN_ENCRYPTION_KEY.get_secret_value().encode('ascii'))
    except (ValueError, UnicodeError):
        raise AppError(500) from None
    return cipher


def personal_calendar(db: Session, user_id: int) -> tuple[str, GoogleCalendarAdapterService]:
    """Nhận ID từ CurrentUser. Client chỉ gọi mạng khi Task thực hiện đồng bộ."""
    user = user_entity.get_user(db, user_id)
    if user is None:
        raise AppError(401)
    if not (user.ma_tk_google and user.ma_lich_google and user.refresh_token):
        raise AppError("CHUA_LIEN_KET_GOOGLE")
    if not settings.GOOGLE_SYNC_ENABLED:
        raise AppError("LOI_GOOGLE")
    try:
        refresh = config().decrypt(user.refresh_token.encode()).decode()
    except (InvalidToken, UnicodeError):
        raise AppError("LOI_GOOGLE") from None
    if not refresh:
        raise AppError("LOI_GOOGLE")
    adapter = get_google_calendar_adapter(refresh_token=SecretStr(refresh))
    return user.ma_lich_google, adapter


def authorization_url(db: Session, user_id: int) -> GoogleAuthUrlDto:
    cipher = config()
    state = secrets.token_urlsafe(32)
    verifier = secrets.token_urlsafe(64)
    challenge = base64.urlsafe_b64encode(sha256(verifier.encode()).digest()).rstrip(b'=').decode()
    with lock:
        oauth_states[sha256(state.encode()).hexdigest()] = (user_id, cipher.encrypt(verifier.encode()).decode())
    params = dict(client_id=settings.GOOGLE_CLIENT_ID, redirect_uri=settings.GOOGLE_REDIRECT_URI,
                  response_type='code', scope=SCOPE, state=state, access_type='offline',
                  prompt='consent', code_challenge=challenge, code_challenge_method='S256')
    return GoogleAuthUrlDto(url='https://accounts.google.com/o/oauth2/v2/auth?' + urlencode(params), state=state)


def link_google(db: Session, user_id: int, request: LinkGoogleRequest) -> User:
    cipher = config()
    if request.redirect_uri != settings.GOOGLE_REDIRECT_URI or not request.state.isascii() or len(request.state) > 128:
        raise AppError(400)
    key = sha256(request.state.encode()).hexdigest()
    with lock:
        pending = oauth_states.get(key)
        if pending is None or pending[0] != user_id:
            raise AppError(400)
        del oauth_states[key]
    try:
        verifier = cipher.decrypt(pending[1].encode()).decode()
    except (InvalidToken, UnicodeError):
        raise AppError(500) from None
    try:
        with httpx.Client(timeout=10, follow_redirects=False) as client:
            token_response = client.post('https://oauth2.googleapis.com/token', data={
                'code': request.authorization_code, 'client_id': settings.GOOGLE_CLIENT_ID,
                'client_secret': settings.GOOGLE_CLIENT_SECRET.get_secret_value(),
                'redirect_uri': settings.GOOGLE_REDIRECT_URI, 'grant_type': 'authorization_code',
                'code_verifier': verifier})
            if token_response.status_code == 400:
                try:
                    error = token_response.json()
                    if isinstance(error, dict) and error.get('error') == 'invalid_grant':
                        raise AppError(400)
                except ValueError:
                    pass
            token_response.raise_for_status()
            tokens = token_response.json()
            if not isinstance(tokens, dict):
                raise AppError(502)
            access_token = tokens.get('access_token')
            if not isinstance(access_token, str) or not access_token:
                raise AppError(502)
            profile_response = client.get('https://openidconnect.googleapis.com/v1/userinfo',
                                          headers={'Authorization': 'Bearer ' + access_token})
            profile_response.raise_for_status()
            profile = profile_response.json()
            calendar_response = client.get('https://www.googleapis.com/calendar/v3/calendars/primary',
                                           headers={'Authorization': 'Bearer ' + access_token})
            calendar_response.raise_for_status()
            calendar = calendar_response.json()
    except (httpx.HTTPError, ValueError, TypeError):
        raise AppError(502) from None
    if not isinstance(profile, dict) or not isinstance(calendar, dict) or not isinstance(tokens.get('scope'), str):
        raise AppError(502)
    google_id, email, refresh = profile.get('sub'), profile.get('email'), tokens.get('refresh_token')
    calendar_id = calendar.get('id')
    scopes = tokens['scope'].split()
    if (not isinstance(google_id, str) or not google_id or not isinstance(email, str)
            or profile.get('email_verified') is not True
            or not isinstance(calendar_id, str) or not calendar_id
            or 'https://www.googleapis.com/auth/calendar' not in scopes):
        raise AppError(502)
    user = user_entity.get_user(db, user_id)
    if user is None:
        raise AppError(401)
    if user.ma_tk_google and user.ma_tk_google != google_id:
        raise AppError(409)
    if not isinstance(refresh, str) or not refresh:
        if not (user.ma_tk_google == google_id and user.refresh_token):
            raise AppError(502)
    else:
        user.refresh_token = cipher.encrypt(refresh.encode()).decode()
    user.ma_tk_google = google_id
    user.email_google = email
    user.ma_lich_google = calendar_id
    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        if getattr(exc.orig, 'sqlstate', None) == '23505':
            raise AppError(409) from None
        raise
    db.refresh(user)
    return user


def pending_user(state: str, *, discard: bool = False) -> int | None:
    if not state.isascii() or len(state) > 128:
        return None
    with lock:
        key = sha256(state.encode()).hexdigest()
        pending = oauth_states.pop(key, None) if discard else oauth_states.get(key)
        return pending[0] if pending else None


def unlink_google(db: Session, user_id: int) -> None:
    user = user_entity.get_user(db, user_id)
    user.ma_tk_google = user.email_google = user.ma_lich_google = user.refresh_token = None
    try:
        db.commit()
    except Exception:
        db.rollback()
        raise
    clear_google_states(user_id)
