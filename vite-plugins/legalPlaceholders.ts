import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { Plugin } from 'vite'

/** Every [[NAME]] (including [[DECIDE: ...]]) that is still in the text. */
export const PLACEHOLDER_RE = /\[\[[^\]]+\]\]/g

export interface PlaceholderHit {
  file: string
  placeholder: string
}

/** Pure check over file name -> text. */
export function findPlaceholders(files: Record<string, string>): PlaceholderHit[] {
  const hits: PlaceholderHit[] = []
  for (const [file, text] of Object.entries(files))
    for (const m of text.match(PLACEHOLDER_RE) ?? []) hits.push({ file, placeholder: m })
  return hits
}

export function readLegalDir(dir: string): Record<string, string> {
  const out: Record<string, string> = {}
  for (const f of readdirSync(dir)) if (f.endsWith('.md')) out[f] = readFileSync(join(dir, f), 'utf8')
  return out
}

export function placeholderMessage(hits: PlaceholderHit[]): string {
  const names = [...new Set(hits.map((h) => h.placeholder))].sort()
  return (
    `Unfilled placeholders in src/content/legal (${hits.length} occurrences). Fill them before a production build:\n` +
    names.map((n) => `  ${n}`).join('\n')
  )
}

/** Fails `vite build --mode production` while any [[...]] placeholder is left in the legal content. Other modes pass. */
export function legalPlaceholderCheck(dir = 'src/content/legal'): Plugin {
  let mode = ''
  let root = process.cwd()
  return {
    name: 'granthan-legal-placeholders',
    apply: 'build',
    configResolved(c) {
      mode = c.mode
      root = c.root
    },
    buildStart() {
      if (mode !== 'production') return
      const hits = findPlaceholders(readLegalDir(join(root, dir)))
      if (hits.length) this.error(placeholderMessage(hits))
    },
  }
}
