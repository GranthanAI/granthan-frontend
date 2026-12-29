# Long pasted text becomes a file (frontend half)

## What it does
- A paste of 5,000+ characters (`VITE_PASTE_AS_FILE_CHARS`), or one that would take the message (quote included) over 8,000, is attached as
  `Pasted text <day> <Mon> <HH-mm>.txt` and uploaded through the existing path. Typing, dictation and code never convert.
- The chip has a one-line preview, the character count, View (plain text + Copy), Put back in message (only while it fits), Retry and Remove.
- An empty box with a ready pasted text sends `Read the attached text and respond to it. If it asks something, answer that.`
- Settings > AI preferences > Pasting: "Turn long pasted text into a file" (this browser only, default on).

## Choices made where the brief did not say
- Characters are counted as the message box counts them (line breaks as one; an emoji as two or more). The file keeps the exact text.
- Put back inserts at the cursor and does not replace a selection, so no typed text is lost.
- A failed pasted text stays on the composer when another message is sent.
- A pasted text survives leaving the chat or closing a floating window (memory only, same account; a reload loses it, like drafts).
- `documents_per_tree` is enforced when the message is sent, not at upload. On that refusal the chip comes back and the box holds only
  what was typed. File size and storage limits are refused at upload; the chip shows the failure.

## Known gaps
- **llm-service half not done.** The model gets only what retrieval returns for the message text. With an empty box that text is the generic
  stand-in, so answers about a pasted text may miss most of it until full text is sent.
- A new chat started with only a pasted text is titled from the stand-in sentence.
- Dismissing a message that failed to send for a non-plan reason drops the chip, as it does for other files today.
- Paste/upload-to-READY time for 10 KB, 100 KB, 1 MB: **not measured** (the gateway was not reachable on 127.0.0.1:8080).
- Not tried in a real browser; covered by tests with a mocked HTTP boundary only.

## Manual checklist
- [ ] Paste a short text: it goes into the box.
- [ ] Paste 6,000 characters: a chip appears, the box and cursor are unchanged.
- [ ] Type a few thousand characters, then paste enough to pass 8,000: a chip appears.
- [ ] Copy a screenshot or a file and paste: nothing new happens.
- [ ] View: full text, scrolls, Copy works, Escape closes and focus returns to View.
- [ ] Put back in message: text lands at the cursor, chip goes, no new chip.
- [ ] Send with an empty box once "Ready"; the stand-in shows as your message.
- [ ] Go offline, paste: the upload fails; go online, Retry.
- [ ] On Free, attach a fourth document in one tree and send: the plan notice appears and the chip returns.
- [ ] Settings switch off: a long paste goes into the box.
- [ ] Repeat the paste in a floating window.
- [ ] Screen reader: "Long text attached as a file" is read once per paste.
- [ ] Time paste to "Ready" for 10 KB, 100 KB and 1 MB.

## Checks
`npm run typecheck` and `npm run lint`: clean. `npm test`: 887 passed of 887 (51 files), 31 of them new in `src/test/pasted-text.test.tsx`.
