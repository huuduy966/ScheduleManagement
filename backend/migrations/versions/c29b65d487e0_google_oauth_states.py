"""Persist one-time Google OAuth state and PKCE verifier."""
from alembic import op
import sqlalchemy as sa

revision = "c29b65d487e0"
down_revision = "b25e3a645c7d"
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        "GoogleOAuthStates",
        sa.Column("StateHash", sa.String(64), primary_key=True),
        sa.Column("UserId", sa.BigInteger(), sa.ForeignKey("Users.MaND", ondelete="CASCADE"), nullable=False),
        sa.Column("VerifierEncrypted", sa.String(512), nullable=False),
        sa.Column("ExpiresAt", sa.DateTime(timezone=True), nullable=False),
    )


def downgrade():
    op.drop_table("GoogleOAuthStates")
