"""batch_alert: regulator alerts per brand + batch (NSQ, spurious, recall)

Revision ID: 0004
Revises: 0003
"""
from alembic import op
import sqlalchemy as sa

revision = '0004'
down_revision = '0003'
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        'batch_alert',
        sa.Column('id', sa.Integer(), primary_key=True),
        sa.Column('brand_name', sa.String(200), nullable=False),
        sa.Column('search_name', sa.String(200), nullable=False),
        sa.Column('batch_no', sa.String(50), nullable=False),
        sa.Column('batch_key', sa.String(50), nullable=False),
        sa.Column('manufacturer', sa.String(200), nullable=True),
        sa.Column('alert_type', sa.Enum('NSQ', 'SPURIOUS', 'RECALL', name='batch_alert_type'), nullable=False),
        sa.Column('reason', sa.Text(), nullable=False),
        sa.Column('issued_on', sa.Date(), nullable=True),
        sa.Column('source', sa.String(50), nullable=False),
        sa.Column('source_record_id', sa.String(100), nullable=False),
        sa.Column('dataset_version_id', sa.Integer(), sa.ForeignKey('dataset_version.id'), nullable=False),
        sa.Column('review_status', sa.String(20), nullable=False, server_default='UNREVIEWED'),
        sa.UniqueConstraint('source', 'source_record_id'),
    )
    op.create_index('ix_batch_alert_batch_key', 'batch_alert', ['batch_key'])


def downgrade() -> None:
    op.drop_index('ix_batch_alert_batch_key', 'batch_alert')
    op.drop_table('batch_alert')
    sa.Enum(name='batch_alert_type').drop(op.get_bind())
