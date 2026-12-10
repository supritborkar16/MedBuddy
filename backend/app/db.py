import os

from sqlalchemy import create_engine
from sqlalchemy.pool import NullPool
from sqlalchemy.orm import sessionmaker

DATABASE_URL = os.environ.get("DATABASE_URL", "postgresql+psycopg://medbuddy:medbuddy@localhost:5433/medbuddy")

# On Vercel each function instance is short-lived; Supabase's pooler does the pooling.
engine = create_engine(DATABASE_URL, **({"poolclass": NullPool} if os.environ.get("VERCEL") else {}))
SessionLocal = sessionmaker(engine, expire_on_commit=False)


def get_db():
    with SessionLocal() as db:
        yield db
