"""drop the interaction checker (moved to the medbuddy-interactions project): rules, review notes, check_outcome

Revision ID: 0007
Revises: 0006
"""
from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects.postgresql import JSONB

revision = '0007'
down_revision = '0006'
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.drop_table('interaction_review')
    op.execute('DROP TYPE reviewer_role')
    op.drop_table('interaction_rule')
    op.execute('DROP TYPE subject_type')
    op.drop_column('medication', 'check_outcome')
    # The rule datasets' version rows, so Settings no longer lists them as imported.
    op.execute("DELETE FROM dataset_version WHERE source IN ('DDINTER', 'PHANSALKAR_2012') "
               "OR (source = 'MEDBUDDY_SEED' AND version = 'dev-seed-1')")


def downgrade() -> None:
    """Recreates the tables empty (the schema as of 0006); the dropped rows are not restored."""
    op.add_column('medication', sa.Column('check_outcome', sa.String(50), nullable=True))
    subject = sa.Enum('class', 'ingredient', name='subject_type')
    op.create_table(
        'interaction_rule',
        sa.Column('id', sa.Integer(), primary_key=True),
        sa.Column('subject_a_type', subject, nullable=False),
        sa.Column('subject_a_id', sa.Integer(), nullable=False),
        sa.Column('subject_b_type', subject, nullable=False),
        sa.Column('subject_b_id', sa.Integer(), nullable=False),
        sa.Column('severity', sa.String(20), nullable=False),
        sa.Column('mechanism', sa.Text()),
        sa.Column('management', sa.Text()),
        sa.Column('evidence_level', sa.String(30)),
        sa.Column('clinical_relevance', sa.String(20)),
        sa.Column('source', sa.String(50), nullable=False),
        sa.Column('source_record_id', sa.String(100), nullable=False),
        sa.Column('dataset_version_id', sa.Integer(), sa.ForeignKey('dataset_version.id'), nullable=False),
        sa.Column('review_status', sa.String(20), nullable=False),
        sa.Column('citation_text', sa.Text()),
        sa.Column('citation_url', sa.String(500)),
        sa.Column('pmid', sa.String(20)),
        sa.Column('licence', sa.String(100)),
        sa.Column('reviewed_by', sa.String(200)),
        sa.Column('reviewed_on', sa.Date()),
        sa.CheckConstraint('(subject_a_type::text, subject_a_id) <= (subject_b_type::text, subject_b_id)',
                           name='ck_rule_pair_order'),
        sa.UniqueConstraint('subject_a_type', 'subject_a_id', 'subject_b_type', 'subject_b_id', 'source',
                            name='uq_rule_pair_source'),
    )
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
