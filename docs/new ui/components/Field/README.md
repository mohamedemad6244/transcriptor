A field takes one piece of information: a line of text, a date, or a choice from a list.

**You provide:** a label, the value, and where needed a placeholder, a help line or an error line.

- The label sits above the field in `caption`, `ink-muted`. A placeholder never replaces the label.
- The field is 40px high with `radius-md`, a `surface` fill and a 1px `border-control` outline; text is `body-sm` in `ink`.
- Placeholder text is `ink-subtle` and shows an example, not an instruction.
- Focus adds a solid 3px `focus` ring. It does not remove the outline.
- An error turns the outline `danger` and puts one line under the field in `danger-ink` that says how to fix it. The colour is never the only sign.
- A dropdown is the same box with a chevron at the end edge. Lists longer than about ten items get a search box at the top.
- Fields take the direction of their content: an email or a web address stays left to right inside a right-to-left form.
