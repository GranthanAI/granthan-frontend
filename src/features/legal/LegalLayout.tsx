import { lazy, Suspense, useEffect, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Logo } from '@/components/ui/primitives'

const Markdown = lazy(() => import('@/components/chat/Markdown'))

export const LEGAL_PAGES = [
  { slug: 'terms', path: '/terms', title: 'Terms of Service' },
  { slug: 'privacy', path: '/privacy', title: 'Privacy Policy' },
  { slug: 'refund-policy', path: '/refund-policy', title: 'Refund and Cancellation Policy' },
  { slug: 'shipping-policy', path: '/shipping-policy', title: 'Shipping and Delivery Policy' },
  { slug: 'contact', path: '/contact', title: 'Contact us' },
  { slug: 'about', path: '/about', title: 'About GranthanAI' },
] as const

export type LegalSlug = (typeof LEGAL_PAGES)[number]['slug']

export const SHORT_TITLES: Record<LegalSlug, string> = {
  terms: 'Terms',
  privacy: 'Privacy',
  'refund-policy': 'Refunds',
  'shipping-policy': 'Shipping',
  contact: 'Contact',
  about: 'About',
}

/** Links to all six business pages. Used in the footer of every public page and in Settings. */
export function LegalLinks({ className = '' }: { className?: string }) {
  return (
    <nav aria-label="Legal" className={`flex flex-wrap justify-center gap-x-4 gap-y-1 text-xs text-ink-3 print:hidden ${className}`}>
      {LEGAL_PAGES.map((p) => (
        <Link key={p.slug} to={p.path} className="hover:text-ink hover:underline">
          {SHORT_TITLES[p.slug]}
        </Link>
      ))}
    </nav>
  )
}

/** Shared frame: logo, title, "Last updated", a readable column, and a print-friendly layout (no chrome on paper). */
export function LegalLayout({ title, updated, children }: { title: string; updated?: string; children: ReactNode }) {
  return (
    <div className="min-h-dvh bg-canvas text-ink print:bg-white print:text-black">
      <header className="border-b border-line/60 print:hidden">
        <div className="mx-auto flex max-w-3xl items-center justify-between px-4 py-4">
          <Link to="/" aria-label="GranthanAI home"><Logo /></Link>
          <button onClick={() => window.print()} className="text-sm text-ink-2 hover:text-ink">Print</button>
        </div>
      </header>
      <main className="mx-auto max-w-3xl px-4 py-10">
        <h1 className="text-3xl font-semibold tracking-tight">{title}</h1>
        {updated && <p className="mt-1 text-sm text-ink-3">{updated}</p>}
        <div className="mt-8 break-words">{children}</div>
      </main>
      <footer className="mx-auto max-w-3xl px-4 pb-10">
        <LegalLinks />
      </footer>
    </div>
  )
}

const files = import.meta.glob('../../content/legal/*.md', { query: '?raw', import: 'default' }) as Record<string, () => Promise<string>>

/** Splits the "Last updated: ..." first line off so the layout can show it under the title. */
export function splitUpdated(text: string): { updated?: string; body: string } {
  const m = /^(Last updated:[^\n]*)\n+/.exec(text)
  return m ? { updated: m[1], body: text.slice(m[0].length) } : { body: text }
}

export function LegalPage({ slug }: { slug: LegalSlug }) {
  const page = LEGAL_PAGES.find((p) => p.slug === slug)!
  const [text, setText] = useState<string | null>(null)
  useEffect(() => {
    let live = true
    void files[`../../content/legal/${slug}.md`]?.().then((t) => live && setText(t))
    document.title = `${page.title} - GranthanAI`
    return () => {
      live = false
    }
  }, [slug, page.title])
  const { updated, body } = splitUpdated(text ?? '')
  return (
    <LegalLayout title={page.title} updated={updated}>
      {text === null ? (
        <p role="status" className="text-sm text-ink-2">Loading…</p>
      ) : (
        <div className="font-response">
          <Suspense fallback={<p className="whitespace-pre-wrap">{body}</p>}>
            <Markdown content={body} />
          </Suspense>
        </div>
      )}
    </LegalLayout>
  )
}
