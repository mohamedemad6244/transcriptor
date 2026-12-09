A button starts an action; the primary one is the only `brand` fill on a view.

**You provide:** a label that is a verb and its object ("Send to Odoo"), and optionally one 16px Lucide icon before it.

| Kind | Looks like | Use |
|---|---|---|
| Primary | `brand` fill, `on-brand` text, `shadow-card`; hover `brand-hover` | The one main action of a page or dialog |
| Secondary | `surface` fill, `border-control` outline, `ink-muted` text | Every other action |
| Danger | `danger` fill, `on-brand` text | Deleting, removing, blocking; always with a confirmation that names the result |
| Ghost | No fill, `ink-muted` text | Cancel, and actions inside dense rows |

- Height 40px, padding 16px, `radius-md`, label in `body-sm` at weight 600.
- Keyboard focus is a solid 3px `focus` ring, 2px outside the button.
- A disabled button is 50% opacity and says why nearby if the reason is not obvious.
- While working, the icon becomes a spinner and the label stays: "Sending..." is allowed, an empty button is not.
- Do not use two primary buttons side by side. Do not use a pill shape. Do not use a gradient.
- In right-to-left layouts the icon stays before the label, on the right.
