"""interaction_review: "reviewed with my doctor" notes on a finding (personal layer)

Revision ID: 0006
Revises: 0005
"""
from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects.postgresql import JSONB

revision = '0006'
down_revision = '0005'
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        'interaction_review',
        sa.Column('id', sa.Integer(), primary_key=True),
        sa.Column('rule_id', sa.Integer(), sa.ForeignKey('interaction_rule.id'), nullable=False),
        sa.Column('medication_a_id', sa.Integer(), sa.ForeignKey('medication.id', ondelete='CASCADE'), nullable=False),
        sa.Column('medication_b_id', sa.Integer(), sa.ForeignKey('medication.id', ondelete='CASCADE'), nullable=False),
        sa.Column('reviewer_name', sa.String(200), nullable=False),
        sa.Column('reviewer_role', sa.Enum('doctor', 'pharmacist', name='reviewer_role'), nullable=False),
        sa.Column('reviewed_on', sa.Date(), nullable=False),
        sa.Column('plan_text', sa.Text(), nullable=False),
        sa.Column('rule_dataset_version', sa.String(50), nullable=False),
        sa.Column('rule_severity', sa.String(20), nullable=False),
        sa.Column('medication_snapshot', JSONB(), nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
    )
    op.create_index('ix_interaction_review_rule', 'interaction_review', ['rule_id'])


def downgrade() -> None:
    op.drop_table('interaction_review')
    op.execute('DROP TYPE reviewer_role')
