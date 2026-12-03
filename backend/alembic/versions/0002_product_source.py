"""product.source: where an unverified product came from (NULL = seed or typed by the user)

Revision ID: 0002
Revises: 0001
"""
from alembic import op
import sqlalchemy as sa

revision = '0002'
down_revision = '0001'
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column('product', sa.Column('source', sa.String(50), nullable=True))


def downgrade() -> None:
    op.drop_column('product', 'source')
