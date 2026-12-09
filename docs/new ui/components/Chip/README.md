A chip states one fact about the thing beside it: a status, a person, a project or a time.

**You provide:** a word or a name, and for a state an optional 14px icon. A chip without words is not allowed.

| Kind | Ground and text | For |
|---|---|---|
| Success | `success-tint`, `success-ink` | Ready, Done, Sent |
| Warning | `warning-tint`, `warning-ink` | Unassigned, No date, Unclear |
| Danger | `danger-tint`, `danger-ink` | Overdue, Failed, Conflict |
| Info | `info-tint`, `info-ink` | A stage in another system, an owner's name |
| AI | `ai-tint`, `ai-ink` | Content an AI wrote |
| Plain | `surface-sunken`, `ink-muted` | A project (with its `project-*` square), a tag, a date |
| Time | `brand-tint`, `brand-ink`, `timestamp` type, `radius-sm` | A moment in the recording; it is a link that plays from there |

- Shape `radius-pill`, text `caption` (or `body-sm` in a roomy header), 6px by 12px padding.
- A time chip is always left to right, in every language.
- A project chip shows the project's colour as a small square and its name; the colour alone never identifies it.
- A chip is not a button unless it is a time chip or opens a menu, and then it shows a chevron or behaves as a link.
- At most three chips under one row. If there are more facts, the row needs a detail view.
