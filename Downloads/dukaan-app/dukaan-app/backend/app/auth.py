"""Recovery-code auth: no phone numbers, no SMS OTP cost.

Register -> server returns a recovery code like  "a1b2c3d4e5f6-XXXX-XXXX-XXXX-XXXX".
The part before the first dash is the shop id; the rest is a 80-bit random secret.
Only a SHA-256 of the secret is stored (the secret is high-entropy, so a fast hash is fine).
Login with the recovery code on a new phone -> a fresh bearer token.
"""

import base64
import hashlib
import hmac
import secrets

from fastapi import Depends, Header, HTTPException
from sqlalchemy.orm import Session as DBSession

from .db import get_db
from .models import Session, Shop


def _sha(s: str) -> str:
    return hashlib.sha256(s.encode()).hexdigest()


def new_recovery_secret() -> str:
    raw = base64.b32encode(secrets.token_bytes(10)).decode().rstrip("=")  # 16 chars
    return "-".join(raw[i : i + 4] for i in range(0, 16, 4))


def make_recovery_code(shop_id: str, secret: str) -> str:
    return f"{shop_id}-{secret}"


def split_recovery_code(code: str) -> tuple[str, str]:
    code = code.strip().upper().replace(" ", "")
    shop_id, _, secret = code.partition("-")
    return shop_id.lower(), secret


def hash_secret(secret: str) -> str:
    return _sha(secret.upper())


def verify_secret(secret: str, stored_hash: str) -> bool:
    return hmac.compare_digest(hash_secret(secret), stored_hash)


def issue_token(db: DBSession, shop_id: str) -> str:
    token = secrets.token_urlsafe(32)
    db.add(Session(token_hash=_sha(token), shop_id=shop_id))
    db.commit()
    return token


def current_shop(
    authorization: str = Header(default=""), db: DBSession = Depends(get_db)
) -> Shop:
    scheme, _, token = authorization.partition(" ")
    if scheme.lower() != "bearer" or not token:
        raise HTTPException(401, "Missing bearer token")
    sess = db.get(Session, _sha(token))
    if not sess:
        raise HTTPException(401, "Invalid token")
    shop = db.get(Shop, sess.shop_id)
    if not shop:
        raise HTTPException(401, "Shop no longer exists")
    return shop
