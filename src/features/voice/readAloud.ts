import { create } from 'zustand'
import { VOICE_COPY } from '@/content/quickwins'
import { useVoiceStore } from './voice.store'

const MAX_UTTERANCE = 200

/** Read-aloud is offered for English answers only, in Indian English. */
export const READ_LANG = 'en-IN'

// Hindi written in Latin letters (Hinglish). Words that are also English ones ("to", "main", "the") are left out.
const HINGLISH = new Set(
  ('hai hain nahi nahin kya kyu kyun kyunki kaise aur ka ki ke ko se mein toh bhi agar lekin matlab isliye yeh ye woh wo ' +
    'aap tum hum mera tera apna kuch sab bahut thoda accha theek raha rahi rahe sakta sakte sakti hota hoti hote karta ' +
    'karte karna karo kiya gaya jata jaata wala wali liye phir abhi samajh').split(' '),
)
const ENGLISH = new Set('the a an is are was were be of to and in it you your that this for with on as can or if not by from will we they has have'.split(' '))

/**
 * Whether an answer is written in English, so it can be read aloud. Code, tables and math are not judged. A stray
 * Greek letter or a quoted word does not count against it; Hindi (in either script) and other languages do.
 */
export function isEnglish(markdown: string): boolean {
  const prose = markdown
    .replace(/```[\s\S]*?(```|$)/g, ' ')
    .replace(/`[^`]*`/g, ' ')
    .replace(/\$\$[\s\S]*?\$\$|\$[^$\n]+\$/g, ' ')
    .replace(/^\|.*\|[ \t]*$/gm, ' ')
    .replace(/\]\([^)]*\)|https?:\/\/\S+/g, ' ')
  const letters = prose.match(/\p{L}/gu) ?? []
  const foreign = letters.filter((c) => !/\p{Script=Latin}/u.test(c)).length
  if (foreign > letters.length * 0.03) return false
  const words = prose.toLowerCase().match(/\p{L}+/gu) ?? []
  const hinglish = words.filter((w) => HINGLISH.has(w)).length
  if (hinglish >= 2 && hinglish > words.length * 0.08) return false
  // a longer text with almost none of English's small words is another language written in Latin letters
  return words.length < 20 || words.filter((w) => ENGLISH.has(w)).length >= words.length * 0.07
}

/** Markdown -> text a speech engine can read: code, diagrams and tables are announced, not read; links keep their text. */
export function markdownToSpeech(md: string): string {
  let t = md.replace(/\r\n/g, '\n')
  // fenced blocks: diagrams (mermaid / manim) and code
  t = t.replace(/```(\w*)[^\n]*\n[\s\S]*?```/g, (_m, lang: string) => {
    const l = lang.toLowerCase()
    return `\n${l === 'mermaid' || l === 'manim' ? VOICE_COPY.diagramSkipped : VOICE_COPY.codeSkipped}.\n`
  })
  t = t.replace(/```[\s\S]*$/g, `\n${VOICE_COPY.codeSkipped}.\n`) // an unterminated fence
  // tables: a run of lines that start with a pipe
  t = t.replace(/(?:^\|.*\|[ \t]*\n?)+/gm, `\n${VOICE_COPY.tableSkipped}.\n`)
  // math: $$...$$ and $...$ -> its plain text
  t = t.replace(/\$\$([\s\S]*?)\$\$/g, (_m, x: string) => ` ${plainMath(x)} `)
  t = t.replace(/\$([^$\n]+)\$/g, (_m, x: string) => ` ${plainMath(x)} `)
  // images dropped, links keep their text
  t = t.replace(/!\[[^\]]*]\([^)]*\)/g, '')
  t = t.replace(/\[([^\]]+)]\([^)]*\)/g, '$1')
  t = t.replace(/<[^>]+>/g, '')
  // inline code keeps its text; markup characters go
  t = t.replace(/`([^`]*)`/g, '$1')
  t = t.replace(/^\s{0,3}#{1,6}\s+/gm, '')
  t = t.replace(/^\s*>\s?/gm, '')
  t = t.replace(/^\s*[-*+]\s+/gm, '')
  t = t.replace(/^\s*\d+[.)]\s+/gm, '')
  t = t.replace(/(\*\*|__|\*|_|~~)/g, '')
  t = t.replace(/^[-*_]{3,}\s*$/gm, '')
  return t.replace(/[ \t]+/g, ' ').replace(/\n{2,}/g, '\n').trim()
}

function plainMath(x: string): string {
  return x
    .replace(/\\frac\{([^}]*)}\{([^}]*)}/g, '$1 over $2')
    .replace(/\\sqrt\{([^}]*)}/g, 'square root of $1')
    .replace(/\\(?:cdot|times)/g, ' times ')
    .replace(/\\(?:le|leq)\b/g, ' less than or equal to ')
    .replace(/\\(?:ge|geq)\b/g, ' greater than or equal to ')
    .replace(/\\[a-zA-Z]+/g, ' ')
    .replace(/\^/g, ' to the power of ')
    .replace(/[{}_\\]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
}

/** Sentences of at most ~200 characters: long single utterances stop early in Chrome. */
export function splitSentences(text: string, max = MAX_UTTERANCE): string[] {
  const out: string[] = []
  const pieces = text
    .split(/\n+/)
    .flatMap((line) => line.match(/[^.!?।]+[.!?।]+["')\]]*\s*|[^.!?।]+$/g) ?? [line])
    .map((s) => s.trim())
    .filter(Boolean)
  for (const piece of pieces) {
    if (piece.length <= max) {
      out.push(piece)
      continue
    }
    let rest = piece
    while (rest.length > max) {
      let cut = rest.lastIndexOf(' ', max)
      if (cut < max * 0.4) cut = max
      out.push(rest.slice(0, cut).trim())
      rest = rest.slice(cut).trim()
    }
    if (rest) out.push(rest)
  }
  return out
}

export const speechSupported = () => typeof globalThis !== 'undefined' && 'speechSynthesis' in globalThis && typeof SpeechSynthesisUtterance !== 'undefined'

/** The voice for a language tag: the same tag first (en-IN for English), then the same language, else null (default voice). */
export function pickVoice(voices: SpeechSynthesisVoice[], lang: string, uri?: string | null): SpeechSynthesisVoice | null {
  if (uri) {
    const chosen = voices.find((v) => v.voiceURI === uri)
    if (chosen) return chosen
  }
  const l = lang.toLowerCase()
  const base = l.split('-')[0]!
  return voices.find((v) => v.lang.toLowerCase().replace('_', '-') === l) ?? voices.find((v) => v.lang.toLowerCase().startsWith(base)) ?? null
}

async function loadVoices(): Promise<SpeechSynthesisVoice[]> {
  const synth = globalThis.speechSynthesis
  const now = synth.getVoices()
  if (now.length) return now
  return new Promise((resolve) => {
    const done = () => resolve(synth.getVoices())
    synth.addEventListener?.('voiceschanged', done, { once: true })
    setTimeout(done, 1000) // some browsers never fire it
  })
}

interface SpeechState {
  /** Key of the message being read (one reading at a time across the app). */
  speaking: string | null
  speak: (key: string, markdown: string, lang: string) => Promise<void>
  stop: () => void
}

let session = 0

export const useSpeech = create<SpeechState>()((set, get) => ({
  speaking: null,
  stop: () => {
    session++
    if (speechSupported()) globalThis.speechSynthesis.cancel()
    set({ speaking: null })
  },
  speak: async (key, markdown, lang) => {
    if (!speechSupported()) return
    if (get().speaking === key) return get().stop()
    get().stop() // starting another reading stops the first
    const mine = ++session
    const sentences = splitSentences(markdownToSpeech(markdown))
    if (!sentences.length) return
    set({ speaking: key })
    const voices = await loadVoices()
    if (mine !== session) return
    const { speed, voiceURI } = useVoiceStore.getState()
    // a voice saved for another language is not used for this one
    const saved = voices.find((v) => v.voiceURI === voiceURI && v.lang.toLowerCase().startsWith(lang.split('-')[0]!.toLowerCase()))
    const voice = pickVoice(voices, lang, saved?.voiceURI)
    const synth = globalThis.speechSynthesis
    sentences.forEach((s, i) => {
      const u = new SpeechSynthesisUtterance(s)
      u.lang = voice?.lang ?? lang
      if (voice) u.voice = voice
      u.rate = speed
      const last = i === sentences.length - 1
      u.onend = () => {
        if (last && mine === session) set({ speaking: null })
      }
      u.onerror = () => {
        if (mine === session) set({ speaking: null })
      }
      synth.speak(u)
    })
  },
}))
