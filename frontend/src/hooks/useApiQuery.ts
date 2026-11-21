import { useCallback, useEffect, useRef, useState } from 'react'
import { apiError } from '@/utils/apiError'

// Compartilha apenas requisições em andamento; não mantém cadastros/finanças em cache.
const pending = new Map<string, Promise<unknown>>()
function request<T>(key: string, fetcher: () => Promise<T>): Promise<T> {
  const existing = pending.get(key)
  if (existing) return existing as Promise<T>
  const promise = Promise.resolve()
    .then(fetcher)
    .finally(() => pending.delete(key))
  pending.set(key, promise)
  return promise
}
export function useApiQuery<T>(key: string, fetcher: () => Promise<T>) {
  const latest = useRef(fetcher)
  useEffect(() => {
    latest.current = fetcher
  }, [fetcher])
  const [revision, setRevision] = useState(0)
  const [state, setState] = useState<{
    key: string
    data?: T
    error?: string
    loading: boolean
  }>({ key, loading: true })
  useEffect(() => {
    let active = true
    void request(key, () => latest.current()).then(
      (data) => {
        if (active) setState({ key, data, loading: false })
      },
      (error: unknown) => {
        if (active) setState({ key, error: apiError(error), loading: false })
      },
    )
    return () => {
      active = false
    }
  }, [key, revision])
  const reload = useCallback(() => {
    setState({ key, loading: true })
    setRevision((value) => value + 1)
  }, [key])
  return {
    ...(state.key === key
      ? state
      : { loading: true, data: undefined, error: undefined }),
    reload,
  }
}
