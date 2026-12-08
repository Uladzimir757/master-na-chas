"""Удалённый пользователь теряет все сессии и токены сразу (подпись cookie и
Bearer-токена сама ничего не отзывает — проверяется наличие в базе)."""

from __future__ import annotations

from sqlalchemy import delete

from app.models import MasterUser


async def test_deleted_master_loses_cookie_session_and_bearer_token(logged_in_client, master_user, db_session):
    login = await logged_in_client.post(
        "/auth/login", json={"email": master_user.email, "password": "correct-horse-battery-staple"}
    )
    token = login.json()["token"]
    assert (await logged_in_client.get("/auth/me")).status_code == 200

    await db_session.execute(delete(MasterUser).where(MasterUser.id == master_user.id))
    await db_session.flush()

    assert (await logged_in_client.get("/auth/me")).status_code == 401
    logged_in_client.cookies.clear()
    resp = await logged_in_client.get("/auth/me", headers={"Authorization": f"Bearer {token}"})
    assert resp.status_code == 401


async def test_token_with_garbage_subject_is_rejected(client):
    from app.security import make_token

    resp = await client.get("/auth/me", headers={"Authorization": f"Bearer {make_token('master', 'not-a-uuid')}"})
    assert resp.status_code == 401
