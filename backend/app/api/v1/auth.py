from hashlib import sha256
from typing import Annotated

from argon2.exceptions import InvalidHashError, VerificationError
from fastapi import APIRouter, Depends, Query, Response
from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.database import get_db
from app.core.dependencies import CurrentUser, get_current_user
from app.models.auth_session import AuthSession, GoogleOAuthState
from app.models.user import User
from app.schemas.auth import LinkGoogleRequest, LoginRequest as InternalLogin, RegisterRequest
from app.schemas.contract import (GoogleAuthUrl, GoogleLinkRequest, LoginRequest, RefreshRequest,
                                  TokenResponse, UserCreate, UserResponse, UserUpdate)
from app.services.task.auth import login, password_hasher, refresh_tokens, register_user
from app.services.task.google_oauth import authorization_url, link_google
from app.services.utility.errors import AppError, error_responses

router = APIRouter(tags=['Authentication'])
Db = Annotated[Session, Depends(get_db)]
Current = Annotated[CurrentUser, Depends(get_current_user)]


def token_response(result):
    return TokenResponse(access_token=result.access_token, refresh_token=result.refresh_token, expires_in=1800)


@router.post('/users', response_model=UserResponse, status_code=201, responses=error_responses(409, 422),
             operation_id='registerUser', openapi_extra={'x-task-service': ['TSK-06'], 'x-use-case': ['1.4.6']})
def register(request: UserCreate, db: Db):
    return register_user(db, RegisterRequest(email=request.email, ho_ten=request.full_name, mat_khau=request.password))


@router.post('/auth/login', response_model=TokenResponse, responses=error_responses(401, 422, 500),
             operation_id='login', openapi_extra={'x-task-service': ['TSK-01'], 'x-use-case': ['1.4.1']})
def authenticate(request: LoginRequest, db: Db):
    return token_response(login(db, InternalLogin(email=request.email, mat_khau=request.password)))


@router.post('/auth/refresh', response_model=TokenResponse, responses=error_responses(401, 422),
             openapi_extra={'x-task-service': ['TSK-01'], 'x-use-case': ['1.4.1']})
def refresh(request: RefreshRequest, db: Db):
    return token_response(refresh_tokens(db, request.refresh_token))


@router.get('/users/me', response_model=UserResponse, responses=error_responses(401),
            operation_id='getCurrentUser', openapi_extra={'x-task-service': ['TSK-06'], 'x-use-case': ['1.4.6']})
def me(user: Current, db: Db):
    return db.get(User, user.user_id)


@router.put('/users/me', response_model=UserResponse, responses=error_responses(400, 401, 422),
            operation_id='updateCurrentUser', openapi_extra={'x-task-service': ['TSK-06'], 'x-use-case': ['1.4.6']})
def update_me(request: UserUpdate, current: Current, db: Db):
    user = db.get(User, current.user_id)
    if request.old_password is not None:
        try:
            valid = password_hasher.verify(user.mat_khau_bam, request.old_password)
        except (VerificationError, InvalidHashError):
            valid = False
        if not valid:
            raise AppError(400)
        user.mat_khau_bam = password_hasher.hash(request.new_password)
        db.execute(delete(AuthSession).where(AuthSession.user_id == current.user_id))
    if request.full_name is not None:
        user.ho_ten = request.full_name
    db.commit()
    db.refresh(user)
    return user


@router.get('/auth/google', response_model=GoogleAuthUrl, responses=error_responses(401, 500),
            operation_id='getGoogleAuthUrl', openapi_extra={'x-task-service': ['TSK-01'], 'x-use-case': ['1.4.1']})
def google_url(user: Current, db: Db):
    result = authorization_url(db, user.user_id)
    return GoogleAuthUrl(authorization_url=result.url, state=result.state)


@router.post('/auth/google', response_model=UserResponse, responses=error_responses(400, 401, 409, 422, 500, 502),
             operation_id='linkGoogle', openapi_extra={'x-task-service': ['TSK-01'], 'x-use-case': ['1.4.1']})
def google_callback(request: GoogleLinkRequest, user: Current, db: Db):
    return link_google(db, user.user_id, LinkGoogleRequest(authorization_code=request.code,
                       redirect_uri=request.redirect_uri, state=request.state))


@router.delete('/auth/google', status_code=204, responses=error_responses(401),
               operation_id='unlinkGoogle', openapi_extra={'x-task-service': ['TSK-06'], 'x-use-case': ['1.4.6']})
def unlink_google(user: Current, db: Db):
    account = db.get(User, user.user_id)
    account.ma_tk_google = account.email_google = account.ma_lich_google = account.refresh_token = None
    db.execute(delete(GoogleOAuthState).where(GoogleOAuthState.user_id == user.user_id))
    db.commit()
    return Response(status_code=204)


# Local Google Cloud redirect already registered by the user; outside the 16-endpoint contract.
@router.get('/auth/google/callback', include_in_schema=False)
def google_redirect_callback(db: Db, response: Response,
                             code: Annotated[str, Query(min_length=1, max_length=4096)],
                             state: Annotated[str, Query(min_length=1, max_length=128)]):
    if not state.isascii():
        raise AppError(400)
    pending = db.scalar(select(GoogleOAuthState).where(
        GoogleOAuthState.state_hash == sha256(state.encode()).hexdigest()))
    if pending is None:
        raise AppError(400)
    link_google(db, pending.user_id, LinkGoogleRequest(
        authorization_code=code, redirect_uri=settings.GOOGLE_REDIRECT_URI or '', state=state))
    response.headers['Cache-Control'] = 'no-store'
    response.headers['Referrer-Policy'] = 'no-referrer'
    return {'status': 'linked'}
