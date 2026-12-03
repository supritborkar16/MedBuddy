"""journal_event: hand-entered health journal (doctor visits, labs, pharmacy, notes)

Revision ID: 0003
Revises: 0002
"""
from alembic import op
import sqlalchemy as sa

revision = '0003'
down_revision = '0002'
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        'journal_event',
        sa.Column('id', sa.Integer(), primary_key=True),
        sa.Column('kind', sa.Enum('visit', 'lab', 'pharmacy', 'note', name='journal_kind'), nullable=False),
        sa.Column('event_date', sa.Date(), nullable=False),
        sa.Column('event_time', sa.String(5), nullable=True),
        sa.Column('title', sa.String(200), nullable=False),
        sa.Column('place', sa.String(200), nullable=True),
        sa.Column('details', sa.Text(), nullable=True),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
    )


def downgrade() -> None:
    op.drop_table('journal_event')
    sa.Enum(name='journal_kind').drop(op.get_bind())
