import { ACCEPT } from './file-types'

const raw = import.meta.env.VITE_API_BASE_URL as string | undefined

/** API Gateway base URL (including /api/v1). The only backend origin the browser talks to. */
export const API_BASE_URL = (
  raw && raw.trim() ? raw.trim() : 'http://localhost:8080/api/v1'
).replace(/\/+$/, '')

/** Where "Contact support" goes (mailto:): VITE_SUPPORT_EMAIL, read when asked. Empty = no address configured, no link shown. */
export const supportEmail = (): string => ((import.meta.env.VITE_SUPPORT_EMAIL as string | undefined) ?? '').trim()

/** Connected apps (GitHub, Notion): VITE_ENABLE_CONNECTORS, read when asked. Off (the default) hides the Connectors settings page and its
 * navigation entry; the backend has its own switch (llm-service ENABLE_CONNECTORS). Accepts true/1/yes/on. */
export const connectorsEnabled = (): boolean =>
  /^(true|1|yes|on)$/i.test(((import.meta.env.VITE_ENABLE_CONNECTORS as string | undefined) ?? '').trim())

/** A paste of at least this many characters is attached as a .txt file (VITE_PASTE_AS_FILE_CHARS, default 5000), read when asked. */
export const pasteAsFileChars = (): number => {
  const n = Number(((import.meta.env.VITE_PASTE_AS_FILE_CHARS as string | undefined) ?? '').trim())
  return Number.isInteger(n) && n > 0 ? n : 5000
}

/** Attaching YouTube links: VITE_YOUTUBE_ENABLED, read when asked. Off by default; the backend has its own switch
 * (file-service YOUTUBE_ENABLED). Accepts true/1/yes/on. */
export const youtubeEnabled = (): boolean =>
  /^(true|1|yes|on)$/i.test(((import.meta.env.VITE_YOUTUBE_ENABLED as string | undefined) ?? '').trim())

export const REQUEST_TIMEOUT_MS = 30_000

/** File Service policy (file-service ALLOWED_EXTENSIONS / MAX_UPLOAD_SIZE_BYTES; see BACKEND_FOR_FRONTEND.md section 9). */
export const FILE_POLICY = {
  maxBytes: 104_857_600,
  accept: ACCEPT,
  label: 'documents (PDF, Word, PowerPoint, Excel, HTML), text, Markdown, CSV, source code or a .zip',
} as const
