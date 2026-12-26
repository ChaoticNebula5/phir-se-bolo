"""Passes for joining a LiveKit call. The secret never leaves the server."""

import os
import secrets
from datetime import timedelta

from livekit import api

ROOM = r"^[A-Za-z0-9_-]{16}$"


class NotSetUp(RuntimeError):
    """The LiveKit keys are missing."""


class CantJoin(RuntimeError):
    """The message is safe to show to the user."""


async def _present(url: str, key: str, secret: str, room: str) -> int:
    """How many people are on this call right now."""
    async with api.LiveKitAPI(url, key, secret) as livekit:
        try:
            people = await livekit.room.list_participants(api.ListParticipantsRequest(room=room))
        except api.TwirpError as e:
            if e.code == api.TwirpErrorCode.NOT_FOUND:
                return 0
            raise
    return len(people.participants)


async def join(room: str | None) -> dict[str, str]:
    """A pass for one person. Without a room, starts a new one with a code nobody can guess."""
    url, key, secret = (os.environ.get(f"LIVEKIT_{k}") for k in ("URL", "API_KEY", "API_SECRET"))
    if not (url and key and secret):
        raise NotSetUp
    if room:
        # LiveKit Cloud let a third person in despite max_participants, so check it here too.
        present = await _present(url, key, secret, room)
        if present == 0:
            raise CantJoin("This call isn't open right now. Ask them to call again and send a new link.")
        if present >= 2:
            raise CantJoin("Two people are already on this call. If you just left it, wait a few seconds and try again.")
    room = room or secrets.token_urlsafe(12)
    token = (
        api.AccessToken(key, secret)
        .with_identity(secrets.token_urlsafe(8))  # random, so LiveKit never gets a name
        .with_ttl(timedelta(minutes=10))  # only limits joining, not how long the call can last
        .with_grants(
            api.VideoGrants(
                room_join=True,
                room=room,
                can_publish_sources=["microphone", "screen_share_audio"],  # their voice, and the clear voice
            )
        )
        .with_room_config(api.RoomConfiguration(name=room, max_participants=2, empty_timeout=60, departure_timeout=20))
        .to_jwt()
    )
    return {"url": url, "token": token, "room": room}
