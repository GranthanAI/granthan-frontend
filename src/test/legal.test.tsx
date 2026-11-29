import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'
import { mkdirSync, mkdtempSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { RouterProvider, createMemoryRouter } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { routes } from '@/app/router'
import { LEGAL_PAGES, splitUpdated } from '@/features/legal/LegalLayout'
import { useAuthStore } from '@/stores/auth.store'
import { findPlaceholders, legalPlaceholderCheck, readLegalDir } from '../../vite-plugins/legalPlaceholders'

function open(path: string) {
  const router = createMemoryRouter(routes, { initialEntries: [path] })
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><RouterProvider router={router} /></QueryClientProvider>)
}

beforeEach(() => {
  useAuthStore.getState().setAnonymous()
  vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 404 })))
})
afterEach(() => { cleanup(); vi.unstubAllGlobals() })

describe('legal routes', () => {
  it.each(LEGAL_PAGES.map((p) => [p.path, p.title] as const))('%s renders without signing in', async (path, title) => {
    open(path)
    expect(await screen.findByRole('heading', { level: 1, name: title })).toBeInTheDocument()
    expect(await screen.findByText(/Last updated/)).toBeInTheDocument()
    expect(screen.getByRole('navigation', { name: 'Legal' })).toBeInTheDocument()
    // nothing here needs the session: no API call was made
    expect(fetch).not.toHaveBeenCalled()
  })

  it('the footer on a legal page links to all six pages', async () => {
    open('/terms')
    const nav = await screen.findByRole('navigation', { name: 'Legal' })
    expect([...nav.querySelectorAll('a')].map((a) => a.getAttribute('href'))).toEqual(LEGAL_PAGES.map((p) => p.path))
  })

  it.each(['/login', '/signup'])('%s has the legal links in its footer', async (path) => {
    open(path)
    const nav = await screen.findByRole('navigation', { name: 'Legal' })
    expect(nav.querySelectorAll('a')).toHaveLength(6)
  })

  it('splits the Last updated line off the body', () => {
    expect(splitUpdated('Last updated: X\n\nHello')).toEqual({ updated: 'Last updated: X', body: 'Hello' })
  })
})

describe('production placeholder check', () => {
  it('finds [[...]] including DECIDE notes', () => {
    const hits = findPlaceholders({ 'a.md': 'ok [[GSTIN]] and [[DECIDE: x]]', 'b.md': 'clean' })
    expect(hits.map((h) => h.placeholder)).toEqual(['[[GSTIN]]', '[[DECIDE: x]]'])
  })

  const build = (dir: string, mode: string) => {
    const plugin = legalPlaceholderCheck('legal') as unknown as {
      configResolved: (c: { mode: string; root: string }) => void
      buildStart: (this: { error: (m: string) => never }) => void
    }
    plugin.configResolved({ mode, root: dir })
    plugin.buildStart.call({ error: (m: string) => { throw new Error(m) } })
  }

  it('fails the production build on a placeholder and passes without one', () => {
    const root = mkdtempSync(join(tmpdir(), 'legal-'))
    try {
      const dir = join(root, 'legal')
      mkdirSync(dir, { recursive: true })
      writeFileSync(join(dir, 'terms.md'), 'Contact [[SUPPORT_EMAIL]]')
      expect(() => build(root, 'production')).toThrow(/\[\[SUPPORT_EMAIL\]\]/)
      expect(() => build(root, 'development')).not.toThrow()
      writeFileSync(join(dir, 'terms.md'), 'Contact help@example.com')
      expect(() => build(root, 'production')).not.toThrow()
    } finally {
      rmSync(root, { recursive: true, force: true })
    }
  })

  it('every placeholder in the real content is a documented one', () => {
    const known = /^\[\[(LEGAL_ENTITY_NAME|REGISTERED_ADDRESS|GSTIN|SUPPORT_EMAIL|SUPPORT_PHONE|GRIEVANCE_OFFICER_NAME|GRIEVANCE_OFFICER_EMAIL|EFFECTIVE_DATE|REFUND_WINDOW_DAYS|JURISDICTION_CITY|MINIMUM_AGE|DECIDE: [^\]]+)\]\]$/
    for (const h of findPlaceholders(readLegalDir(join(process.cwd(), 'src/content/legal')))) expect(h.placeholder).toMatch(known)
  })
})
