import secrets

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import delete, select
from sqlalchemy.orm import Session as DBSession

from . import auth
from .db import get_db
from .models import Record, Session, Shop
from .schemas import (
    LoginIn,
    PulledChange,
    PullOut,
    PushIn,
    PushOut,
    RegisterOut,
    TokenOut,
)

router = APIRouter()


# ---------- auth ----------


@router.post("/auth/register", response_model=RegisterOut, tags=["auth"])
def register(db: DBSession = Depends(get_db)):
    shop_id = secrets.token_hex(6)
    secret = auth.new_recovery_secret()
    db.add(Shop(id=shop_id, secret_hash=auth.hash_secret(secret)))
    db.commit()
    return RegisterOut(
        shop_id=shop_id,
        recovery_code=auth.make_recovery_code(shop_id, secret),
        token=auth.issue_token(db, shop_id),
    )


@router.post("/auth/login", response_model=TokenOut, tags=["auth"])
def login(body: LoginIn, db: DBSession = Depends(get_db)):
    shop_id, secret = auth.split_recovery_code(body.recovery_code)
    shop = db.get(Shop, shop_id)
    # Same error for unknown shop and wrong secret, so ids can't be probed.
    if not shop or not auth.verify_secret(secret, shop.secret_hash):
        raise HTTPException(401, "Invalid recovery code")
    return TokenOut(shop_id=shop_id, token=auth.issue_token(db, shop_id))


# ---------- sync ----------


@router.post("/sync/push", response_model=PushOut, tags=["sync"])
def push(body: PushIn, shop: Shop = Depends(auth.current_shop), db: DBSession = Depends(get_db)):
    """Apply a batch of changes. Last-write-wins on `updated_at`; safe to retry."""
    # Lock the shop row so concurrent pushes can't hand out the same server_seq (Postgres).
    shop = db.execute(select(Shop).where(Shop.id == shop.id).with_for_update()).scalar_one()

    applied = ignored = 0
    for ch in body.changes:
        rec = db.get(Record, (shop.id, ch.table, ch.id))
        if rec and ch.updated_at <= rec.updated_at:
            ignored += 1  # stale write, or a retry of one we already have
            continue
        shop.seq += 1
        if rec:
            rec.data, rec.updated_at, rec.deleted, rec.server_seq = (
                None if ch.deleted else ch.data,
                ch.updated_at,
                ch.deleted,
                shop.seq,
            )
        else:
            db.add(
                Record(
                    shop_id=shop.id,
                    table=ch.table,
                    id=ch.id,
                    data=None if ch.deleted else ch.data,
                    updated_at=ch.updated_at,
                    deleted=ch.deleted,
                    server_seq=shop.seq,
                )
            )
        applied += 1
    db.commit()
    return PushOut(applied=applied, ignored=ignored, cursor=shop.seq)


@router.get("/sync/pull", response_model=PullOut, tags=["sync"])
def pull(
    since: int = Query(0, ge=0, description="Cursor from the previous pull (0 = everything)"),
    limit: int = Query(500, ge=1, le=1000),
    shop: Shop = Depends(auth.current_shop),
    db: DBSession = Depends(get_db),
):
    rows = (
        db.execute(
            select(Record)
            .where(Record.shop_id == shop.id, Record.server_seq > since)
            .order_by(Record.server_seq)
            .limit(limit + 1)
        )
        .scalars()
        .all()
    )
    has_more = len(rows) > limit
    rows = rows[:limit]
    changes = [
        PulledChange(
            table=r.table,
            id=r.id,
            data=r.data,
            updated_at=r.updated_at,
            deleted=r.deleted,
            server_seq=r.server_seq,
        )
        for r in rows
    ]
    return PullOut(
        changes=changes,
        next_cursor=rows[-1].server_seq if rows else since,
        has_more=has_more,
    )


# ---------- backup / account ----------


@router.get("/backup/export", tags=["backup"])
def export(shop: Shop = Depends(auth.current_shop), db: DBSession = Depends(get_db)):
    """Full download of everything the server holds for this shop (no tombstones)."""
    rows = db.execute(
        select(Record).where(Record.shop_id == shop.id, Record.deleted.is_(False))
    ).scalars()
    out: dict[str, list] = {}
    for r in rows:
        out.setdefault(r.table, []).append(
            {"id": r.id, "data": r.data, "updated_at": r.updated_at}
        )
    return {"shop_id": shop.id, "tables": out}


@router.delete("/account", status_code=204, tags=["backup"])
def delete_account(shop: Shop = Depends(auth.current_shop), db: DBSession = Depends(get_db)):
    """Permanently delete the shop and all its data from the server."""
    db.execute(delete(Record).where(Record.shop_id == shop.id))
    db.execute(delete(Session).where(Session.shop_id == shop.id))
    db.execute(delete(Shop).where(Shop.id == shop.id))
    db.commit()
