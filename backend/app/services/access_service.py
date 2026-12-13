"""Who may do what, and on whose meetings.

Every action is listed in ACTIONS. Some actions take a reach that says how far they go:

    own         only what I created
    department  everything in my department
    heads       everything in the departments I head
    all         everything in the workspace

The Admin role (is_system) has every action at reach "all". A manager role whose reach is
"heads" is lifted to "all" when the workspace's managers_see_all is on, or when the person has
the sees_all exception.
"""

from __future__ import annotations

from dataclasses import dataclass, field

REACHES = ("own", "department", "heads", "all")

# (key, group, label, takes_reach, needs_odoo)
ACTIONS: list[tuple[str, str, str, bool, bool]] = [
    ("meetings.view", "Meetings", "View meetings", True, False),
    ("meetings.create", "Meetings", "Upload and record", False, False),
    ("meetings.edit", "Meetings", "Rename, tag and move", True, False),
    ("meetings.delete", "Meetings", "Delete meetings", True, False),
    ("meetings.export", "Meetings", "Export", True, False),
    ("bot.use", "Meetings", "Send the recording bot to online meetings", False, False),
    ("transcript.edit", "Transcript and summary", "Edit transcript", True, False),
    ("summary.generate", "Transcript and summary", "Generate summary and gaps", True, False),
    ("notes.use", "Transcript and summary", "Private notes", False, False),
    ("tasks.edit", "Tasks", "Edit owner, due date and tasks", True, False),
    ("odoo.send", "Odoo", "Send tasks to Odoo", False, True),
    ("odoo.sync", "Odoo", "Sync from Odoo", False, True),
    ("odoo.message", "Odoo", "Message people in Odoo", False, True),
    ("share.manage", "Sharing and projects", "Create and revoke share links", True, False),
    ("projects.view", "Sharing and projects", "View projects", True, False),
    ("projects.manage", "Sharing and projects", "Create, edit and delete projects", False, False),
    ("insights.ask", "Insights", "Project Ask", False, False),
    ("insights.search", "Insights", "Search", False, False),
    ("insights.digest", "Insights", "Weekly digest", False, False),
    ("insights.usage", "Insights", "Usage and costs", False, False),
    ("team.view", "Team and workspace", "View team", False, False),
    ("team.manage", "Team and workspace", "Manage people", False, False),
    ("roles.manage", "Team and workspace", "Manage roles and departments", False, False),
    ("workspace.settings", "Team and workspace", "Workspace settings", False, False),
    ("workspace.ai", "Team and workspace", "AI models and keys", False, False),
    ("workspace.odoo", "Team and workspace", "Odoo switch and connection", False, False),
]
ACTION_KEYS = {a[0] for a in ACTIONS}
REACH_ACTIONS = {a[0] for a in ACTIONS if a[3]}
ODOO_ACTIONS = {a[0] for a in ACTIONS if a[4]}

DEFAULT_DEPARTMENTS = [("HR", "#fe9a00"), ("Operations", "#00bc7d"), ("Marketing", "#ff2056"),
                       ("Sales", "#2b7fff"), ("AI team", "#8e51ff")]


def admin_permissions() -> dict:
    return {key: ("all" if key in REACH_ACTIONS else True) for key in ACTION_KEYS}


def manager_permissions() -> dict:
    perms = {key: "heads" for key in ("meetings.view", "meetings.edit", "meetings.delete", "meetings.export",
                                     "transcript.edit", "summary.generate", "tasks.edit", "share.manage",
                                     "projects.view")}
    perms.update({key: True for key in ("meetings.create", "bot.use", "notes.use", "odoo.send", "odoo.sync", "projects.manage",
                                        "insights.ask", "insights.search", "insights.digest", "team.view")})
    return perms


def member_permissions(view_reach: str = "all") -> dict:
    perms = {"meetings.view": view_reach, "projects.view": view_reach}
    perms.update({key: "own" for key in ("meetings.edit", "meetings.delete", "meetings.export",
                                        "transcript.edit", "summary.generate", "tasks.edit")})
    perms.update({key: True for key in ("meetings.create", "notes.use", "insights.ask", "insights.search")})
    return perms


def clean_permissions(raw: dict) -> dict:
    """Keep only known actions with valid values."""
    out = {}
    for key, value in (raw or {}).items():
        if key not in ACTION_KEYS or not value:
            continue
        if key in REACH_ACTIONS:
            out[key] = value if value in REACHES else "own"
        else:
            out[key] = True
    return out


def legacy_role(role) -> str:
    """The old three-value users.role kept in step with the new role, so older checks keep working."""
    if role is None:
        return "member"
    if role.is_system:
        return "admin"
    return "manager" if role.is_manager else "member"


@dataclass
class Access:
    """A signed-in person inside one workspace."""
    user_id: int
    workspace_id: int | None
    role_id: int | None = None
    role_name: str = ""
    is_admin: bool = False
    is_manager: bool = False
    department_id: int | None = None        # main department (new meetings go here by default)
    is_head: bool = False                   # head of at least one department
    sees_all: bool = False
    department_ids: frozenset = frozenset()  # every department the person is in
    head_ids: frozenset = frozenset()        # the departments they head
    managers_see_all: bool = False
    odoo_enabled: bool = False
    permissions: dict = field(default_factory=dict)

    def reach(self, action: str) -> str | None:
        if action not in ACTION_KEYS:
            return None
        if self.is_admin:
            return "all"
        value = self.permissions.get(action)
        if not value:
            return None
        if action not in REACH_ACTIONS:
            return "all"
        if value == "heads" and self.is_manager and (self.managers_see_all or self.sees_all):
            return "all"
        if value in ("heads", "department") and self.sees_all:
            return "all"
        return value

    def has(self, action: str) -> bool:
        if action in ODOO_ACTIONS and not self.odoo_enabled:
            return False
        return self.reach(action) is not None

    def covers(self, action: str, owner_id: int | None, department_id: int | None, workspace_id: int | None) -> bool:
        """May this person do `action` on a thing owned by owner_id in department_id?"""
        if workspace_id is not None and self.workspace_id is not None and workspace_id != self.workspace_id:
            return False
        if not self.has(action):
            return False
        reach = self.reach(action)
        if reach == "all":
            return True
        if owner_id is not None and owner_id == self.user_id:
            return True
        if department_id is None:
            return False
        if reach == "department":
            return department_id in self.my_departments()
        if reach == "heads":
            return department_id in self.my_heads()
        return False

    def my_departments(self) -> frozenset:
        if self.department_ids:
            return self.department_ids
        return frozenset({self.department_id}) if self.department_id else frozenset()

    def my_heads(self) -> frozenset:
        if self.head_ids or self.department_ids:
            return self.head_ids
        return frozenset({self.department_id}) if self.department_id and self.is_head else frozenset()

    def effective(self) -> dict:
        """{action: reach} for the frontend; Odoo actions dropped while Odoo is off."""
        return {key: self.reach(key) for key in sorted(ACTION_KEYS) if self.has(key)}
