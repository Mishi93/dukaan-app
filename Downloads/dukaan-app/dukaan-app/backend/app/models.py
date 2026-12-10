from datetime import datetime, timezone

from sqlalchemy import JSON, BigInteger, Boolean, DateTime, ForeignKey, Index, String
from sqlalchemy.orm import Mapped, mapped_column

from .db import Base


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class Shop(Base):
    __tablename__ = "shops"

    id: Mapped[str] = mapped_column(String(32), primary_key=True)
    secret_hash: Mapped[str] = mapped_column(String(64))  # sha256 of the recovery secret
    # Per-shop change counter. Every applied change takes the next value, which
    # becomes that record's server_seq. Clients pull with "give me everything > cursor".
    seq: Mapped[int] = mapped_column(BigInteger, default=0)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class Session(Base):
    __tablename__ = "sessions"

    token_hash: Mapped[str] = mapped_column(String(64), primary_key=True)
    shop_id: Mapped[str] = mapped_column(ForeignKey("shops.id", ondelete="CASCADE"), index=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class Record(Base):
    """One synced row from the phone's SQLite DB.

    `data` is opaque to the server: plain JSON today, or a ciphertext string if the
    client encrypts before upload (recommended). The server never needs to read it.
    """

    __tablename__ = "records"

    shop_id: Mapped[str] = mapped_column(
        ForeignKey("shops.id", ondelete="CASCADE"), primary_key=True
    )
    table: Mapped[str] = mapped_column(String(40), primary_key=True)
    id: Mapped[str] = mapped_column(String(64), primary_key=True)  # client-generated UUID
    data: Mapped[dict | str | None] = mapped_column(JSON, nullable=True)
    updated_at: Mapped[int] = mapped_column(BigInteger)  # client clock, epoch ms (LWW key)
    deleted: Mapped[bool] = mapped_column(Boolean, default=False)  # tombstone
    server_seq: Mapped[int] = mapped_column(BigInteger)

    __table_args__ = (Index("ix_records_shop_seq", "shop_id", "server_seq"),)
