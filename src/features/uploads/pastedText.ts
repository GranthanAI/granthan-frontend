/** Long pasted text becomes an attached .txt file (Composer). Pure decisions and naming; no React, no DOM. */
import { formatQuoted } from '@/lib/quote'

/** What an empty box sends along with a pasted-text file (the message API needs some text). */
export const PASTED_TEXT_PROMPT = 'Read the attached text and respond to it. If it asks something, answer that.'

/** As a textarea holds it: browsers turn CRLF / CR into LF, so limits are counted (and text put back) this way. */
export const asTyped = (text: string) => text.replace(/\r\n?/g, '\n')

export interface PasteContext {
  pasted: string
  draft: string
  selectionStart: number
  selectionEnd: number
  quote: string | null
  /** A paste of at least this many characters is attached as a file. */
  threshold: number
  /** The message limit, quote included. */
  max: number
}

/** True when the paste should become a file instead of going into the box. */
export function shouldAttachPaste({ pasted, draft, selectionStart, selectionEnd, quote, threshold, max }: PasteContext): boolean {
  const text = asTyped(pasted)
  if (!text.trim()) return false
  if (text.length >= threshold) return true
  const result = draft.slice(0, selectionStart) + text + draft.slice(selectionEnd)
  // Only when this paste is what takes the message over the limit (a box already over it stays as it is).
  return formatQuoted(quote, result).length > max && formatQuoted(quote, draft).length <= max
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const two = (n: number) => String(n).padStart(2, '0')

/** "Pasted text 29 Dec 11-25.txt" (local time), with " (2)", " (3)"… when taken. Never contains the pasted content. */
export function pastedTextName(now: Date, taken: Iterable<string>): string {
  const used = new Set(taken)
  const base = `Pasted text ${now.getDate()} ${MONTHS[now.getMonth()]} ${two(now.getHours())}-${two(now.getMinutes())}`
  let name = `${base}.txt`
  for (let n = 2; used.has(name); n++) name = `${base} (${n}).txt`
  return name
}

/** The first non-blank line, shortened: the chip shows it on one line. */
export function firstLine(text: string): string {
  return (/\S[^\r\n]{0,199}/.exec(text)?.[0] ?? '').trimEnd()
}
