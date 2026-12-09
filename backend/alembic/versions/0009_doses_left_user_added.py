"""medication.doses_left (pack count for running-low reminders) and product.user_added (marks "Not listed" entries,
so Settings → Delete all my data can remove them without touching the seed or the catalogue)

Revision ID: 0009
Revises: 0008
"""
from alembic import op
import sqlalchemy as sa

revision = '0009'
down_revision = '0008'
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column('medication', sa.Column('doses_left', sa.Integer()))
    op.add_column('product', sa.Column('user_added', sa.Boolean(), nullable=False, server_default=sa.false()))


def downgrade() -> None:
    op.drop_column('product', 'user_added')
    op.drop_column('medication', 'doses_left')
