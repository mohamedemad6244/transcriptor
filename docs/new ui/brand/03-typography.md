# Typography

Two type families carry the brand, one per script, plus a monospace for times.

| Family | Token | Used for |
|---|---|---|
| Inter | `sans` | Latin-script text and the whole interface |
| Noto Sans Arabic | `arabic` | Arabic-script text; it is also the fallback inside `sans`, so a mixed sentence never falls back to a system font |
| System monospace | `mono` | Timestamps and ids |

Both are open-licence fonts served from Google Fonts. When a new script is added (Hebrew, Devanagari, CJK), use the Noto Sans family for that script so weights and proportions stay matched.

## The scale

| Style | Size / line | Weight | Use |
|---|---|---|---|
| `display` | 30 / 36 | 700 | One per page at most: the dashboard greeting, a landing headline |
| `title` | 24 / 32 | 700 | Page title, meeting title |
| `heading` | 16 / 24 | 600 | Card and dialog titles |
| `body` | 15 / 28 | 400 | Summaries, answers, task text |
| `body-sm` | 14 / 20 | 400 | Controls, table cells, descriptions |
| `label` | 12 / 16 | 600, capitals, +0.025em | Section labels and table headers, Latin script only |
| `caption` | 12 / 16 | 500 | Chips, dates, help text |
| `stat` | 30 / 36 | 700 | The number in a stat box |
| `transcript` | 16.8 / 2.1 | 400 | Transcript paragraphs |
| `arabic-body` | 15.2 / 1.9 | 400 | Arabic sentences outside the transcript |
| `timestamp` | 12 / 16 | 600, mono | Times and ids |

## Rules

- **Four weights:** 400 for reading; 500 for small interface text that has to hold its own (captions, chips, navigation items); 600 for emphasis, buttons and card titles; 700 for page titles and numbers. Nothing lighter than 400.
- **Sentence case** for every title, button and label. Capitals only in `label`.
- **Never letter-space Arabic.** Its letters join; spacing breaks the words. Negative tracking on `display` and `stat` applies to Latin text only.
- **Arabic needs more room.** Set it at least as large as the Latin text beside it and give it a line height of 1.9 or more. `transcript` and `arabic-body` exist for this.
- **No capitals in Arabic.** Where Latin uses `label`, Arabic uses `caption` at weight 600.
- **Numbers that line up use tabular figures:** stat boxes, tables, timestamps.
- **Western digits (0–9)** in the interface in every language, so a time looks the same in the transcript, the summary and a link.
- **A line of running text is about 65 characters wide** at most. Wide tables and transcripts may be wider.
- **No italics** for emphasis: Arabic has none. Use weight 600. Italic is allowed for a quoted line from the transcript in Latin script.

## Mixed-language lines

Meetings mix languages, so lines do too.

- Keep each word in its own script: «راجعنا الـ invoice مع العميل», not «الإنفويس».
- Set the paragraph's direction from its first strong letter, and align it to the start of that direction.
- Do not change font size or weight for the foreign words inside a line.
- A timestamp inside an Arabic line stays left to right: «اتفقنا عليها عند 02:37».

## In documents and slides

- Titles in Inter 700, body in Inter 400, Arabic in Noto Sans Arabic at the same weights.
- If the fonts are not available (an email client, a customer's computer), fall back to the system sans-serif. Never substitute a decorative or serif face.
