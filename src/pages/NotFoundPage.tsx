import { Link } from 'react-router-dom'
import { buttonClass } from '@/components/ui/primitives'

/** The 404 page. A normal user who types /admin gets this, exactly as for any unknown address. */
export function NotFoundPage() {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-3 px-6 text-center" data-testid="not-found">
      <h1 className="text-2xl font-semibold">Page not found</h1>
      <p className="max-w-sm text-sm text-ink-2">The page you were looking for does not exist.</p>
      <Link to="/" className={buttonClass()}>Go to GranthanAI</Link>
    </div>
  )
}
