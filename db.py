import os
from typing import AsyncGenerator

from dotenv import load_dotenv
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine

from models.models import Base

load_dotenv()


def build_pg_url_for_alembic() -> str:
    direct_url = os.environ.get("DATABASE_URL")
    if direct_url:
        return direct_url.replace("+asyncpg", "")
    raise Exception("Missing DATABASE_URL environment variable")


def build_pg_url_for_sql() -> str:
    direct_url = os.environ.get("DATABASE_URL")
    if direct_url:
        return direct_url
    raise Exception("Missing DATABASE_URL environment variable")


DATABASE_URL = build_pg_url_for_sql()

engine = create_async_engine(DATABASE_URL, echo=False, future=True)

async def init_db():
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)

async def get_session() -> AsyncGenerator[AsyncSession, None]:
    async_session = async_sessionmaker(engine, expire_on_commit=False)
    async with async_session() as session:
        yield session
