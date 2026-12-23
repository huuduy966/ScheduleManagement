"""Store revocable system refresh sessions separately from Google tokens."""
from alembic import op
import sqlalchemy as sa

revision = "b25e3a645c7d"
down_revision = "a0b513fd138b"
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        "AuthSessions",
        sa.Column("TokenHash", sa.String(64), primary_key=True),
        sa.Column("UserId", sa.BigInteger(), sa.ForeignKey("Users.MaND", ondelete="CASCADE"), nullable=False),
        sa.Column("ExpiresAt", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_AuthSessions_UserId", "AuthSessions", ["UserId"])


def downgrade():
    op.drop_index("ix_AuthSessions_UserId", table_name="AuthSessions")
    op.drop_table("AuthSessions")
