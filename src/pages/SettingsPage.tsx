import { useContext, useEffect, useState, type ReactNode } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom'
import { QueryClientContext, useQuery, useQueryClient } from '@tanstack/react-query'
import { qk } from '@/lib/query-keys'
import { ArrowLeft, Brain, Building2, LogOut, Link2, Plug, CreditCard, FileText, Wand2, KeyRound, Monitor, Moon, Palette, Sparkles, Sun, Type, UserRound } from 'lucide-react'
import { Alert, Button, Logo, TextField } from '@/components/ui/primitives'
import { Dialog, toast } from '@/components/ui/overlays'
import { toApiError } from '@/lib/errors'
import { deleteCodeSchema, passwordSchema } from '@/lib/validation'
import { authService } from '@/services/auth.service'
import { useAuthStore } from '@/stores/auth.store'
import { TextStyleSettings } from '@/components/settings/TextStyleSettings'
import { useUiStore, type Theme } from '@/stores/ui.store'
import { connectorsEnabled } from '@/lib/config'
import { cn } from '@/lib/utils'
import { LegalLinks } from '@/features/legal/LegalLayout'
import { SessionsSettings } from '@/components/settings/SessionsSettings'
import { AiPreferencesSettings } from '@/components/settings/AiPreferencesSettings'
import { MemorySettingsPage } from '@/components/settings/MemorySettingsPage'
import { DocumentsSettings } from '@/components/settings/DocumentsSettings'
import { CustomModesSettings } from '@/components/settings/CustomModesSettings'
import { SettingsSection as Section, Toggle } from '@/components/settings/controls'
import { BillingSettings } from '@/components/settings/BillingSettings'
import { OrganisationSettings } from '@/features/org/OrgSettings'
import { SharedLinksSettings } from '@/features/share/SharedLinksSettings'

export { AiPreferencesSettings, MemorySettingsPage, DocumentsSettings, CustomModesSettings, BillingSettings, OrganisationSettings, SharedLinksSettings }

const profileSchema = z.object({
  full_name: z.string().trim().min(2, 'At least 2 characters').max(100),
  avatar_url: z.string().trim().refine((v) => v === '' || /^https:\/\/[^\s/]+\S*$/.test(v), 'Must be an https:// link'),
})
const passwordForm = z
  .object({ old_password: z.string().min(1, 'Required'), new_password: passwordSchema, confirm: z.string() })
  .refine((v) => v.new_password === v.confirm, { path: ['confirm'], message: 'Passwords do not match' })

/** One entry per settings domain; each has its own page under /settings. */
export const SETTINGS_PAGES = [
  { path: 'profile', label: 'Profile', icon: UserRound },
  { path: 'ai', label: 'AI preferences', icon: Sparkles },
  { path: 'custom-modes', label: 'Custom modes', icon: Wand2 },
  { path: 'memory', label: 'Memory', icon: Brain },
  { path: 'documents', label: 'Documents', icon: FileText },
  { path: 'connectors', label: 'Connectors', icon: Plug },
  { path: 'shared-links', label: 'Shared links', icon: Link2 },
  { path: 'billing', label: 'Billing', icon: CreditCard },
  { path: 'organisation', label: 'Organisation', icon: Building2 },
  { path: 'security', label: 'Security', icon: KeyRound },
  { path: 'appearance', label: 'Appearance', icon: Palette },
  { path: 'text-style', label: 'Text style', icon: Type },
] as const

/** Settings shell: a side menu (tabs on small screens) and the selected domain's page. */
export function SettingsLayout() {
  const navigate = useNavigate()
  // optional: the shell itself needs no query client, only signing out clears one
  const qc = useContext(QueryClientContext)
  const logout = async () => {
    await authService.logout()
    qc?.clear()
    navigate('/login', { replace: true })
  }
  const link = 'flex min-h-10 items-center gap-2 rounded-xl px-3 text-sm transition-colors pointer-coarse:min-h-11'
  return (
    <div className="flex min-h-0 flex-1 flex-col md:flex-row">
      <div className="flex shrink-0 flex-col bg-surface md:w-60 md:overflow-y-auto">
        <div className="flex items-center justify-between gap-2 px-3 pt-3 md:flex-col md:items-stretch">
          <Link to="/" aria-label="GranthanAI home" className="rounded-lg px-1 py-1"><Logo /></Link>
          <Link to="/" className={cn(link, 'text-ink-2 hover:bg-surface-2 hover:text-ink')}>
            <ArrowLeft className="size-4" aria-hidden /> Back to chat
          </Link>
        </div>
        <nav aria-label="Settings">
          <ul className="flex gap-1 overflow-x-auto p-3 md:flex-col md:py-1">
            {SETTINGS_PAGES.filter((p) => p.path !== 'connectors' || connectorsEnabled()).map(({ path, label, icon: Icon }) => (
              <li key={path} className="shrink-0">
                <NavLink
                  to={`/settings/${path}`}
                  className={({ isActive }) => cn(link, isActive ? 'bg-surface-2 font-semibold text-ink' : 'text-ink-2 hover:bg-surface-2 hover:text-ink')}
                >
                  <Icon className="size-4" aria-hidden /> {label}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>
        <button onClick={() => void logout()} className={cn(link, 'mx-3 mb-3 mt-auto text-ink-2 hover:bg-surface-2 hover:text-ink max-md:hidden')}>
          <LogOut className="size-4" aria-hidden /> Sign out
        </button>
      </div>
      <div className="min-w-0 flex-1 overflow-y-auto">
        <div className="settings-body mx-auto max-w-2xl space-y-12 px-5 py-10 md:mx-0 md:px-12">
          <Outlet />
          <LegalLinks className="!justify-start pt-4" />
          <button onClick={() => void logout()} className={cn(link, 'text-ink-2 md:hidden')}>
            <LogOut className="size-4" aria-hidden /> Sign out
          </button>
        </div>
      </div>
    </div>
  )
}

export function ProfileSettings() {
  const user = useAuthStore((s) => s.user)
  const setUser = useAuthStore((s) => s.setUser)
  const [error, setError] = useState('')
  const form = useForm<z.infer<typeof profileSchema>>({
    resolver: zodResolver(profileSchema),
    defaultValues: { full_name: user?.full_name ?? '', avatar_url: user?.avatar_url ?? '' },
  })

  return (
    <Section title="Profile" description="How you appear in GranthanAI.">
      <form
        noValidate
        className="space-y-4"
        onSubmit={form.handleSubmit(async (v) => {
          setError('')
          try {
            setUser(await authService.updateProfile({ full_name: v.full_name, avatar_url: v.avatar_url }))
            toast('Profile updated', 'success')
          } catch (e) {
            setError(toApiError(e).message)
          }
        })}
      >
        {error && <Alert tone="error">{error}</Alert>}
        <TextField label="Email" value={user?.email ?? ''} readOnly disabled hint="Email cannot be changed." />
        <TextField label="Full name" error={form.formState.errors.full_name?.message} {...form.register('full_name')} />
        <TextField label="Avatar link" placeholder="https://…" hint="Link to an image (https only). Leave empty to remove." error={form.formState.errors.avatar_url?.message} {...form.register('avatar_url')} />
        <p className="text-xs text-ink-3">
          Account: {user?.status?.toLowerCase() ?? 'unknown'} · email {user?.is_email_verified ? 'verified' : 'not verified'}
          {user?.created_at ? ` · member since ${new Date(user.created_at).toLocaleDateString()}` : ''}
        </p>
        <Button type="submit" variant="primary" loading={form.formState.isSubmitting}>
          Save changes
        </Button>
      </form>
    </Section>
  )
}

export function SecuritySettings() {
  const qc = useQueryClient()
  const [error, setError] = useState('')
  const form = useForm<z.infer<typeof passwordForm>>({
    resolver: zodResolver(passwordForm),
    defaultValues: { old_password: '', new_password: '', confirm: '' },
  })

  return (
    <>
    <Section title="Change password" description="Changing your password signs out your other devices.">
      <form
        noValidate
        className="space-y-4"
        onSubmit={form.handleSubmit(async (v) => {
          setError('')
          try {
            const r = (await authService.changePassword({ old_password: v.old_password, new_password: v.new_password })) as { other_sessions_signed_out?: number }
            form.reset()
            void qc.invalidateQueries({ queryKey: qk.sessions })
            toast(
              r.other_sessions_signed_out
                ? `Password changed. ${r.other_sessions_signed_out} other device(s) will be signed out.`
                : 'Password changed',
              'success',
            )
          } catch (e) {
            setError(toApiError(e).message)
          }
        })}
      >
        {error && <Alert tone="error">{error}</Alert>}
        <TextField label="Current password" type="password" autoComplete="current-password" error={form.formState.errors.old_password?.message} {...form.register('old_password')} />
        <TextField label="New password" type="password" autoComplete="new-password" error={form.formState.errors.new_password?.message} {...form.register('new_password')} />
        <TextField label="Confirm new password" type="password" autoComplete="new-password" error={form.formState.errors.confirm?.message} {...form.register('confirm')} />
        <Button type="submit" variant="primary" loading={form.formState.isSubmitting}>
          Update password
        </Button>
      </form>
    </Section>
    <SignInMethods />
    <SessionsSettings />
    <DeleteAccount />
    </>
  )
}

/** Which ways of signing in the account has. Google can be disconnected only while a password exists to fall back on. */
export function SignInMethods() {
  const qc = useQueryClient()
  const me = useQuery({ queryKey: qk.me, queryFn: () => authService.me() })
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const u = me.data
  const google = !!u?.sign_in_methods?.includes('google')
  const hasPassword = u?.has_password !== false
  const disconnect = async () => {
    setError('')
    setBusy(true)
    try {
      await authService.disconnectGoogle()
      await qc.invalidateQueries({ queryKey: qk.me })
      toast('Google disconnected', 'success')
    } catch (e) {
      setError(toApiError(e).message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <Section title="Sign-in methods" description="The ways you can sign in to GranthanAI.">
      {me.isPending ? (
        <p role="status" className="text-sm text-ink-2">Loading…</p>
      ) : me.isError ? (
        <Alert tone="error">{toApiError(me.error).message}</Alert>
      ) : (
        <div className="space-y-3">
          {error && <Alert tone="error">{error}</Alert>}
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-sm font-medium">Google</p>
              <p className="text-xs text-ink-2" data-testid="google-state">{google ? 'Connected' : 'Not connected'}</p>
            </div>
            {google && (
              <Button onClick={() => void disconnect()} disabled={!hasPassword || busy} loading={busy}>Disconnect</Button>
            )}
          </div>
          {google && !hasPassword && (
            <p className="text-xs text-ink-2">
              Set a password first. <Link to="/forgot-password" className="font-medium text-accent hover:underline">Set one with the forgot-password flow</Link>
            </p>
          )}
        </div>
      )}
    </Section>
  )
}

/** Permanently deletes the account after re-checking the password, or an emailed code for accounts without one. */
const CONFIRM_FAILED = "Couldn't confirm it's you."
const RESEND_SECONDS = 60

export function DeleteAccount() {
  const [open, setOpen] = useState(false)
  const [password, setPassword] = useState('')
  const [code, setCode] = useState('')
  const [codeSent, setCodeSent] = useState(false)
  const [wait, setWait] = useState(0)
  const [sending, setSending] = useState(false)
  const [error, setError] = useState('')
  const [pending, setPending] = useState(false)
  const navigate = useNavigate()
  const qc = useQueryClient()
  const me = useQuery({ queryKey: qk.me, queryFn: () => authService.me() })
  const noPassword = me.data?.has_password === false

  useEffect(() => {
    if (wait <= 0) return
    const t = setTimeout(() => setWait((w) => w - 1), 1000)
    return () => clearTimeout(t)
  }, [wait])

  const close = () => {
    if (pending) return
    setOpen(false)
    setPassword('')
    setCode('')
    setCodeSent(false)
    setWait(0)
    setError('')
  }
  const sendCode = async () => {
    if (sending || wait > 0) return
    setSending(true)
    setError('')
    try {
      await authService.sendDeleteCode()
      setCodeSent(true)
      setCode('')
      setWait(RESEND_SECONDS)
    } catch (e) {
      setError(toApiError(e).message)
    } finally {
      setSending(false)
    }
  }
  const codeOk = deleteCodeSchema.safeParse({ code }).success
  const ready = noPassword ? codeSent && codeOk : !!password
  const submit = async () => {
    if (!ready || pending) return
    setPending(true)
    setError('')
    try {
      await authService.deleteAccount(noPassword ? { code: code.trim() } : { password })
    } catch (e) {
      const err = toApiError(e)
      setError(err.status === 401 ? (noPassword ? CONFIRM_FAILED : 'That password is not correct.') : err.message)
      setPending(false)
      return
    }
    // The account is gone: drop the session and everything cached for it, then say so on the login page.
    useAuthStore.getState().endSession('Your account has been deleted.')
    qc.clear()
    navigate('/login', { replace: true, state: { notice: 'Your account has been deleted.' } })
  }

  return (
    <Section title="Delete account" description="Permanently delete your account and everything in it.">
      <Button variant="danger" onClick={() => setOpen(true)}>Delete account</Button>
      <Dialog
        open={open}
        onClose={close}
        title="Delete your account?"
        description="This cannot be undone."
        footer={
          <>
            <Button onClick={close} disabled={pending}>Cancel</Button>
            <Button variant="danger" onClick={() => void submit()} loading={pending} disabled={!ready}>Delete my account</Button>
          </>
        }
      >
        <form noValidate className="space-y-3" onSubmit={(e) => { e.preventDefault(); void submit() }}>
          <ul className="list-disc space-y-1 pl-5 text-sm text-ink-2">
            <li>Your subscription is cancelled.</li>
            <li>Your conversations, files, memory and other data are deleted after 30 days.</li>
            <li>You are signed out everywhere, and this can't be undone.</li>
          </ul>
          {error && <Alert tone="error">{error}</Alert>}
          {noPassword ? (
            <div className="space-y-3">
              {!codeSent ? (
                <>
                  <p className="text-sm text-ink-2">Your account has no password. We'll email you a code to confirm it's you.</p>
                  <Button onClick={() => void sendCode()} loading={sending}>Send me a code</Button>
                </>
              ) : (
                <>
                  <TextField label="6-digit code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} />
                  <Button onClick={() => void sendCode()} loading={sending} disabled={wait > 0}>{wait > 0 ? `Resend code in ${wait}s` : 'Resend code'}</Button>
                </>
              )}
            </div>
          ) : (
            <TextField label="Confirm with your password" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
          )}
        </form>
      </Dialog>
    </Section>
  )
}

export function AppearanceSettings() {
  const { theme, setTheme, sidebarCollapsed, toggleSidebar } = useUiStore()
  const themes: { t: Theme; label: string; icon: ReactNode }[] = [
    { t: 'light', label: 'Light', icon: <Sun className="size-4" /> },
    { t: 'dark', label: 'Dark', icon: <Moon className="size-4" /> },
    { t: 'system', label: 'System', icon: <Monitor className="size-4" /> },
  ]

  return (
    <Section title="Appearance" description="Choose how GranthanAI looks. Saved in this browser.">
      <div role="radiogroup" aria-label="Theme" className="flex gap-2">
        {themes.map((t) => (
          <button
            key={t.t}
            role="radio"
            aria-checked={theme === t.t}
            onClick={() => setTheme(t.t)}
            className={cn(
              'flex flex-1 items-center justify-center gap-2 rounded-lg border px-3 py-2 text-sm',
              theme === t.t ? 'border-accent bg-accent-soft font-medium' : 'border-line hover:bg-surface-2',
            )}
          >
            {t.icon} {t.label}
          </button>
        ))}
      </div>
      <div className="mt-5">
        <Toggle
          label="Collapse the sidebar"
          description="Start with the conversation list collapsed on this browser."
          checked={sidebarCollapsed}
          onChange={() => toggleSidebar()}
        />
      </div>
    </Section>
  )
}

export function TextStyleSettingsPage() {
  return (
    <Section title="Text style" description="Font family, weight and style for what you type and what the AI replies.">
      <TextStyleSettings />
    </Section>
  )
}
