import { CursorField } from '@/components/site/CursorField'
import { Link } from 'react-router-dom'
import { HomeLink } from '@/components/site/SiteChrome'
import { StillFan } from '@/components/site/ThreadFan'
import { buttonClass } from '@/components/ui/primitives'

/** The 404 page. A normal user who types /admin gets this, exactly as for any unknown address. */
export function NotFoundPage() {
  return (
    <div className="relative isolate grid min-h-dvh bg-canvas text-ink min-[861px]:grid-cols-2" data-testid="not-found">
      <CursorField />
      <div className="flex flex-col items-center justify-center px-5 py-10">
        <div className="w-full max-w-[400px]">
          <HomeLink />
          <h1 className="mt-8 text-[clamp(2rem,3.4vw,2.75rem)] font-medium leading-[1.05] tracking-[-0.032em]">Page not found</h1>
          <p className="mb-7 mt-2.5 text-ink-2">The page you were looking for does not exist.</p>
          <Link to="/" className={buttonClass('primary', 'lg')}>Go to GranthanAI</Link>
        </div>
      </div>
      <div className="relative bg-surface max-[860px]:hidden"><StillFan /></div>
    </div>
  )
}
