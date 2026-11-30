"""Who may see which meeting.

MEETING_VISIBILITY=all  (default): every signed-in user sees every meeting, as before.
MEETING_VISIBILITY=own : members see only meetings they uploaded; admins and managers
                         see all. Meetings from before owners were recorded have no
                         owner and are visible to admins and managers only.
"""

from app.core.config import settings

PRIVILEGED = ("admin", "manager")


def restricted(user) -> bool:
    return settings.MEETING_VISIBILITY == "own" and getattr(user, "role", None) not in PRIVILEGED


def can_see(user, meeting) -> bool:
    if user is None or not restricted(user):
        return True
    return meeting.owner_id is not None and meeting.owner_id == user.id


def visible(user, meetings: list) -> list:
    if user is None or not restricted(user):
        return list(meetings)
    return [m for m in meetings if can_see(user, m)]
