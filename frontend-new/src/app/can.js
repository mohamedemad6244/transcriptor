// What a person may see. This only hides menus and buttons: the server still checks every request.
// An admin sees everything. For other roles, each line lists the permission names that open it.
// CHECK: these names are guesses. Put the real ones here, from GET /permissions.
export const NEEDS = {
  people: ['users.manage', 'users.view', 'members.manage', 'members.view', 'team.manage'],
  managePeople: ['users.manage', 'members.manage', 'team.manage'],
  departments: ['departments.manage', 'team.manage'],
  roles: ['roles.manage'],
  workspace: ['workspace.manage', 'settings.manage'],
  odoo: ['odoo.manage', 'settings.manage'],
  system: ['settings.manage'],
  glossary: ['glossary.manage', 'settings.manage'],
  projects: ['projects.manage', 'projects.create'],
  newWorkspace: [],
};

const given = (value) =>
  typeof value === 'object' && value ? Object.values(value).some(given) : !!value && value !== 'none' && value !== 'false';

export function canDo(user, access, what) {
  if (!NEEDS[what]) throw new Error(`Unknown permission: ${what}`);
  if (user?.role === 'admin' || access?.is_admin) return true;
  return NEEDS[what].some((name) => given(access?.permissions?.[name]));
}
