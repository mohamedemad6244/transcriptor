A transcript line is one stretch of speech with the time it started; it is the unit everything else in MeetScribe points back to.

**You provide:** the start time, the text, and when speakers are known, the speaker's name.

- The time is a `timestamp` chip at the start of the line. Pressing the line plays the recording from that time.
- The text is `transcript` in every language. Its direction comes from its own first strong letter: an Arabic line starts on the right inside an English interface, and the time chip moves with it.
- The time chip itself is always left to right.
- Words from another language stay in their own script inside the line.
- The line now playing has a `brand-tint` ground and a 4px `brand` stripe on its start edge. This is the one place a coloured stripe is used.
- The speaker's name, when shown, is `caption` at weight 600 in `brand-ink` above the text.
- A line a person corrected shows a small "edited" mark; the original stays available.
- Lines are separated by a 1px `border`, not by gaps, so a long transcript reads as one document.
- Do not colour lines by speaker, and do not shrink the text to fit more on screen.
