import axios from 'axios'
import { api } from '@/services/api'

export interface User {
  id: number
  username: string
}
export type AuthState =
  | { status: 'loading' | 'anonymous'; user: null; error: null }
  | { status: 'error'; user: null; error: string }
  | { status: 'authenticated'; user: User; error: null }

let state: AuthState = { status: 'loading', user: null, error: null }
const listeners = new Set<() => void>()
let initialization: Promise<void> | undefined
let sessionCheck: Promise<void> | undefined

function update(next: AuthState) {
  state = next
  listeners.forEach((listener) => listener())
}
export const getAuthState = () => state
export function subscribeAuth(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}
export function authError(error: unknown): string {
  if (axios.isAxiosError<{ detail?: string }>(error)) {
    return error.response?.data?.detail || error.message
  }
  return 'Não foi possível concluir a operação. Tente novamente.'
}
async function checkSession() {
  try {
    const { data } = await api.get<{ user: User }>('/api/auth/me/')
    update({ status: 'authenticated', user: data.user, error: null })
  } catch (error) {
    if (axios.isAxiosError(error) && error.response?.status === 401) {
      update({ status: 'anonymous', user: null, error: null })
    } else {
      throw error
    }
  }
}
export function initializeAuth() {
  initialization ??= checkSession().catch((error: unknown) => {
    update({ status: 'error', user: null, error: authError(error) })
    initialization = undefined
  })
  return initialization
}
export async function prepareCsrf() {
  const { data } = await api.get<{ csrfToken: string }>('/api/auth/csrf/')
  return { 'X-CSRFToken': data.csrfToken }
}
export async function signIn(username: string, password: string) {
  const headers = await prepareCsrf()
  const { data } = await api.post<{ user: User; csrfToken: string }>(
    '/api/auth/login/',
    { username, password },
    { headers },
  )
  update({ status: 'authenticated', user: data.user, error: null })
}
export async function signOut() {
  const headers = await prepareCsrf()
  await api.post('/api/auth/logout/', {}, { headers })
  update({ status: 'anonymous', user: null, error: null })
}

api.interceptors.response.use(undefined, async (error: unknown) => {
  if (
    axios.isAxiosError(error) &&
    !error.config?.url?.startsWith('/api/auth/')
  ) {
    if (error.response?.status === 401) {
      update({ status: 'anonymous', user: null, error: null })
    } else if (
      error.response?.status === 403 &&
      state.status === 'authenticated'
    ) {
      // DRF SessionAuthentication returns 403 for expired sessions and CSRF errors.
      // Confirm with /me before clearing authentication on a permission failure.
      sessionCheck ??= checkSession()
        .catch(() => {})
        .finally(() => {
          sessionCheck = undefined
        })
      await sessionCheck
    }
  }
  return Promise.reject(error)
})
