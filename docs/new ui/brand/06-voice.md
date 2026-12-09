# Voice and tone

MeetScribe talks like a careful colleague who took the notes: exact, brief, and never dramatic.

## Four rules

1. **Say what happened, then what to do.** "Could not reach Odoo. Check the address in Settings."
2. **Use the reader's words.** A person has tasks and meetings. They do not have "action item entities" or "transcription jobs".
3. **Be exact.** "3 tasks sent" beats "Tasks sent successfully". "2 of 14 done" beats "In progress".
4. **Stay level.** No exclamation marks, no "Oops", no "Awesome". Good news and bad news are said in the same calm way.

## Mechanics

- Sentence case for everything: "New meeting", not "New Meeting".
- Buttons are a verb and its object: "Summarize this meeting", "Send to Odoo". Not "OK", "Submit" or "Yes".
- The confirmation uses the same verb: "Send" leads to "Sent".
- Address the reader as "you". In English the product has no "we": an error drops the subject ("Could not copy"). In Arabic, errors today are written in the first person («مقدرتش أنسخ»), which is how the sentence is said naturally; keep that form until the Arabic register is decided.
- No "please" in front of routine instructions. Keep it for when you are asking a favour.
- Numbers as digits. Times as 02:37. Dates in the reader's locale.
- A full stop at the end of a sentence; none after a button, a label or a title.

## Tone by situation

| Situation | Tone | English | Arabic |
|---|---|---|---|
| Empty state | Helpful, one step | No summary yet. Open the meeting to summarize it. | مفيش ملخص لسه. افتح الاجتماع واعمل ملخص. |
| Working | Factual | Reading the transcript... | بيقرا التفريغ... |
| Success | Exact, short | 3 tasks sent to Odoo. | 3 مهام اتبعتت لـ Odoo. |
| Warning | States the gap | 10 tasks have no owner. | 10 مهام من غير مسؤول. |
| Error you can fix | Cause, then fix | Could not reach Odoo. Check the address in Settings. | مقدرتش أوصل لـ Odoo. راجع العنوان في الإعدادات. |
| Error you cannot fix | Honest, with a next step | The recording could not be read. Upload it again, or try a different file. | الملف ماتقراش. ارفعه تاني أو جرّب ملف مختلف. |
| Destructive action | Plain about the result | Delete this meeting? Its transcript and summary are deleted too. | تمسح الاجتماع ده؟ التفريغ والملخص هيتمسحوا كمان. |
| AI is unsure | Says so | This was not mentioned in the meeting. | الكلام ده ماتقالش في الاجتماع. |

## Arabic

- The Arabic interface today is written in everyday Egyptian Arabic, the way the first users speak in their meetings. It is direct and warm, and never slang.
- Which Arabic to use for other markets (a neutral Modern Standard Arabic, or one version per region) is an open decision. Until it is made, write new Arabic text in the same register as the existing text.
- Keep technical terms in Latin letters, with the Arabic article written «الـ» before them: «الـ invoice», «الـ API».
- Use Western digits (0–9): «3 مهام», «02:37».
- Do not translate the names of other products: Odoo, Google, Microsoft.
- Arabic commands carry a gender. The interface uses the short masculine form («راجع الإعدادات»), the usual convention in Arabic software. Where a sentence can be a statement instead of a command, prefer the statement.

## Writing for AI output

The summaries, tasks and answers the product writes follow the same voice.

- A summary states what was agreed, in the meeting's own terms, and does not praise the meeting.
- A task starts with a verb and names one outcome: "Send the API spec to the client".
- An answer gives the answer first, then the time it came from.
- When the transcript does not contain the answer, say so. Never fill the gap.

## One name per thing

Use the left column. The right column is what to stop writing. The Arabic words are the ones the interface already uses wherever it has one; they are a proposal until an Arabic editor signs them off.

| Use | Arabic | Not |
|---|---|---|
| Meeting | اجتماع | Session, call, recording (the recording is the file) |
| Transcript | تفريغ | Transcription (that is the act), text, script. In Arabic not «النص», which the transcript tab says today |
| Summary | ملخص | Recap, minutes, overview |
| Task | مهمة | Action item, to-do, ticket |
| Owner | مسؤول | Assignee, responsible, user |
| Due date | ميعاد | Deadline, due, target |
| Decision | قرار | Agreement, outcome |
| Requirement | متطلب | Spec, feature request |
| Risk | خطر | Issue, concern |
| Open question | سؤال مفتوح | Unknown, to be decided |
| Project | مشروع | Workspace (a workspace is the whole company), client |
| Speaker | متكلم | Participant, voice |
| Share link | لينك مشاركة | Public URL |

The product today mixes "action items" and "tasks", and "owner" and "assignee". New text uses "task" and "owner".
