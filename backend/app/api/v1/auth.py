from typing import Annotated
from urllib.parse import urlencode, urlparse
from fastapi import APIRouter, Depends, Response
from fastapi.responses import RedirectResponse
from sqlalchemy.orm import Session
from app.core.config import settings
from app.core.database import get_db
from app.core.dependencies import CurrentUser, get_current_user
from app.schemas.auth import AuthResponse, GoogleAuthUrlDto, LinkGoogleRequest, LoginRequest, RefreshTokenRequest, RegisterRequest
from app.schemas.user import UpdateProfileRequest, UserDto
from app.services.task.auth import login, refresh_tokens, register_user, update_profile
from app.services.task.google_oauth import authorization_url, link_google, pending_user, unlink_google
from app.services.utility.errors import AppError, error_responses

router = APIRouter(tags=['Authentication'])
Db = Annotated[Session, Depends(get_db)]
Current = Annotated[CurrentUser, Depends(get_current_user)]


def _direct_google_callback() -> bool:
    return urlparse(settings.GOOGLE_REDIRECT_URI or '').path == settings.API_PREFIX + '/auth/google/callback'


@router.post('/auth/register', response_model=UserDto, status_code=201, responses=error_responses(400, 409), operation_id='registerUser', openapi_extra={'x-task-service': ['TSK-06'], 'x-use-case': ['1.4.6']})
def register(request: RegisterRequest, db: Db):
    return register_user(db, request)

@router.post('/auth/login', response_model=AuthResponse, responses=error_responses(400, 401, 500), operation_id='login', openapi_extra={'x-task-service': ['TSK-01'], 'x-use-case': ['1.4.1']})
def authenticate(request: LoginRequest, db: Db):
    return login(db, request)

@router.post('/auth/refresh', response_model=AuthResponse, responses=error_responses(400, 401),
             operation_id='refreshToken',
             openapi_extra={'x-task-service': ['TSK-01'], 'x-use-case': ['1.4.1']})
def refresh(request: RefreshTokenRequest, db: Db):
    return refresh_tokens(db, request.refresh_token)

@router.get('/users/me', response_model=UserDto, responses=error_responses(401), operation_id='getCurrentUser', openapi_extra={'x-task-service': ['TSK-06'], 'x-use-case': ['1.4.6']})
def me(user: Current, db: Db):
    from app.services.entity.users import get_user
    return get_user(db, user.user_id)

@router.put('/users/me', response_model=UserDto, responses=error_responses(400, 401), operation_id='updateCurrentUser', openapi_extra={'x-task-service': ['TSK-06'], 'x-use-case': ['1.4.6']})
def update_me(request: UpdateProfileRequest, current: Current, db: Db):
    return update_profile(db, current.user_id, request)

@router.get('/auth/google/link', response_model=GoogleAuthUrlDto, responses=error_responses(401, 500), operation_id='getGoogleAuthUrl', openapi_extra={'x-task-service': ['TSK-01'], 'x-use-case': ['1.4.1']})
def google_url(user: Current, db: Db):
    return authorization_url(db, user.user_id)

@router.post('/auth/google/link', response_model=UserDto, responses=error_responses(400, 401, 409, 500, 502), operation_id='linkGoogle', openapi_extra={'x-task-service': ['TSK-01'], 'x-use-case': ['1.4.1']})
def google_callback(request: LinkGoogleRequest, user: Current, db: Db):
    if _direct_google_callback():
        raise AppError(400)
    return link_google(db, user.user_id, request)

@router.delete('/auth/google/link', status_code=204, responses=error_responses(401), operation_id='unlinkGoogle', openapi_extra={'x-task-service': ['TSK-06'], 'x-use-case': ['1.4.6']})
def unlink(user: Current, db: Db):
    unlink_google(db, user.user_id)
    return Response(status_code=204)

@router.get('/auth/google/callback', include_in_schema=False)
def google_redirect_callback(db: Db, state: str = '', code: str = '', error: str | None = None):
    if not _direct_google_callback():
        raise AppError(400)

    # Chỉ trả state đã dùng một lần, không chuyển mã Google hay lỗi gốc sang web.
    invalid_code = error is not None or not 1 <= len(code) <= 4096
    user_id = pending_user(state, discard=invalid_code)
    if user_id is None:
        result = {'result': 'invalid'}
    elif invalid_code:
        result = {'result': 'denied' if error == 'access_denied' else 'failed', 'state': state}
    else:
        try:
            link_google(db, user_id, LinkGoogleRequest(
                authorization_code=code, redirect_uri=settings.GOOGLE_REDIRECT_URI or '', state=state))
            result = {'result': 'linked', 'state': state}
        except AppError:
            result = {'result': 'failed', 'state': state}

    return RedirectResponse(
        settings.GOOGLE_FRONTEND_ORIGIN + '/oauth/google/complete#' + urlencode(result),
        status_code=303,
        headers={'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer'},
    )
