import { CursorField } from '@/components/site/CursorField'
import { useEffect, useState } from 'react'
import { useRestoreSession } from '@/app/router'
import type { ReactNode } from 'react'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { useForm, useWatch, type FieldValues, type Path, type UseFormSetError } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { useQueryClient } from '@tanstack/react-query'
import { FullScreenLoader } from '@/components/ui/FullScreenLoader'
import { Alert, Button, TextField } from '@/components/ui/primitives'
import { toApiError } from '@/lib/errors'
import {
  forgotSchema,
  loginSchema,
  otpSchema,
  resetSchema,
  signupSchema,
  type LoginValues,
  type SignupValues,
} from '@/lib/validation'
import { authService } from '@/services/auth.service'
import { afterAuthPath } from '@/features/org/pendingInvite'
import { useAuthStore } from '@/stores/auth.store'
import { GoogleSignIn } from '@/features/auth/GoogleSignIn'
import { LegalLinks } from '@/features/legal/LegalLayout'
import { HomeLink } from '@/components/site/SiteChrome'
import { StillFan } from '@/components/site/ThreadFan'
import { LiveThread } from '@/components/site/LiveThread'
import { usePageMeta } from '@/lib/page-meta'
import { cn } from '@/lib/utils'

export { FullScreenLoader }

function AuthLayout({ title, subtitle, children, footer }: { title: string; subtitle?: string; children: ReactNode; footer?: ReactNode }) {
  usePageMeta(`${title} - GranthanAI`)
  return (
    <div className="relative isolate grid min-h-dvh bg-canvas text-ink min-[861px]:grid-cols-2">
      <CursorField />
      <main className="flex flex-col items-center justify-center px-5 py-10">
        <div className="w-full max-w-[400px]">
          <HomeLink />
          <h1 className="mt-8 text-[clamp(2rem,3.4vw,2.75rem)] font-medium leading-[1.05] tracking-[-0.032em] text-balance">{title}</h1>
          {subtitle && <p className="mt-2.5 text-ink-2 [overflow-wrap:anywhere]">{subtitle}</p>}
          {footer && <p className="mt-2 text-ink-2">{footer}</p>}
          <div className="mt-7">{children}</div>
          <LegalLinks className="mt-10 !justify-start" />
        </div>
      </main>
      <div className="relative flex flex-col items-center justify-center overflow-hidden bg-surface px-[clamp(24px,4vw,64px)] py-12 max-[860px]:hidden">
        <StillFan lit="01101" className="opacity-50" />
        <div className="relative w-full max-w-[480px]">
          <p className="text-[clamp(1.5rem,2.4vw,2.125rem)] font-medium leading-tight tracking-[-0.03em] text-balance">Follow every side question. Keep your place.</p>
          <p className="mt-2.5 text-ink-2">Branch a conversation, explore, and come back to where you were. Answer in your own modes.</p>
          <LiveThread className="mt-8" />
        </div>
      </div>
    </div>
  )
}

const authLink = 'font-medium text-accent underline underline-offset-[3px]'

/** Maps backend field errors onto form fields; returns the general message otherwise. */
function applyServerError<T extends FieldValues>(e: unknown, setError: UseFormSetError<T>, fieldMap: Record<string, Path<T>> = {}): string {
  const err = toApiError(e)
  let mapped = false
  for (const [k, msg] of Object.entries(err.fields)) {
    const name = fieldMap[k] ?? (k as Path<T>)
    setError(name, { message: msg })
    mapped = true
  }
  return mapped ? '' : err.message
}

export function LoginPage() {
  const navigate = useNavigate()
  const location = useLocation()
  const qc = useQueryClient()
  const expired = useAuthStore((s) => s.expired)
  const endedNotice = useAuthStore((s) => s.notice)
  const [formError, setFormError] = useState('')
  const [needsVerify, setNeedsVerify] = useState(false)
  const from = (location.state as { from?: string } | null)?.from
  const flash = (location.state as { notice?: string } | null)?.notice ?? endedNotice
  const form = useForm<LoginValues>({ resolver: zodResolver(loginSchema), defaultValues: { email: '', password: '' } })

  const onSubmit = form.handleSubmit(async (v) => {
    setFormError('')
    setNeedsVerify(false)
    try {
      qc.clear()
      await authService.login(v)
      navigate(afterAuthPath(from && from.startsWith('/') ? from : '/'), { replace: true })
    } catch (e) {
      const err = toApiError(e)
      setNeedsVerify(/not verified/i.test(err.message))
      setFormError(
        err.kind === 'rate_limit'
          ? 'Too many sign-in attempts. Please wait a minute and try again.'
          : err.kind === 'auth'
            ? 'Incorrect email or password.'
            : err.message,
      )
    }
  })

  return (
    <AuthLayout
      title="Welcome back"
      subtitle="Sign in to continue to GranthanAI."
      footer={<>New here? <Link to="/signup" className={authLink}>Create an account</Link></>}
    >
      <GoogleSignIn onSignedIn={() => { qc.clear(); navigate(afterAuthPath(from && from.startsWith('/') ? from : '/'), { replace: true }) }} />
      <form onSubmit={onSubmit} noValidate className="space-y-4">
        {expired && !formError && <Alert tone="warn">Your session expired. Please sign in again.</Alert>}
        {flash && <Alert tone="success">{flash}</Alert>}
        {formError && (
          <Alert tone="error">
            {formError}
            {needsVerify && (
              <>
                {' '}
                <Link className="font-medium underline" to={`/verify-email?email=${encodeURIComponent(form.getValues('email'))}`}>
                  Verify your email
                </Link>
              </>
            )}
          </Alert>
        )}
        <TextField label="Email" type="email" autoComplete="email" inputMode="email" error={form.formState.errors.email?.message} {...form.register('email')} />
        <TextField label="Password" type="password" autoComplete="current-password" error={form.formState.errors.password?.message} {...form.register('password')} />
        <div className="flex justify-end">
          <Link to="/forgot-password" className={cn(authLink, 'text-sm')}>Forgot password?</Link>
        </div>
        <Button type="submit" variant="primary" size="lg" className="w-full" loading={form.formState.isSubmitting}>
          Sign in
        </Button>
      </form>
    </AuthLayout>
  )
}

/** Where to go after signing up: only an in-app path (e.g. /pricing, for "Upgrade" while signed out). */
const safeFrom = (state: unknown): string | undefined => {
  const from = (state as { from?: string } | null)?.from
  return from && from.startsWith('/') && !from.startsWith('//') ? from : undefined
}

export function SignupPage() {
  const navigate = useNavigate()
  const qc = useQueryClient()
  const from = safeFrom(useLocation().state)
  const [formError, setFormError] = useState('')
  const form = useForm<SignupValues>({
    resolver: zodResolver(signupSchema),
    defaultValues: { full_name: '', email: '', password: '', confirm: '' },
  })
  const pw = useWatch({ control: form.control, name: 'password' }) ?? ''

  const onSubmit = form.handleSubmit(async (v) => {
    setFormError('')
    try {
      const user = await authService.register({ email: v.email, password: v.password, full_name: v.full_name })
      if (user.status === 'ACTIVE') {
        // Email verification is switched off on the server: the account is usable straight away.
        try {
          await authService.login({ email: v.email, password: v.password })
          navigate(afterAuthPath(from ?? '/'), { replace: true })
        } catch {
          navigate('/login', { replace: true, state: { notice: 'Account created. Please sign in.', from } })
        }
        return
      }
      navigate(`/verify-email?email=${encodeURIComponent(v.email)}`, { replace: true, state: { from } })
    } catch (e) {
      const err = toApiError(e)
      const general = applyServerError(e, form.setError)
      setFormError(
        err.status === 409 || /already/i.test(err.message) ? 'An account with this email already exists. Try signing in.' : general,
      )
    }
  })

  const rules = [
    ['12+ characters', pw.length >= 12],
    ['Uppercase letter', /[A-Z]/.test(pw)],
    ['Lowercase letter', /[a-z]/.test(pw)],
    ['A digit', /\d/.test(pw)],
    ['A special character', /[!@#$%^&*(),.?":{}|<>]/.test(pw)],
  ] as const

  return (
    <AuthLayout
      title="Create your account"
      subtitle="Start exploring conversations that remember where they came from."
      footer={<>Already have an account? <Link to="/login" className={authLink}>Sign in</Link></>}
    >
      <GoogleSignIn onSignedIn={() => { qc.clear(); navigate(afterAuthPath(from ?? '/'), { replace: true }) }} />
      <form onSubmit={onSubmit} noValidate className="space-y-4">
        {formError && <Alert tone="error">{formError}</Alert>}
        <TextField label="Full name" autoComplete="name" error={form.formState.errors.full_name?.message} {...form.register('full_name')} />
        <TextField label="Email" type="email" autoComplete="email" inputMode="email" error={form.formState.errors.email?.message} {...form.register('email')} />
        <TextField label="Password" type="password" autoComplete="new-password" error={form.formState.errors.password?.message} {...form.register('password')} />
        <ul className="grid grid-cols-2 gap-x-3 gap-y-1 text-xs" aria-label="Password requirements">
          {rules.map(([label, ok]) => (
            <li key={label} className={ok ? 'text-ok' : 'text-ink-3'}>
              {ok ? '✓' : '○'} {label}
            </li>
          ))}
        </ul>
        <TextField label="Confirm password" type="password" autoComplete="new-password" error={form.formState.errors.confirm?.message} {...form.register('confirm')} />
        <Button type="submit" variant="primary" size="lg" className="w-full" loading={form.formState.isSubmitting}>
          Create account
        </Button>
        <p className="text-[0.8125rem] text-ink-3">
          By creating an account you agree to the <Link to="/terms" className={authLink}>Terms</Link> and <Link to="/privacy" className={authLink}>Privacy Policy</Link>.
        </p>
      </form>
    </AuthLayout>
  )
}

export function VerifyEmailPage() {
  const [params] = useSearchParams()
  const from = safeFrom(useLocation().state)
  const email = params.get('email') ?? ''
  const navigate = useNavigate()
  const [formError, setFormError] = useState('')
  const [info, setInfo] = useState('')
  const [resending, setResending] = useState(false)
  const form = useForm<{ code: string }>({ resolver: zodResolver(otpSchema), defaultValues: { code: '' } })

  const onSubmit = form.handleSubmit(async ({ code }) => {
    setFormError('')
    try {
      await authService.verifyEmail({ email, code })
      navigate('/login', { replace: true, state: { notice: 'Email verified. You can sign in now.', from } })
    } catch (e) {
      setFormError(toApiError(e).message)
    }
  })
  const resend = async () => {
    setResending(true)
    setFormError('')
    setInfo('')
    try {
      const r = await authService.resendVerification(email)
      setInfo(r.message)
    } catch (e) {
      setFormError(toApiError(e).message)
    } finally {
      setResending(false)
    }
  }

  return (
    <AuthLayout
      title="Verify your email"
      subtitle={email ? `Enter the 6-digit code sent to ${email}.` : 'Enter the 6-digit code from your email.'}
      footer={<Link to="/login" className={authLink}>Back to sign in</Link>}
    >
      {!email ? (
        <Alert tone="warn">
          Missing email address. <Link to="/signup" className="underline">Sign up again</Link> or <Link to="/login" className="underline">sign in</Link>.
        </Alert>
      ) : (
        <form onSubmit={onSubmit} noValidate className="space-y-4">
          {formError && <Alert tone="error">{formError}</Alert>}
          {info && <Alert tone="success">{info}</Alert>}
          <TextField label="Verification code" className="[&_input]:h-[60px] [&_input]:text-center [&_input]:text-2xl [&_input]:font-semibold [&_input]:tracking-[0.5em]" inputMode="numeric" autoComplete="one-time-code" maxLength={6} placeholder="123456" error={form.formState.errors.code?.message} {...form.register('code')} />
          <Button type="submit" variant="primary" size="lg" className="w-full" loading={form.formState.isSubmitting}>
            Verify email
          </Button>
          <Button variant="ghost" className="w-full" onClick={() => void resend()} loading={resending}>
            Resend code
          </Button>
        </form>
      )}
    </AuthLayout>
  )
}

export function ForgotPasswordPage() {
  const [formError, setFormError] = useState('')
  const [sent, setSent] = useState('')
  const status = useRestoreSession()
  const ownEmail = useAuthStore((s) => s.user?.email)
  // Signed in (e.g. a Google-only user setting a first password): the link goes to the account's own address.
  const locked = status === 'authenticated' && !!ownEmail
  const form = useForm<{ email: string }>({ resolver: zodResolver(forgotSchema), defaultValues: { email: '' } })
  useEffect(() => { if (locked && ownEmail) form.setValue('email', ownEmail) }, [locked, ownEmail, form])
  const onSubmit = form.handleSubmit(async ({ email }) => {
    setFormError('')
    try {
      const r = await authService.forgotPassword(locked ? ownEmail : email)
      setSent(r.message)
    } catch (e) {
      setFormError(toApiError(e).message)
    }
  })
  return (
    <AuthLayout title="Reset your password" subtitle={locked ? "We'll email you a link to set your password." : 'We will email you a link to choose a new one.'} footer={locked ? <Link to="/settings/security" className={authLink}>Back to settings</Link> : <Link to="/login" className={authLink}>Back to sign in</Link>}>
      {sent ? (
        <Alert tone="success">{sent}</Alert>
      ) : (
        <form onSubmit={onSubmit} noValidate className="space-y-4">
          {formError && <Alert tone="error">{formError}</Alert>}
          {locked ? (
            <TextField label="Email" type="email" value={ownEmail} readOnly aria-readonly="true" />
          ) : (
            <TextField label="Email" type="email" autoComplete="email" error={form.formState.errors.email?.message} {...form.register('email')} />
          )}
          <Button type="submit" variant="primary" size="lg" className="w-full" loading={form.formState.isSubmitting}>
            Send reset link
          </Button>
        </form>
      )}
    </AuthLayout>
  )
}

export function ResetPasswordPage() {
  const [params] = useSearchParams()
  const token = params.get('token') ?? ''
  const navigate = useNavigate()
  const [formError, setFormError] = useState('')
  const form = useForm<{ new_password: string; confirm: string }>({
    resolver: zodResolver(resetSchema),
    defaultValues: { new_password: '', confirm: '' },
  })
  const onSubmit = form.handleSubmit(async (v) => {
    setFormError('')
    try {
      await authService.resetPassword({ token, new_password: v.new_password })
      // Reset revokes every session: a signed-in user is signed out locally too (else /login would bounce them back).
      if (useAuthStore.getState().status === 'authenticated') useAuthStore.getState().endSession('Password updated. Sign in with your new password.')
      navigate('/login', { replace: true, state: { notice: 'Password updated. Sign in with your new password.' } })
    } catch (e) {
      setFormError(toApiError(e).message)
    }
  })
  return (
    <AuthLayout title="Choose a new password" footer={<Link to="/login" className={authLink}>Back to sign in</Link>}>
      {!token ? (
        <Alert tone="error">This reset link is missing its token. Request a new one from <Link to="/forgot-password" className="underline">forgot password</Link>.</Alert>
      ) : (
        <form onSubmit={onSubmit} noValidate className="space-y-4">
          {formError && <Alert tone="error">{formError}</Alert>}
          <TextField label="New password" type="password" autoComplete="new-password" error={form.formState.errors.new_password?.message} {...form.register('new_password')} />
          <TextField label="Confirm new password" type="password" autoComplete="new-password" error={form.formState.errors.confirm?.message} {...form.register('confirm')} />
          <Button type="submit" variant="primary" size="lg" className="w-full" loading={form.formState.isSubmitting}>
            Update password
          </Button>
        </form>
      )}
    </AuthLayout>
  )
}
