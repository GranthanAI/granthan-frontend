import { Link } from 'react-router-dom'
import { Logo, buttonClass } from '@/components/ui/primitives'
import { LEGAL_PAGES, SHORT_TITLES } from '@/features/legal/pages'
import { useAuthStore } from '@/stores/auth.store'
import { cn } from '@/lib/utils'

/** Page width and side padding shared by the public pages. */
export const WRAP = 'mx-auto w-full max-w-[1240px] px-[max(20px,4vw)]'

const navLink = 'flex min-h-11 items-center px-3 text-[0.9375rem] text-ink-2 hover:text-ink'

/** Home link for public pages. `home` asks for the home page even right after a session ended (see RequireAuth). */
export function HomeLink({ className }: { className?: string }) {
  return (
    <Link to="/" state={{ home: true }} aria-label="GranthanAI home" className={cn('inline-flex min-h-11 items-center rounded-lg', className)}>
      <Logo />
    </Link>
  )
}

/**
 * Header of the public pages. `from` is where sign in / sign up should return to.
 * `restoring` hides the account links until the session is known.
 */
export function SiteHeader({ from, restoring }: { from?: string; restoring?: boolean }) {
  const status = useAuthStore((s) => s.status)
  const signedIn = status === 'authenticated'
  const state = from ? { from } : undefined
  return (
    <header className="sticky top-0 z-20 bg-canvas/90 backdrop-blur-md print:hidden">
      <div className={cn(WRAP, 'flex h-16 items-center gap-2 sm:gap-7')}>
        <HomeLink className="max-sm:mr-auto" />
        <nav aria-label="Main" className="mr-auto flex gap-1.5 max-sm:hidden">
          <Link to={{ pathname: '/', hash: '#how' }} state={{ home: true }} className={navLink}>How it works</Link>
          <Link to={{ pathname: '/', hash: '#modes' }} state={{ home: true }} className={navLink}>Custom modes</Link>
          <Link to={{ pathname: '/', hash: '#teams' }} state={{ home: true }} className={cn(navLink, 'max-md:hidden')}>Colleges and teams</Link>
          <Link to="/pricing" className={navLink}>Pricing</Link>
        </nav>
        {signedIn ? (
          <>
            <Link to="/settings/billing" className={cn(navLink, 'max-[430px]:hidden')}>Billing</Link>
            <Link to="/" className={buttonClass('primary', 'md')}>Back to chat</Link>
          </>
        ) : restoring ? null : (
          <>
            <Link to="/login" state={state} className={navLink}>Sign in</Link>
            <Link to="/signup" state={state} className={buttonClass('primary', 'md')}>Start free</Link>
          </>
        )}
      </div>
    </header>
  )
}

const footLink = 'flex min-h-9 items-center text-ink-2 hover:text-ink pointer-coarse:min-h-11'

/** `signIn={false}` where the header's Sign in must stay the only one on the page. */
export function SiteFooter({ signIn = true }: { signIn?: boolean }) {
  const legal = LEGAL_PAGES.slice(0, 4)
  const company = LEGAL_PAGES.slice(4)
  return (
    <footer className="py-12 text-[0.9375rem] print:hidden">
      <div className={cn(WRAP, 'grid grid-cols-2 gap-8 md:grid-cols-[6fr_2fr_2fr_2fr]')}>
        <div className="max-md:col-span-2">
          <HomeLink />
          <p className="mt-2 text-ink-2">AI chat that branches.</p>
        </div>
        <div>
          <p className="mb-1.5 font-semibold">Product</p>
          <Link to="/" state={{ home: true }} className={footLink}>Home</Link>
          <Link to="/pricing" className={footLink}>Pricing</Link>
          {signIn && <Link to="/login" className={footLink}>Sign in</Link>}
        </div>
        <nav aria-label="Legal" className="contents">
          <div className="md:order-last">
            <p className="mb-1.5 font-semibold">Legal</p>
            {legal.map((p) => <Link key={p.slug} to={p.path} className={footLink}>{SHORT_TITLES[p.slug]}</Link>)}
          </div>
          <div>
            <p className="mb-1.5 font-semibold">Company</p>
            {company.map((p) => <Link key={p.slug} to={p.path} className={footLink}>{SHORT_TITLES[p.slug]}</Link>)}
          </div>
        </nav>
      </div>
    </footer>
  )
}
