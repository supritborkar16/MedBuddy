"""interaction_rule: citation, licence and reviewer columns (all nullable)

Revision ID: 0005
Revises: 0004
"""
from alembic import op
import sqlalchemy as sa

revision = '0005'
down_revision = '0004'
branch_labels = None
depends_on = None

COLUMNS = [
    ('citation_text', sa.Text()),
    ('citation_url', sa.String(500)),
    ('pmid', sa.String(20)),
    ('licence', sa.String(100)),
    ('reviewed_by', sa.String(200)),
    ('reviewed_on', sa.Date()),
]


def upgrade() -> None:
    for name, type_ in COLUMNS:
        op.add_column('interaction_rule', sa.Column(name, type_, nullable=True))


def downgrade() -> None:
    for name, _ in reversed(COLUMNS):
        op.drop_column('interaction_rule', name)
