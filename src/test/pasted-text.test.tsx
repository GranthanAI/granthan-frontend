import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import './load-tolerant'
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router-dom'
import { Composer, MAX_MESSAGE_CHARS } from '@/components/chat/Composer'
import { AiPreferencesSettings } from '@/components/settings/AiPreferencesSettings'
import { cancelRun, sendMessage } from '@/features/messages/chat-controller'
import { DEFAULT_PREFERENCES } from '@/features/preferences/usePreferences'
import { useModeSelectionStore, useToolSelectionStore } from '@/features/tools/useTools'
import { usePastedStore } from '@/features/uploads/pasted.store'
import { asTyped, firstLine, PASTED_TEXT_PROMPT, pastedTextName, shouldAttachPaste, type PasteContext } from '@/features/uploads/pastedText'
import { ConversationView } from '@/pages/ChatPages'
import { pasteAsFileChars } from '@/lib/config'
import { useAuthStore } from '@/stores/auth.store'
import { useBillingNoticeStore } from '@/stores/billing-notice.store'
import { useChatStore } from '@/stores/chat.store'
import { useDraftStore } from '@/stores/draft.store'
import { useQuoteStore } from '@/stores/quote.store'
import { useUiStore } from '@/stores/ui.store'

const long = (n: number, ch = 'a') => ch.repeat(n)

describe('shouldAttachPaste', () => {
  const ctx = (over: Partial<PasteContext>): PasteContext => ({
    pasted: '', draft: '', selectionStart: (over.draft ?? '').length, selectionEnd: (over.draft ?? '').length, quote: null, threshold: 5000, max: 8000, ...over,
  })

  it('converts from the threshold up: 4,999 no, 5,000 yes', () => {
    expect(shouldAttachPaste(ctx({ pasted: long(4999) }))).toBe(false)
    expect(shouldAttachPaste(ctx({ pasted: long(5000) }))).toBe(true)
  })

  it('converts when the paste would push the message over the limit', () => {
    expect(shouldAttachPaste(ctx({ draft: long(3000), pasted: long(5500) }))).toBe(true)
    expect(shouldAttachPaste(ctx({ draft: long(7000), pasted: long(1500) }))).toBe(true)
    expect(shouldAttachPaste(ctx({ draft: long(7000), pasted: long(1000) }))).toBe(false) // exactly 8,000 fits
  })

  it('counts the selection as replaced, and the quote as part of the message', () => {
    expect(shouldAttachPaste(ctx({ draft: long(7000), selectionStart: 0, selectionEnd: 2000, pasted: long(1500) }))).toBe(false)
    expect(shouldAttachPaste(ctx({ draft: long(7000), quote: long(900, 'q'), pasted: long(100) }))).toBe(true)
  })

  it('leaves a box that is already over the limit, and blank text, alone', () => {
    expect(shouldAttachPaste(ctx({ draft: long(8001), pasted: 'ok' }))).toBe(false)
    expect(shouldAttachPaste(ctx({ pasted: ' \n'.repeat(5000) }))).toBe(false)
  })

  it('counts Windows line breaks as the box would hold them', () => {
    expect(shouldAttachPaste(ctx({ pasted: 'a\r\n'.repeat(2000) }))).toBe(false) // 4,000 as typed
  })

  it('names by local time, numbering repeats, and previews one line', () => {
    const now = new Date(2026, 11, 29, 11, 25)
    expect(pastedTextName(now, [])).toBe('Pasted text 29 Dec 11-25.txt')
    expect(pastedTextName(now, ['Pasted text 29 Dec 11-25.txt'])).toBe('Pasted text 29 Dec 11-25 (2).txt')
    expect(pastedTextName(now, ['Pasted text 29 Dec 11-25.txt', 'Pasted text 29 Dec 11-25 (2).txt'])).toBe('Pasted text 29 Dec 11-25 (3).txt')
    expect(pastedTextName(new Date(2026, 0, 5, 9, 7), [])).toBe('Pasted text 5 Jan 09-07.txt')
    expect(firstLine('\n\n  Hello there \r\nsecond')).toBe('Hello there')
    expect(asTyped('a\r\nb\rc')).toBe('a\nb\nc')
  })

  it('reads the threshold from VITE_PASTE_AS_FILE_CHARS, defaulting to 5000', () => {
    expect(pasteAsFileChars()).toBe(5000)
    vi.stubEnv('VITE_PASTE_AS_FILE_CHARS', '100')
    expect(pasteAsFileChars()).toBe(100)
    vi.stubEnv('VITE_PASTE_AS_FILE_CHARS', 'lots')
    expect(pasteAsFileChars()).toBe(5000)
    vi.unstubAllEnvs()
  })
})

// ---- composer: only the HTTP boundary (fetch and the storage XHR) is mocked ----

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })
const denial = (limit: string, message: string) => ({ detail: { code: 'billing_denied', reason: 'plan_limit', message_key: `limit.${limit}`, limit, message } })

const uploaded: File[] = []
let storageFails = 0
class FakeXhr {
  status = 200
  upload: { onprogress?: unknown } = {}
  onload?: () => void
  onerror?: () => void
  onabort?: () => void
  open() {}
  setRequestHeader() {}
  abort() {}
  send(body: File) {
    uploaded.push(body)
    queueMicrotask(() => {
      if (storageFails > 0) {
        storageFails--
        this.onerror?.()
      } else this.onload?.()
    })
  }
}

interface Api {
  status?: string
  initiate?: () => Response | undefined
  message?: () => Response | undefined
}

function mockApi(api: Api = {}) {
  const posts: Array<Record<string, unknown>> = []
  const calls: string[] = []
  let n = 0
  vi.stubGlobal('XMLHttpRequest', FakeXhr)
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: string, init?: RequestInit) => {
      const path = new URL(input).pathname.replace('/api/v1', '')
      const method = init?.method ?? 'GET'
      calls.push(`${method} ${path}`)
      if (path === '/files/upload/initiate') return api.initiate?.() ?? json(200, { document_id: `d${++n}`, upload_method: 'PUT', upload_url: 'http://storage/x' })
      if (path.endsWith('/complete')) return json(200, {})
      if (path.endsWith('/status')) return json(200, { status: api.status ?? 'READY' })
      if (method === 'POST' && path.endsWith('/messages')) {
        posts.push(JSON.parse(String(init!.body)))
        return api.message?.() ?? json(202, { message_id: 'm1', response_message_id: 'a1', conversation_id: 'c1', sender: 'user', content: 'x', created_at: '', status: 'sent' })
      }
      if (path === '/preferences') return json(200, DEFAULT_PREFERENCES)
      if (path === '/tools') return json(200, { tools: [], max_selected: 5 })
      if (path.startsWith('/stream/')) return json(503, { detail: 'down' })
      if (path.startsWith('/billing') || path.startsWith('/models')) return json(404, { detail: 'off' })
      return json(200, { items: [], next_cursor: null, has_more: false })
    }),
  )
  return { posts, calls }
}

const newClient = () => new QueryClient({ defaultOptions: { queries: { retry: false } } })

function renderComposer(onSend = vi.fn(async (..._args: unknown[]) => true), props: Partial<React.ComponentProps<typeof Composer>> = {}) {
  const view = render(
    <QueryClientProvider client={newClient()}>
      <Composer conversationId="c1" draftKey="c1" busy={false} onSend={onSend} {...props} />
    </QueryClientProvider>,
  )
  return { onSend, ...view }
}

const box = () => screen.getByRole('textbox', { name: 'Message GranthanAI' }) as HTMLTextAreaElement
const chips = () => screen.queryAllByTestId('pasted-chip')
const sendButton = () => screen.getByRole('button', { name: 'Send message' })
const setDraft = (text: string) => act(() => useDraftStore.getState().set('c1', text))

async function paste(text: string, user = userEvent.setup()) {
  await user.click(box())
  await user.paste(text)
  return user
}

const ready = () => waitFor(() => expect(within(chips()[0]!).getByText('Ready')).toBeInTheDocument())

beforeEach(() => {
  uploaded.length = 0
  storageFails = 0
  useAuthStore.setState({ status: 'authenticated', accessToken: 'tok', user: null, expired: false })
  useToolSelectionStore.setState({ byKey: {} })
  useModeSelectionStore.setState({ modeByKey: {} })
  useDraftStore.setState({ drafts: {} })
  useQuoteStore.setState({ byKey: {} })
  useChatStore.setState({ runs: {}, citations: {} })
  useBillingNoticeStore.setState({ denied: {}, quiet: {} })
  usePastedStore.setState({ kept: {}, sent: {} })
  useUiStore.setState({ pasteAsFile: true })
})
afterEach(() => {
  cancelRun('c1')
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

describe('pasting a long text in the composer', () => {
  it('leaves a 4,999 character paste in the box', async () => {
    mockApi()
    renderComposer()
    await paste(long(4999))
    expect(box().value).toHaveLength(4999)
    expect(chips()).toHaveLength(0)
    expect(uploaded).toHaveLength(0)
  })

  it('attaches 5,000 characters as a text file, keeping the box, the focus and announcing it once', async () => {
    mockApi()
    renderComposer()
    await paste(long(5000))
    expect(box().value).toBe('')
    expect(box()).toHaveFocus()
    expect(screen.getByText('Long text attached as a file')).toBeInTheDocument()
    expect(screen.getAllByText('Long text attached as a file')).toHaveLength(1)
    const chip = chips()[0]!
    expect(within(chip).getByText('· 5,000 characters')).toBeInTheDocument()
    expect(within(chip).getByText(/^Pasted text \d{1,2} \w{3} \d\d-\d\d\.txt$/)).toBeInTheDocument()
    await ready()
    expect(uploaded).toHaveLength(1)
    expect(uploaded[0]!.type).toMatch(/^text\/plain/)
    expect(uploaded[0]!.size).toBe(5000)
  })

  it.each([
    [3000, 5500],
    [7000, 1500],
  ])('with %i characters typed, a %i character paste becomes a file', async (typed, pasted) => {
    mockApi()
    renderComposer()
    setDraft(long(typed, 't'))
    await paste(long(pasted, 'p'))
    expect(box().value).toBe(long(typed, 't'))
    expect(chips()).toHaveLength(1)
  })

  it('pasting over a selection keeps the selection and the typed text as they were', async () => {
    mockApi()
    renderComposer()
    setDraft('keep this text')
    const user = userEvent.setup()
    await user.click(box())
    box().setSelectionRange(5, 9)
    await user.paste(long(6000))
    expect(box().value).toBe('keep this text')
    expect([box().selectionStart, box().selectionEnd]).toEqual([5, 9])
    expect(chips()).toHaveLength(1)
  })

  it('numbers two pastes made in the same minute', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(2026, 11, 29, 11, 25, 10))
    mockApi()
    renderComposer()
    const user = await paste(long(5000, 'a'))
    await user.paste(long(5000, 'b'))
    expect(screen.getByText('Pasted text 29 Dec 11-25.txt')).toBeInTheDocument()
    expect(screen.getByText('Pasted text 29 Dec 11-25 (2).txt')).toBeInTheDocument()
  })

  it('never converts typed or programmatically set text, or a clipboard holding files', async () => {
    mockApi()
    renderComposer()
    setDraft(long(7999))
    expect(chips()).toHaveLength(0)
    setDraft('')
    const file = new File(['x'], 'shot.png', { type: 'image/png' })
    const notPrevented = fireEvent.paste(box(), { clipboardData: { files: [file], types: ['Files', 'text/plain'], getData: () => long(9000) } })
    expect(notPrevented).toBe(true)
    expect(chips()).toHaveLength(0)
  })

  it('pastes as before when the setting is off', async () => {
    useUiStore.setState({ pasteAsFile: false })
    mockApi()
    renderComposer()
    await paste(long(6000))
    expect(box().value).toHaveLength(6000)
    expect(chips()).toHaveLength(0)
  })

  it('keeps emoji, Hindi and line breaks exactly', async () => {
    mockApi()
    renderComposer()
    const text = 'नमस्ते दुनिया 👩‍👩‍👧 é\r\n\tsecond\n'.repeat(300)
    fireEvent.paste(box(), { clipboardData: { files: [], types: ['text/plain'], getData: () => text } })
    await ready()
    const bytes = new Uint8Array(await uploaded[0]!.arrayBuffer())
    expect(new TextDecoder().decode(bytes)).toBe(text)
    expect(Array.from(bytes)).toEqual(Array.from(new TextEncoder().encode(text)))
  })

  it('shows HTML as text in the view dialog and copies the exact text', async () => {
    mockApi()
    renderComposer()
    const text = '<img src=x onerror="window.pwned=1"><script>alert(1)</script>\n' + long(5000)
    const user = await paste(text)
    await user.click(screen.getByRole('button', { name: /^View Pasted text/ }))
    const dialog = screen.getByRole('dialog')
    expect(dialog.querySelector('pre')!.textContent).toBe(text)
    expect(dialog.querySelector('img, script')).toBeNull()
    const write = vi.fn(async (_t: string) => {})
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: write } })
    await user.click(within(dialog).getByRole('button', { name: 'Copy' }))
    expect(write).toHaveBeenCalledWith(text)
  })

  it('focuses into the dialog and returns focus to View on Escape, even while the upload is being polled', async () => {
    mockApi({ status: 'PROCESSING' })
    renderComposer()
    const user = await paste(long(5000))
    const view = screen.getByRole('button', { name: /^View / })
    await user.click(view)
    const pre = screen.getByRole('dialog').querySelector('pre')!
    expect(pre).toHaveFocus()
    await act(() => new Promise((r) => setTimeout(r, 1100))) // two polls re-render the chip
    expect(pre).toHaveFocus()
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(view).toHaveFocus()
    expect(screen.getByText('Preparing your text…')).toBeInTheDocument()
  }, 15000)

  it('checks a text file 0.5 s and 1 s after uploading, then every 2 s', async () => {
    vi.useFakeTimers()
    const { calls } = mockApi({ status: 'PROCESSING' })
    renderComposer()
    fireEvent.paste(box(), { clipboardData: { files: [], types: ['text/plain'], getData: () => long(5000) } })
    const checks = () => calls.filter((c) => c.endsWith('/status')).length
    const after = async (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms) })
    await after(490)
    expect(checks()).toBe(0)
    await after(20)
    expect(checks()).toBe(1)
    await after(500)
    expect(checks()).toBe(2)
    await after(1900)
    expect(checks()).toBe(2)
    await after(200)
    expect(checks()).toBe(3)
  })

  it('puts the text back at the cursor without converting it again', async () => {
    mockApi()
    renderComposer()
    setDraft('before after')
    const user = userEvent.setup()
    await user.click(box())
    box().setSelectionRange(7, 7)
    const text = 'x\r\n'.repeat(2600) // 5,200 as typed
    await user.paste(text)
    await ready()
    await user.click(screen.getByRole('button', { name: 'Put back in message' }))
    const inserted = asTyped(text)
    expect(box().value).toBe(`before ${inserted}after`)
    expect(chips()).toHaveLength(0)
    expect(box()).toHaveFocus()
    expect(box().selectionStart).toBe(7 + inserted.length)
    expect(uploaded).toHaveLength(1)
  })

  it('does not offer putting back what would not fit', async () => {
    mockApi()
    renderComposer()
    await paste(long(MAX_MESSAGE_CHARS + 1))
    expect(screen.queryByRole('button', { name: 'Put back in message' })).not.toBeInTheDocument()
    // and it follows what is typed
    await userEvent.click(screen.getByRole('button', { name: /^Remove Pasted/ }))
    await paste(long(5000))
    expect(screen.getByRole('button', { name: 'Put back in message' })).toBeInTheDocument()
    setDraft(long(3001))
    expect(screen.queryByRole('button', { name: 'Put back in message' })).not.toBeInTheDocument()
  })

  it('keeps the text when the upload fails, and retries it', async () => {
    storageFails = 1
    mockApi()
    const { onSend } = renderComposer()
    const user = await paste(long(5000))
    expect(await screen.findByText(/Upload failed/)).toBeInTheDocument()
    expect(sendButton()).toBeDisabled() // empty box and nothing ready
    expect(screen.getByRole('button', { name: 'Put back in message' })).toBeInTheDocument()
    // sending something else does not throw the failed text away
    await user.type(box(), 'hello{Enter}')
    expect(onSend).toHaveBeenCalledTimes(1)
    expect(chips()).toHaveLength(1)
    await user.click(screen.getByRole('button', { name: /^Retry Pasted/ }))
    await ready()
    expect(await uploaded[1]!.text()).toBe(long(5000))
  })

  it('removing deletes nothing on the server', async () => {
    const { calls } = mockApi()
    renderComposer()
    await paste(long(5000))
    await ready()
    await userEvent.click(screen.getByRole('button', { name: /^Remove Pasted/ }))
    expect(chips()).toHaveLength(0)
    expect(calls.filter((c) => c.startsWith('DELETE'))).toEqual([])
  })

  it('sends a ready pasted text with an empty box', async () => {
    mockApi()
    const { onSend } = renderComposer()
    await paste(long(5000))
    await ready()
    await userEvent.click(sendButton())
    expect(onSend).toHaveBeenCalledWith(PASTED_TEXT_PROMPT, ['d1'], undefined, undefined)
    expect(PASTED_TEXT_PROMPT).toBe('Read the attached text and respond to it. If it asks something, answer that.')
    await waitFor(() => expect(chips()).toHaveLength(0))
  })

  it('other files still need text', async () => {
    mockApi()
    renderComposer()
    fireEvent.drop(box(), { dataTransfer: { files: [new File(['abc'], 'a.txt', { type: 'text/plain' })], types: ['Files'] } })
    expect(await screen.findByText(/Ready ·/)).toBeInTheDocument()
    expect(sendButton()).toBeDisabled()
  })

  it('shows the plan message for a file over the size limit and keeps the text', async () => {
    mockApi({ initiate: () => json(403, denial('file_size_mb', 'This file is larger than your plan includes.')) })
    renderComposer()
    await paste(long(5000))
    expect(await screen.findByTestId('billing-notice')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /^View / })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Put back in message' })).toBeInTheDocument()
  })

  it('brings the chip and the typed text back when the document limit refuses the send', async () => {
    const { posts } = mockApi({ message: () => json(403, denial('documents_per_tree', 'This tree has all the documents it includes.')) })
    const qc = newClient()
    const onSend = vi.fn(async (text: string, ids: string[]) => sendMessage(qc, 'c1', text, ids))
    renderComposer(onSend as never)
    const user = await paste(long(5000))
    await ready()
    await user.click(sendButton())
    expect(await screen.findByTestId('billing-notice')).toBeInTheDocument()
    await waitFor(() => expect(chips()).toHaveLength(1))
    expect(posts[0]!.content).toBe(PASTED_TEXT_PROMPT)
    expect(box().value).toBe('') // not the stand-in prompt
    await user.click(screen.getByRole('button', { name: 'Put back in message' }))
    expect(box().value).toBe(long(5000))
  })

  it('shows the sent stand-in as a normal user message, in a floating window too', async () => {
    const { posts } = mockApi()
    render(
      <QueryClientProvider client={newClient()}>
        <MemoryRouter>
          <ConversationView id="c1" embedded />
        </MemoryRouter>
      </QueryClientProvider>,
    )
    await paste(long(5000))
    expect(box().id).toBe('composer-input-c1')
    await ready()
    await userEvent.click(sendButton())
    expect(await screen.findByText(PASTED_TEXT_PROMPT)).toBeInTheDocument()
    await waitFor(() => expect(posts[0]).toMatchObject({ content: PASTED_TEXT_PROMPT, file_ids: ['d1'] }))
    expect(usePastedStore.getState().sent).toEqual({})
  })

  it('keeps a pasted text when the composer closes and opens again', async () => {
    mockApi({ status: 'PROCESSING' })
    const first = renderComposer()
    await paste(long(5000))
    await waitFor(() => expect(uploaded).toHaveLength(1))
    first.unmount()
    mockApi()
    renderComposer()
    await ready()
    expect(chips()).toHaveLength(1)
  })

  it('does not hand a kept text to another account', async () => {
    mockApi()
    useAuthStore.setState({ user: { id: 'u1' } as never })
    const first = renderComposer()
    await paste(long(5000))
    first.unmount()
    useAuthStore.setState({ user: { id: 'u2' } as never })
    renderComposer()
    expect(chips()).toHaveLength(0)
  })
})

describe('Settings > AI preferences', () => {
  it('has the switch, on by default, kept in the browser', async () => {
    mockApi()
    render(
      <QueryClientProvider client={newClient()}>
        <AiPreferencesSettings />
      </QueryClientProvider>,
    )
    const toggle = await screen.findByRole('switch', { name: /Turn long pasted text into a file/ })
    expect(toggle).toBeChecked()
    await userEvent.click(toggle)
    expect(useUiStore.getState().pasteAsFile).toBe(false)
    expect(JSON.parse(localStorage.getItem('granthan-ui')!).state.pasteAsFile).toBe(false)
  })
})
