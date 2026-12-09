# Colour

MeetScribe is slate, white and one blue. Everything else is a state or belongs to the user.

## How the palette is built

| Role | Tokens | Share of a typical screen |
|---|---|---|
| Ground | `canvas`, `surface`, `surface-sunken` | Most of it |
| Night | `night`, `on-night`, `on-night-muted` | The sidebar; one band in a PDF or slide |
| Text | `ink`, `ink-muted`, `ink-subtle` | |
| Action | `brand`, `brand-hover`, `on-brand`, `brand-ink`, `brand-tint`, `brand-line`, `focus` | A few points per screen: one primary button, the place you are |
| AI | `ai`, `ai-ink`, `ai-tint` | Only where an AI wrote or will write something |
| States | `success`, `warning`, `danger`, `info`, each with `-ink` and `-tint` | Chips, bars and messages |
| Projects | `project-blue`, `project-emerald`, `project-amber`, `project-rose`, `project-sky`, `project-violet` | A dot or square beside a project's name |

The neutrals are slate, a grey leaning slightly toward the brand blue, so the dark sidebar and the light page belong to one family.

## Rules

- **One primary action per view** is filled with `brand`. Other actions are `surface` with `border` and `ink-muted` text.
- **Brand-coloured text is `brand-ink`**, not `brand`. In the dark theme `brand` on `surface` is 3.4:1, which is enough for a shape and not for a word.
- **Selected and current** things use `brand-tint` with `brand-ink` text, or a `brand` fill with `on-brand` text for the selected tab and navigation item.
- **States are ink on tint.** A filled `success`, `warning` or `info` shape is for dots and progress bars, not for words.
- **Violet is reserved.** If a person wrote it, it is not violet.
- **Project colours never mean a state**, and a state never borrows a project colour. `project-amber` beside a name is a project; a `warning` dot beside a task is a warning.
- **`night` is the same in both themes.** It is the brand's dark surface, not the dark theme.
- **No gradients, no coloured shadows, no tinted photographs.**

## States

Every state has a word or an icon as well as its colour. `success` and `danger` are close in lightness (1.3:1 against each other), so someone who cannot tell green from red must be able to read the state without the colour.

| State | Means | Looks like | Always with |
|---|---|---|---|
| Success | Done, ready, sent | `success-ink` on `success-tint`; `success` for a finished bar | "Done", "Ready", a check icon |
| Warning | Needs a decision: no owner, no date, unclear | `warning-ink` on `warning-tint`; `warning` dot | The words "Unassigned", "No date", "Unclear" |
| Danger | Overdue, failed, a conflict, a destructive action | `danger-ink` on `danger-tint`; `danger` button | The reason, in words |
| Info | In progress, or a named person | `info-ink` on `info-tint`; `info` for a sent-but-not-done bar | The stage name or the person's name |
| AI | Written by an AI | `ai-ink` on `ai-tint` | The label "AI" or a spark icon |

## Dark theme

- The dark theme changes the grounds and the text, not the brand: `brand`, `night`, the state fills and the project colours keep their values.
- Text tokens get lighter (`brand-ink`, `success-ink` and the rest move to their 300 step) and tints become deep versions of their hue.
- `focus` becomes lighter so the ring shows on dark surfaces.
- Check both themes for every new screen. A token already holds both values; a literal colour holds one.

## Where the values come from

The values are the Tailwind 4 palette the app is built with, converted from its `oklch` definitions to hex. `brand` is `blue-600` (`#155dfc`), `night` is `slate-900` (`#0f172b`).

## Where the app differs today

These are places in the current product that do not follow this page. They are listed so they get fixed, not copied.

| In the app | Should be | Why |
|---|---|---|
| Content text and borders use the pure-grey `neutral` scale; the sidebar uses `slate` | Slate everywhere, through the tokens above | Two grey families in one product |
| Small text in `neutral-400` on white (dates, hints, placeholders) | `ink-subtle` | 2.58:1; the floor is 4.5:1 |
| Input borders in `neutral-300` | `border-control` | About 1.5:1; a control's outline needs 3:1 |
| Focus ring is blue at 35% opacity | `focus`, solid | A see-through ring fades on tinted grounds |
| The PDF report hard-codes `#2563eb` and `#0f172a` | `brand` and `night` | Older values of the same two colours; a visible shift between screen and PDF |
| The sidebar's inactive text hard-codes `#94a3b8` | `on-night-muted` | Same reason |
