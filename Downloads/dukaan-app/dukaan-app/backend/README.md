# Dukaan AI Sync Server (Phase 2)

Optional, opt-in backup and multi-device sync for the on-device Dukaan AI app.
No AI, no paid APIs, no SMS. The server never needs to read shop data.

## Run

    pip install -r requirements.txt
    uvicorn app.main:app --reload        # docs at http://127.0.0.1:8000/docs
    pytest -q                            # 12 tests

Set `DATABASE_URL` for Postgres (default: local SQLite file).

## API

| Method | Path | Purpose |
|---|---|---|
| POST | /auth/register | New shop. Returns `recovery_code` (show once) and a bearer token |
| POST | /auth/login | `{recovery_code}` -> new token (use on a new phone) |
| POST | /sync/push | Batch of changes, max 500. Last-write-wins on `updated_at`. Safe to retry |
| GET | /sync/pull?since=N&limit=500 | Changes with `server_seq > N`, plus `next_cursor` and `has_more` |
| GET | /backup/export | Full non-deleted dump |
| DELETE | /account | Wipe the shop from the server |

## Client sync loop (on the phone)

1. Every local write gets a UUID `id` and `updated_at` (epoch ms). Deletes set `deleted: true`.
2. Push all rows changed since the last successful push.
3. Pull with the stored cursor until `has_more` is false; apply rows with newer `updated_at`; store `next_cursor`.
4. Run on app open, after edits, and on connectivity return. Retries are harmless.

## Privacy

`data` is opaque. For the "udhaar never leaves the phone unreadable" promise, encrypt each
record on the phone (key derived from the recovery code or a passphrase) and send the
ciphertext string as `data`. The server stores it as-is.

## Before real use

- Replace `create_all` with Alembic migrations.
- Add rate limiting on /auth/* (e.g. slowapi or a reverse proxy) and HTTPS.
- Add token expiry and revocation if you want sessions to lapse.
- Last-write-wins trusts the phone clock; fine for one shop, but consider
  server-side clamping of far-future `updated_at` values.
- Keep the table whitelist in `app/schemas.py` in step with the app's schema.
