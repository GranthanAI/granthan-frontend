import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { errorMessage } from '@/lib/errors'
import { reportBillingError } from '@/stores/billing-notice.store'
import { NEW_CHAT_DRAFT } from '@/stores/draft.store'
import { uuid } from '@/lib/utils'
import { useAuthStore } from '@/stores/auth.store'
import { inferType, validateFile } from '@/lib/validation'
import { fileService } from '@/services/file.service'
import type { FileStatus } from '@/types/api'
import { usePastedStore } from './pasted.store'
import { pastedTextName } from './pastedText'

export interface Attachment {
  localId: string
  file: File
  /** Upload phase (client) then backend lifecycle (UPLOADED -> PROCESSING -> READY | FAILED). */
  phase: 'uploading' | 'upload_failed' | 'processing' | 'ready' | 'failed'
  progress: number
  documentId: string | null
  backendStatus: FileStatus | null
  error?: string
  /** The exact pasted text, for a file made from a long paste. Kept so it can be viewed and put back. */
  pasted?: string
}

const POLL_MS = 2000
/** Text files are ready almost at once: the first checks come after 0.5 s and 1 s, then every POLL_MS. */
const TEXT_POLL_WAITS = [500, 500]
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))
const POLL_MAX_MS = 5 * 60_000

/**
 * Composer attachments: validate -> presigned upload -> complete -> poll status until the
 * backend reports READY (or FAILED). A file is only usable in a message once READY because
 * ingestion/indexing is asynchronous.
 *
 * With a `keepKey` (the composer's draft key), pasted texts still attached when the composer closes are picked up by the next one.
 */
export function useAttachments(conversationId: string | null, keepKey?: string) {
  const [items, setItems] = useState<Attachment[]>([])
  const [rejections, setRejections] = useState<string[]>([])
  const aborts = useRef(new Map<string, AbortController>())
  const alive = useRef(true)
  const itemsRef = useRef<Attachment[]>([])
  /** Attachments in a message being submitted: not to be kept if the composer closes meanwhile. */
  const sending = useRef(new Set<string>())

  useLayoutEffect(() => {
    itemsRef.current = items
  }, [items])

  useEffect(() => {
    alive.current = true
    const map = aborts.current
    return () => {
      alive.current = false
      map.forEach((c) => c.abort())
      map.clear()
    }
  }, [])

  useEffect(() => {
    if (keepKey === undefined) return
    const inFlight = sending.current
    return () => {
      const keep = itemsRef.current.filter((a) => a.pasted !== undefined && !inFlight.has(a.localId))
      if (keep.length && useAuthStore.getState().status !== 'anonymous') usePastedStore.getState().keep(keepKey, keep)
    }
  }, [keepKey])

  const patch = useCallback((localId: string, p: Partial<Attachment>) => {
    if (!alive.current) return
    setItems((cur) => cur.map((a) => (a.localId === localId ? { ...a, ...p } : a)))
  }, [])

  const poll = useCallback(
    async (localId: string, documentId: string, signal: AbortSignal, name: string) => {
      const started = Date.now()
      const waits = inferType(name).startsWith('text/') ? [...TEXT_POLL_WAITS] : [0]
      while (!signal.aborted && Date.now() - started < POLL_MAX_MS) {
        const wait = waits.shift() ?? POLL_MS
        if (wait) await sleep(wait)
        if (signal.aborted) return
        try {
          const s = await fileService.status(documentId, signal)
          if (s.status === 'READY') return patch(localId, { phase: 'ready', backendStatus: s.status })
          if (s.status === 'FAILED' || s.status === 'DELETED' || s.status === 'DELETING')
            return patch(localId, {
              phase: 'failed',
              backendStatus: s.status,
              error: s.error_message || 'Processing failed. You can retry or remove this file.',
            })
          patch(localId, { phase: 'processing', backendStatus: s.status })
        } catch (e) {
          if (signal.aborted) return
          const msg = errorMessage(e)
          if (/not.?found|access/i.test(msg)) return patch(localId, { phase: 'failed', error: msg })
        }
      }
      if (!signal.aborted)
        patch(localId, { phase: 'failed', error: 'Processing is taking too long. Retry later.' })
    },
    [patch],
  )

  const start = useCallback(
    async (localId: string, file: File) => {
      const ctrl = new AbortController()
      aborts.current.set(localId, ctrl)
      patch(localId, { phase: 'uploading', progress: 0, error: undefined })
      try {
        const { document_id } = await fileService.upload(file, {
          conversationId,
          signal: ctrl.signal,
          onProgress: (f) => patch(localId, { progress: f }),
        })
        patch(localId, { documentId: document_id, phase: 'processing', progress: 1, backendStatus: 'UPLOADED' })
        await poll(localId, document_id, ctrl.signal, file.name)
      } catch (e) {
        if (ctrl.signal.aborted) return
        // A plan limit (file size, storage, credits) is explained above the composer; the chip still shows it failed.
        reportBillingError(conversationId ?? NEW_CHAT_DRAFT, e)
        patch(localId, { phase: 'upload_failed', error: errorMessage(e) })
      }
    },
    [conversationId, patch, poll],
  )

  const add = useCallback(
    (files: File[]) => {
      const bad: string[] = []
      const fresh: Attachment[] = []
      for (const file of files) {
        const check = validateFile(file)
        if (!check.ok) {
          bad.push(check.reason)
          continue
        }
        fresh.push({
          localId: uuid(),
          file,
          phase: 'uploading',
          progress: 0,
          documentId: null,
          backendStatus: null,
        })
      }
      setRejections(bad)
      if (!fresh.length) return
      setItems((cur) => [...cur, ...fresh])
      fresh.forEach((a) => void start(a.localId, a.file))
    },
    [start],
  )

  /** Attaches pasted text as a .txt file. `takenNames`: other names already attached. It always gets a chip: the text must not be lost. */
  const addPasted = useCallback(
    (text: string, takenNames: string[] = []) => {
      const name = pastedTextName(new Date(), [...takenNames, ...itemsRef.current.map((a) => a.file.name)])
      const file = new File([text], name, { type: 'text/plain' })
      const check = validateFile(file)
      const item: Attachment = {
        localId: uuid(),
        file,
        phase: check.ok ? 'uploading' : 'upload_failed',
        error: check.ok ? undefined : check.reason,
        progress: 0,
        documentId: null,
        backendStatus: null,
        pasted: text,
      }
      itemsRef.current = [...itemsRef.current, item]
      setItems((cur) => [...cur, item])
      if (check.ok) void start(item.localId, file)
    },
    [start],
  )

  /** Puts back attachments kept from an earlier composer (or a refused send) and carries on where they stopped. */
  const restore = useCallback(
    (kept: Attachment[]) => {
      if (!kept.length) return
      setItems((cur) => [...cur, ...kept.filter((k) => !cur.some((a) => a.localId === k.localId))])
      // Deferred: in StrictMode the effect that calls this is torn down (aborting requests) and run again at once.
      queueMicrotask(() => {
        for (const a of kept) {
          if (!alive.current || aborts.current.has(a.localId)) continue
          if (a.phase === 'uploading') void start(a.localId, a.file)
          else if (a.phase === 'processing' && a.documentId) {
            const ctrl = new AbortController()
            aborts.current.set(a.localId, ctrl)
            void poll(a.localId, a.documentId, ctrl.signal, a.file.name)
          }
        }
      })
    },
    [poll, start],
  )

  const remove = useCallback((localId: string) => {
    aborts.current.get(localId)?.abort()
    aborts.current.delete(localId)
    setItems((cur) => cur.filter((a) => a.localId !== localId))
  }, [])

  const retry = useCallback(
    async (localId: string) => {
      const a = items.find((x) => x.localId === localId)
      if (!a) return
      if (a.phase === 'upload_failed' || !a.documentId) return void start(localId, a.file)
      // Backend processing failed: ask File Service to re-run ingestion.
      const ctrl = new AbortController()
      aborts.current.set(localId, ctrl)
      patch(localId, { phase: 'processing', error: undefined })
      try {
        await fileService.retry(a.documentId)
        await poll(localId, a.documentId, ctrl.signal, a.file.name)
      } catch (e) {
        if (!ctrl.signal.aborted) patch(localId, { phase: 'failed', error: errorMessage(e) })
      }
    },
    [items, patch, poll, start],
  )

  const markSending = useCallback((localIds: string[], on: boolean) => {
    for (const id of localIds) {
      if (on) sending.current.add(id)
      else sending.current.delete(id)
    }
  }, [])

  /** After a send: drops the attachments that were there when it started. A pasted text that failed stays, so it is not lost. */
  const clear = useCallback((localIds: string[]) => {
    const gone = new Set(
      itemsRef.current
        .filter((a) => localIds.includes(a.localId) && !(a.pasted !== undefined && (a.phase === 'failed' || a.phase === 'upload_failed')))
        .map((a) => a.localId),
    )
    for (const id of gone) {
      aborts.current.get(id)?.abort()
      aborts.current.delete(id)
      sending.current.delete(id)
    }
    itemsRef.current = itemsRef.current.filter((a) => !gone.has(a.localId))
    setItems((cur) => cur.filter((a) => !gone.has(a.localId)))
    setRejections([])
  }, [])

  const readyIds = items.filter((a) => a.phase === 'ready' && a.documentId).map((a) => a.documentId!)
  const blocking = items.some((a) => a.phase === 'uploading' || a.phase === 'processing')
  const hasFailed = items.some((a) => a.phase === 'failed' || a.phase === 'upload_failed')

  return { items, rejections, add, addPasted, restore, markSending, remove, retry, clear, readyIds, blocking, hasFailed, dismissRejections: () => setRejections([]) }
}
