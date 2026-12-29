/**
 * Pasted-text attachments that must outlive one composer, because the text exists nowhere else the user can get it back from:
 *  - `kept`: a composer closed (navigation, floating window) with a pasted text still attached; the next one for that key takes it.
 *  - `sent`: a message with a pasted text is on its way; if a plan limit refuses it, the chip and what was typed come back.
 * In memory only, like drafts; entries are tied to the account that created them.
 */
import { create } from 'zustand'
import { useAuthStore } from '@/stores/auth.store'
import type { Attachment } from './useAttachments'

export interface Typed {
  text: string
  quote: string | null
}

interface PastedState {
  kept: Record<string, { owner: string | undefined; items: Attachment[] }>
  sent: Record<string, { owner: string | undefined; item: Attachment; typed: Typed }>
  keep: (key: string, items: Attachment[]) => void
  take: (key: string) => Attachment[]
  remember: (items: Attachment[], typed: Typed) => void
  forget: (documentIds: string[]) => void
  /** A refused send: hands the pasted attachments back to composer `key`; returns what had been typed, or null if none were in it. */
  handBack: (key: string, documentIds: string[]) => Typed | null
}

const owner = () => useAuthStore.getState().user?.id

export const usePastedStore = create<PastedState>((set, get) => ({
  kept: {},
  sent: {},
  keep: (key, items) =>
    set((s) => {
      const prev = s.kept[key]?.owner === owner() ? (s.kept[key]?.items ?? []) : []
      return { kept: { ...s.kept, [key]: { owner: owner(), items: [...prev, ...items] } } }
    }),
  take: (key) => {
    const entry = get().kept[key]
    if (!entry) return []
    set((s) => {
      const { [key]: _drop, ...rest } = s.kept
      void _drop
      return { kept: rest }
    })
    return entry.owner === owner() ? entry.items : []
  },
  remember: (items, typed) =>
    set((s) => {
      const sent = { ...s.sent }
      for (const item of items) if (item.documentId) sent[item.documentId] = { owner: owner(), item, typed }
      return { sent }
    }),
  forget: (documentIds) =>
    set((s) => {
      if (!documentIds.some((id) => id in s.sent)) return s
      return { sent: Object.fromEntries(Object.entries(s.sent).filter(([id]) => !documentIds.includes(id))) }
    }),
  handBack: (key, documentIds) => {
    const found = documentIds.map((id) => get().sent[id]).filter((e) => !!e && e.owner === owner())
    if (!found.length) return null
    get().forget(documentIds)
    get().keep(key, found.map((e) => e!.item))
    return found[0]!.typed
  },
}))
