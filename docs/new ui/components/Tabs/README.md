Tabs switch between views of the same thing, such as the transcript, summary and requirements of one meeting.

**You provide:** two to six short labels, each optionally with a 16px icon, and which one is selected.

- One bar of `surface` with `border`, `radius-lg` and 4px of padding, as wide as the content area.
- Tabs share the width equally; labels are `body-sm` at weight 600 in `ink-muted`.
- The selected tab is a `brand` fill with `on-brand` text and `radius-md`. It is the page's sign of "you are here", so it does not count as the page's primary button.
- Hover on an unselected tab is `surface-sunken`.
- Arrow keys move between tabs; the selected tab is the one in the tab order.
- The order follows the reading direction: the first tab is on the right in a right-to-left layout.
- Do not use tabs for steps of a process, or for filters; a filter is a row of chips or a dropdown.
