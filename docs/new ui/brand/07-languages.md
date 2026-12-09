# Languages and direction

MeetScribe is used in more than one language at once: the interface in one, the meeting in another, and often two inside one sentence. These rules keep the brand the same in all of them.

## Three languages, kept apart

| What | Decided by | Example |
|---|---|---|
| Interface language | Each user | German menus and buttons |
| Meeting language | Each meeting | Arabic with English terms |
| Language of summaries and answers | The workspace, or the question asked | English summaries of Arabic meetings |

Never assume one from another. A German interface can show an Arabic transcript with an English summary.

## Direction

- **The interface** follows the interface language: the sidebar sits at the start edge, text aligns to the start.
- **Content** follows its own text. A transcript line, a task or a meeting title takes its direction from its first strong letter, whatever the interface language is.
- **Inside a row**, everything that belongs to the text moves with it: the checkbox, the chips and the timestamp sit at the start of an Arabic row on the right, and at the start of an English row on the left.
- **Lay out with start and end**, never left and right, so one design serves both directions.
- **Never mirror:** the logo's glyph, the audio player, timestamps, digits, charts with a time axis, and code.
- Test every screen in both directions with real mixed text before it ships.

## Scripts

| Script | Font | Notes |
|---|---|---|
| Latin | Inter | |
| Arabic (also Persian, Urdu) | Noto Sans Arabic | Larger size and line height: `transcript`, `arabic-body`. No letter-spacing, no capitals, no italics |
| Any script added later | The Noto Sans family for that script | Match weights 400, 600, 700 |

## The brand in other languages

- **The name stays MeetScribe**, in Latin letters, in every language.
- **The logo is never translated.** In right-to-left layouts only the order changes: the mark goes on the right of the name.
- **The tagline is translated by meaning**, not word for word, and approved once per language. English: "Every meeting, written down and followed through."
- **Product terms have one approved translation each.** The list for Arabic is in the Voice section; every new language gets its own list before its interface is written.
- **Names of other products stay as their owners write them:** Odoo, Zoom, Google Meet.

## Dates, times and numbers

- A time in the recording is always `mm:ss` or `h:mm:ss`, left to right, in Western digits, set in `timestamp`.
- Calendar dates follow the reader's locale ("Dec 1" for one reader, "1 Dez." for another).
- Durations use the same form everywhere: 10:52, not "10 min 52 s" in one place and "10m" in another.
- Counts use Western digits in the interface in every language.

## Writing text that will be translated

- Write whole sentences with named placeholders: "{n} tasks sent to Odoo", not "tasks sent:" followed by a number.
- Never build a sentence from pieces; word order differs between languages.
- Allow for length: German and Arabic are often a third longer than English. Buttons grow; they do not truncate.
- Plurals differ by language (Arabic has six forms). Give translators the number and let the plural rule of the language decide.
