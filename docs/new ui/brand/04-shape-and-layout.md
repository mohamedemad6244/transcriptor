# Shape and layout

## Shape

Everything is rounded, and the amount of rounding says what kind of thing it is.

| Corner | Things |
|---|---|
| `radius-sm` (8px) | Navigation items, icon tiles, rows inside a menu |
| `radius-md` (12px) | Buttons, inputs, dropdown buttons, stat boxes |
| `radius-lg` (16px) | Cards, dialogs, popovers |
| `radius-pill` | Chips, avatars, progress bars, switches |
| `radius-mark` (25%) | The logo tile only |

- A thing inside another has a smaller corner than its container: a `radius-md` button in a `radius-lg` card.
- Pills are for small things that state a fact (a status, a person, a time). A button is never a pill.

## Edges and depth

- A resting card has a 1px `border` and `shadow-card`. That is the only depth on a page at rest.
- A card you can click adds `brand-line` and `shadow-raised` on hover.
- Things that float above the page (dropdowns, dialogs, the selection bar) use `shadow-overlay` and `radius-lg`.
- A coloured stripe on the starting edge of a row is a state, not a style: `brand` for the transcript line now playing, `warning` for an unclear requirement. Do not add stripes for decoration.
- No inner shadows, no glows, no glass blur.

## Space

The scale is steps of 4px.

| Step | Use |
|---|---|
| `space-1`, `space-2` | Inside a chip; between an icon and its label |
| `space-3` | Between rows of a list |
| `space-4` | Between cards; the side gutter on a phone |
| `space-5` | Padding inside a card |
| `space-6` | Between sections of a page; padding inside a dialog |
| `space-8` | Side padding of the page on a desktop |
| `space-12` | Above the footer |

## Page structure

- **Shell:** a `night` sidebar, 240px wide, at the start edge (left in left-to-right, right in right-to-left). The content sits on `canvas`.
- **Header of a page:** `title`, one line of `body-sm` in `ink-muted` under it, and at most one `brand` button at the end edge.
- **Content:** cards on a grid with `space-4` gaps. Numbers first, then the list, then detail.
- **One column on a phone.** The sidebar becomes a bar across the top.
- Lists that can be long show a page of items and a way to see the rest; they do not grow without limit.

## Density

- A row a person scans (a task, a meeting) has one line of `body` or `body-sm` and one line of chips. Not more.
- Put a number in a stat box only if it is the reason the page exists.
- Empty states say what will appear and give the one button that makes it appear.

## Motion

- Motion confirms an action; it never decorates. A button presses in slightly; a card lifts on hover; a progress bar fills.
- 150 to 200 milliseconds, ease-out. Nothing loops except a loading indicator.
- Respect the "reduce motion" setting: no movement, changes of colour only.
