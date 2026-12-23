from datetime import datetime

from sqlalchemy import DateTime, ForeignKey, String
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base


class AuthSession(Base):
    __tablename__ = "AuthSessions"

    token_hash: Mapped[str] = mapped_column("TokenHash", String(64), primary_key=True)
    user_id: Mapped[int] = mapped_column("UserId", ForeignKey("Users.MaND", ondelete="CASCADE"), index=True)
    expires_at: Mapped[datetime] = mapped_column("ExpiresAt", DateTime(timezone=True))


class GoogleOAuthState(Base):
    __tablename__ = "GoogleOAuthStates"

    state_hash: Mapped[str] = mapped_column("StateHash", String(64), primary_key=True)
    user_id: Mapped[int] = mapped_column("UserId", ForeignKey("Users.MaND", ondelete="CASCADE"))
    verifier_encrypted: Mapped[str] = mapped_column("VerifierEncrypted", String(512))
    expires_at: Mapped[datetime] = mapped_column("ExpiresAt", DateTime(timezone=True))
