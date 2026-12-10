import json
from typing import Any

from pydantic import BaseModel, Field, field_validator

# Tables the phone app is allowed to sync. Extend as the app grows.
ALLOWED_TABLES = {
    "products",
    "stock_movements",
    "customers",
    "ledger_entries",
    "sales",
    "receipts",
    "settings",
}
MAX_RECORD_BYTES = 64 * 1024
MAX_PUSH_CHANGES = 500


class RegisterOut(BaseModel):
    shop_id: str
    recovery_code: str = Field(description="Show once. The shopkeeper must save it.")
    token: str


class LoginIn(BaseModel):
    recovery_code: str


class TokenOut(BaseModel):
    shop_id: str
    token: str


class Change(BaseModel):
    table: str
    id: str = Field(min_length=8, max_length=64, description="Client-generated UUID")
    # Opaque payload: a JSON object, or a ciphertext string if the client encrypts.
    data: dict[str, Any] | str | None = None
    updated_at: int = Field(ge=0, description="Client clock, epoch milliseconds")
    deleted: bool = False

    @field_validator("table")
    @classmethod
    def table_allowed(cls, v: str) -> str:
        if v not in ALLOWED_TABLES:
            raise ValueError(f"table '{v}' is not syncable")
        return v

    @field_validator("data")
    @classmethod
    def data_small(cls, v):
        if v is not None and len(json.dumps(v)) > MAX_RECORD_BYTES:
            raise ValueError("record too large")
        return v


class PushIn(BaseModel):
    changes: list[Change] = Field(max_length=MAX_PUSH_CHANGES)


class PushOut(BaseModel):
    applied: int
    ignored: int = Field(description="Older or duplicate changes (last-write-wins)")
    cursor: int = Field(description="Shop's latest server_seq after this push")


class PulledChange(Change):
    server_seq: int


class PullOut(BaseModel):
    changes: list[PulledChange]
    next_cursor: int
    has_more: bool
