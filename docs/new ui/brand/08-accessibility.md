# Accessibility

A brand that promises "written down" has to be readable by everyone. These are part of the identity, not an extra.

## Contrast

Floors, in both themes:

- **4.5:1** for text.
- **3:1** for text of 24px and up, bold text of 19px and up, icons that carry meaning, the outline of a control, and the focus ring.

Measured pairs (WCAG 2 contrast ratio):

| Text | Ground | Light | Dark |
|---|---|---|---|
| `ink` | `surface` | 17.8 | 16.3 |
| `ink-muted` | `surface` | 7.6 | 12.0 |
| `ink-subtle` | `surface` | 4.8 | 6.8 |
| `ink-subtle` | `canvas` | 4.6 | 7.3 |
| `ink-subtle` | `surface-sunken` | **4.35, not allowed** | 5.6 |
| `on-brand` | `brand` | 5.3 | 5.3 |
| `brand-ink` | `surface` | 6.8 | 9.8 |
| `brand-ink` | `brand-tint` | 6.3 | 8.6 |
| `on-night` | `night` | 17.8 | 17.8 |
| `on-night-muted` | `night` | 6.8 | 6.8 |
| `ai-ink` | `ai-tint` | 6.7 | 8.6 |
| `success-ink` | `success-tint` | 5.1 | 9.8 |
| `warning-ink` | `warning-tint` | 4.9 | 10.2 |
| `danger-ink` | `danger-tint` | 5.9 | 8.5 |
| `info-ink` | `info-tint` | 5.5 | 9.0 |
| `on-brand` | `danger` | 4.8 | 4.8 |
| `border-control` | `surface` | 4.8 | 6.8 |
| `focus` | `surface` | 5.3 | 6.8 |

Fills that do **not** carry small text:

| Fill | White on it | Use it for |
|---|---|---|
| `success` | 3.65 | Bars, dots, icons, text of 24px and up |
| `info` | 4.02 | Bars and dots |
| `warning` | Use `night` text on it (8.4) | Dots and bars |
| `brand` on `night` or on the dark `surface` | 3.4 | Shapes and the logo tile, never small text |

## Colour is never the only signal

- Every status has a word or an icon. `success` and `danger` are 1.3:1 against each other in lightness, so they cannot be told apart by someone who does not see red and green.
- A link inside a sentence is underlined or has an icon, as well as being `brand-ink`.
- A required field says "required"; it is not only marked in red.
- Charts label their series directly.

## Focus and keyboard

- Every control can be reached and used with the keyboard, in the order it appears.
- Focus shows a solid 3px `focus` ring outside the control. It appears for keyboard use, not on a mouse click.
- Dropdowns open with Enter, Space or the down arrow; arrows move; Enter picks; Escape closes and returns focus to the button.
- A dialog keeps focus inside it and returns it to where it came from.

## Size and touch

- Text is never smaller than 12px, and 12px is for captions only.
- A touch target is at least 40 by 40px, even when the icon inside is 16px.
- The interface works at 200% zoom and at a width of 400px without sideways scrolling.

## Audio and time

- The product's reason to exist is a text alternative to audio; keep the transcript reachable from every place the recording appears.
- Nothing plays sound without the user pressing play.
- A timestamp link says where it goes when read aloud: "Play from 2 minutes 37 seconds", not "02:37".

## Language and direction

- Every block of text in another language or direction carries its language and direction, so a screen reader pronounces it correctly.
- Icons that are the only content of a button have a text name.

## Where the app differs today

| In the app | Rule it breaks |
|---|---|
| Hints, dates and placeholders in `neutral-400` on white (2.58:1) | 4.5:1 for text |
| Input outlines in `neutral-300` (about 1.5:1) | 3:1 for control outlines |
| Focus ring at 35% opacity | Solid ring |
| Timestamp buttons are read as bare digits | A spoken name for the link |
