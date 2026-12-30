import { CursorField } from '@/components/site/CursorField'
import { lazy, Suspense, useEffect, useState, type ReactNode } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { SiteFooter, SiteHeader, WRAP } from '@/components/site/SiteChrome'
import { usePageMeta } from '@/lib/page-meta'
import { cn } from '@/lib/utils'
import { LEGAL_PAGES, SHORT_TITLES, type LegalSlug } from './pages'

export { LEGAL_PAGES, type LegalSlug }

const Markdown = lazy(() => import('@/components/chat/Markdown'))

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

/** Shared frame: header, the six pages beside a readable column, footer, and a print-friendly layout (no chrome on paper). */
export function LegalLayout({ title, updated, children }: { title: string; updated?: string; children: ReactNode }) {
  const { pathname } = useLocation()
  return (
    <div className="relative isolate min-h-dvh bg-canvas text-[1.0625rem] text-ink print:bg-white print:text-black">
      <CursorField />
      <SiteHeader />
      <div className={cn(WRAP, 'grid gap-6 pb-24 pt-[clamp(40px,6vw,88px)] min-[861px]:grid-cols-[3fr_8fr] min-[861px]:gap-12 print:block print:py-0')}>
        <nav aria-label="Legal pages" className="flex gap-5 overflow-x-auto p-1 min-[861px]:sticky min-[861px]:top-24 min-[861px]:flex-col min-[861px]:gap-0 min-[861px]:self-start print:hidden">
          {LEGAL_PAGES.map((p) => (
            <Link
              key={p.slug}
              to={p.path}
              aria-current={pathname === p.path ? 'page' : undefined}
              className={cn('flex min-h-11 shrink-0 items-center text-[0.9375rem] hover:text-ink', pathname === p.path ? 'font-semibold text-ink' : 'text-ink-2')}
            >
              {SHORT_TITLES[p.slug]}
            </Link>
          ))}
        </nav>
        <main className="min-w-0 max-w-[66ch]">
          <h1 className="text-[clamp(2.25rem,4.6vw,3.75rem)] font-medium leading-[1.05] tracking-[-0.032em] text-balance">{title}</h1>
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
            {updated && <p className="text-[0.9375rem] text-ink-3">{updated}</p>}
            <button onClick={() => window.print()} className="min-h-11 rounded-lg text-[0.9375rem] text-ink-2 underline underline-offset-[3px] hover:text-ink print:hidden">Print</button>
          </div>
          <div className="mt-6 break-words">{children}</div>
        </main>
      </div>
      <SiteFooter />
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
    return () => {
      live = false
    }
  }, [slug])
  usePageMeta(`${page.title} - GranthanAI`, `${page.title} for GranthanAI, an AI chat that branches.`)
  const { updated, body } = splitUpdated(text ?? '')
  return (
    <LegalLayout title={page.title} updated={updated}>
      {text === null ? (
        <p role="status" className="text-sm text-ink-2">Loading…</p>
      ) : (
        <div className="font-response legal-text">
          <Suspense fallback={<p className="whitespace-pre-wrap">{body}</p>}>
            <Markdown content={body} />
          </Suspense>
        </div>
      )}
    </LegalLayout>
  )
}
