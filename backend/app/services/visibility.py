"""Who may see (or act on) which meeting.

With workspaces, a signed-in person carries `user.access` (app/services/access_service.Access):
a meeting from another workspace is never visible, and inside the workspace the reach of
the person's role decides (own / department / departments they head / all).

Without access loaded (internal callers) the older rule applies: MEETING_VISIBILITY=all lets
everyone see everything; =own limits members to their own uploads. MEETING_VISIBILITY also
sets the Member role's starting reach when workspaces are first created.
"""

from app.core.config import settings

PRIVILEGED = ("admin", "manager")


def _access(user):
    access = getattr(user, "access", None)
    return access if access is not None and access.workspace_id is not None else None


def restricted(user) -> bool:
    return settings.MEETING_VISIBILITY == "own" and getattr(user, "role", None) not in PRIVILEGED


def can(user, action: str, meeting) -> bool:
    """May this person do `action` (e.g. "meetings.delete") on this meeting?"""
    if meeting is None:
        return False
    if user is None:
        return True
    access = _access(user)
    if access is None:
        return can_see(user, meeting)
    return access.covers(action, getattr(meeting, "owner_id", None), getattr(meeting, "department_id", None),
                         getattr(meeting, "workspace_id", None))


def can_see(user, meeting) -> bool:
    if user is None:
        return True
    if _access(user) is not None:
        return can(user, "meetings.view", meeting)
    if not restricted(user):
        return True
    return meeting.owner_id is not None and meeting.owner_id == user.id


def visible(user, meetings: list) -> list:
    if user is None:
        return list(meetings)
    return [m for m in meetings if can_see(user, m)]


def workspace_of(user):
    access = _access(user)
    return access.workspace_id if access is not None else None
