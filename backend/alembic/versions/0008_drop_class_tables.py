"""drop drug_class, ingredient_class and external_id: only the interaction checker used them (now in MedInt)

Revision ID: 0008
Revises: 0007
"""
from alembic import op
import sqlalchemy as sa

revision = '0008'
down_revision = '0007'
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.drop_table('ingredient_class')
    op.drop_table('drug_class')
    op.drop_table('external_id')
    op.execute('DROP TYPE external_system')


def downgrade() -> None:
    """Recreates the tables empty (as in 0001); re-run the seed of an older commit to refill classes."""
    op.create_table(
        'drug_class',
        sa.Column('id', sa.Integer(), primary_key=True),
        sa.Column('name', sa.String(120), nullable=False, unique=True),
        sa.Column('atc_code', sa.String(10)),
    )
    op.create_table(
        'external_id',
        sa.Column('id', sa.Integer(), primary_key=True),
        sa.Column('ingredient_id', sa.Integer(), sa.ForeignKey('ingredient.id', ondelete='CASCADE'), nullable=False),
        sa.Column('system', sa.Enum('DDINTER', 'RXNORM', 'ATC', name='external_system'), nullable=False),
        sa.Column('code', sa.String(50), nullable=False),
        sa.UniqueConstraint('system', 'code'),
    )
    op.create_table(
        'ingredient_class',
        sa.Column('ingredient_id', sa.Integer(), sa.ForeignKey('ingredient.id', ondelete='CASCADE'), primary_key=True),
        sa.Column('drug_class_id', sa.Integer(), sa.ForeignKey('drug_class.id', ondelete='CASCADE'), primary_key=True),
    )
