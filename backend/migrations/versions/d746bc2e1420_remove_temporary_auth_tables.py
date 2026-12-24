"""Xóa bảng dữ liệu tạm; phiên đăng nhập không còn được lưu trong PostgreSQL."""
from alembic import op
import sqlalchemy as sa

revision = "d746bc2e1420"
down_revision = "c29b65d487e0"
branch_labels = None
depends_on = None


def upgrade():
    op.drop_table("GoogleOAuthStates")
    op.drop_index("ix_AuthSessions_UserId", table_name="AuthSessions")
    op.drop_table("AuthSessions")


def downgrade():
    op.create_table("AuthSessions", sa.Column("TokenHash", sa.String(64), primary_key=True),
        sa.Column("UserId", sa.BigInteger(), sa.ForeignKey("Users.MaND", ondelete="CASCADE"), nullable=False),
        sa.Column("ExpiresAt", sa.DateTime(timezone=True), nullable=False))
    op.create_index("ix_AuthSessions_UserId", "AuthSessions", ["UserId"])
    op.create_table("GoogleOAuthStates", sa.Column("StateHash", sa.String(64), primary_key=True),
        sa.Column("UserId", sa.BigInteger(), sa.ForeignKey("Users.MaND", ondelete="CASCADE"), nullable=False),
        sa.Column("VerifierEncrypted", sa.String(512), nullable=False),
        sa.Column("ExpiresAt", sa.DateTime(timezone=True), nullable=False))
