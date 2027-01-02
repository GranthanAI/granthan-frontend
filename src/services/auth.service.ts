import { api, refreshSession, request } from '@/lib/api-client'
import { useAuthStore } from '@/stores/auth.store'
import type { DeviceSession, MessageResult, TokenResponse, User } from '@/types/api'

export const authService = {
  register: (body: { email: string; password: string; full_name: string }) =>
    api.post<User>('/auth/register', body, { auth: false }),

  verifyEmail: (body: { email: string; code: string }) =>
    api.post<MessageResult>('/auth/verify-email', body, { auth: false }),

  resendVerification: (email: string) =>
    api.post<MessageResult>('/auth/resend-verification', { email }, { auth: false }),

  async login(body: { email: string; password: string }): Promise<User> {
    const t = await api.post<TokenResponse>('/auth/login', body, { auth: false })
    useAuthStore.getState().setSession(t.access_token)
    const user = await authService.me()
    useAuthStore.getState().setUser(user)
    return user
  },

  /** Sign in with Google: same session set-up as `login`. `is_new_user` says the account was just created. */
  async googleLogin(credential: string, nonce: string): Promise<{ user: User; isNewUser: boolean }> {
    const t = await api.post<TokenResponse & { is_new_user?: boolean }>('/auth/google', { credential, nonce }, { auth: false })
    useAuthStore.getState().setSession(t.access_token)
    const user = await authService.me()
    useAuthStore.getState().setUser(user)
    return { user, isNewUser: t.is_new_user === true }
  },

  disconnectGoogle: () => api.delete<MessageResult | undefined>('/auth/me/identities/google'),

  me: () => api.get<User>('/auth/me'),

  /**
   * Permanently deletes the account after re-checking the password (204). A wrong password is a 401 that must NOT sign
   * the user out, so the session survives it. The caller clears local state on success.
   */
  deleteAccount: (proof: { password: string } | { code: string }) =>
    request<void>('/auth/me', { method: 'DELETE', body: proof, sessionSurvives401: true }),

  /** Emails a 6-digit deletion code (204) to a user who has no password. */
  sendDeleteCode: () => request<void>('/auth/me/delete-code', { method: 'POST' }),

  forgotPassword: (email: string) =>
    api.post<MessageResult>('/auth/forgot-password', { email }, { auth: false }),

  resetPassword: (body: { token: string; new_password: string }) =>
    api.post<MessageResult>('/auth/reset-password', body, { auth: false }),

  changePassword: (body: { old_password: string; new_password: string }) =>
    api.post<MessageResult>('/auth/change-password', body),

  updateProfile: (body: { full_name?: string; avatar_url?: string }) => api.patch<User>('/auth/profile', body),
  sessions: (signal?: AbortSignal) => api.get<DeviceSession[]>('/auth/sessions', { signal }),
  revokeSession: (id: string) => api.delete<{ message: string }>(`/auth/sessions/${encodeURIComponent(id)}`),
  /** Signs out every other device (this browser stays signed in). */
  revokeOtherSessions: () =>
    api.delete<{ message: string }>('/auth/sessions', { query: { exclude_current: 'true' } }),

  /** Always clears local state, even if the network call fails. */
  async logout(): Promise<void> {
    try {
      await api.post('/auth/logout', undefined, { timeoutMs: 8000 })
    } catch {
      // Local sign-out proceeds regardless; the refresh cookie expires server-side.
    } finally {
      useAuthStore.getState().setAnonymous()
    }
  },

  /** Restores the session on page load from the HttpOnly refresh cookie. */
  async restore(): Promise<void> {
    const token = await refreshSession().catch(() => null) // server unreachable: show the sign-in page, keep the cookie
    if (!token) {
      useAuthStore.getState().setAnonymous()
      return
    }
    try {
      const user = await authService.me()
      useAuthStore.getState().setUser(user)
    } catch {
      useAuthStore.getState().setAnonymous()
    }
  },
}
