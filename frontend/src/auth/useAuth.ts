import { useSyncExternalStore } from 'react'
import { getAuthState, subscribeAuth } from '@/services/auth'

export function useAuth() {
  return useSyncExternalStore(subscribeAuth, getAuthState)
}
