// What a person may see. This only hides menus and buttons: the server still checks every request.
// The names are the real ones, from backend/app/services/access_service.py (also in GET /permissions).
// GET /access/me gives `permissions` with only what the person may do here, so a name that is there is allowed.
//
// SERVER marks what only an Admin of the main workspace may change (require_instance_admin in the backend):
// the Odoo connection, the shared glossary and the system settings. /access/me calls it `server_admin`.
const SERVER = 'server_admin';
export const NEEDS = {
  people: ['team.view'],
  managePeople: ['team.manage'],
  departments: ['roles.manage'],
  roles: ['roles.manage'],
  workspace: ['workspace.settings'],
  odooSwitch: ['workspace.odoo'],
  odoo: [SERVER],
  system: [SERVER],
  glossary: [SERVER],
  projects: ['projects.manage'],
  newWorkspace: ['workspace.settings'],
  // Odoo: the server leaves these three out of `permissions` while Odoo is off in the workspace.
  sendToOdoo: ['odoo.send'],
  syncOdoo: ['odoo.sync'],
  messageOdoo: ['odoo.message'],
};

// What a person may do with one meeting: the rule of `covers` in backend/app/services/access_service.py.
// Exact when the reach is "own" or "all". A meeting does not say which department it is in, so with
// "department" or "heads" the control is shown and the server decides.
export function mayOnMeeting(user, access, action, meeting) {
  const reach = access?.permissions?.[action];
  if (!reach) return false;
  if (reach === true || reach === 'all') return true;
  if (meeting?.owner_id != null && meeting.owner_id === user?.id) return true;
  return reach !== 'own';
}

export function canDo(user, access, what) {
  if (!NEEDS[what]) throw new Error(`Unknown permission: ${what}`);
  return NEEDS[what].some((name) => (name === SERVER ? !!access?.server_admin : !!access?.permissions?.[name]));
}
