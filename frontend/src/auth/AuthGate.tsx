import { useEffect } from 'react'
import { Alert, Button, Space, Spin } from 'antd'
import { Navigate, Outlet } from 'react-router-dom'
import { useAuth } from '@/auth/useAuth'
import { initializeAuth } from '@/services/auth'

export function AuthGate({ publicOnly = false }: { publicOnly?: boolean }) {
  const auth = useAuth()
  useEffect(() => {
    void initializeAuth()
  }, [])
  if (auth.status === 'loading') {
    return (
      <main className="session-page" role="status">
        <Space>
          <Spin />
          Verificando sessão…
        </Space>
      </main>
    )
  }
  if (auth.status === 'error') {
    return (
      <main className="session-page">
        <Space orientation="vertical">
          <Alert
            title="Não foi possível verificar a sessão"
            description={auth.error}
            type="error"
            role="alert"
          />
          <Button
            onClick={() => {
              void initializeAuth()
            }}
          >
            Tentar novamente
          </Button>
        </Space>
      </main>
    )
  }
  if (publicOnly && auth.status === 'authenticated')
    return <Navigate to="/" replace />
  if (!publicOnly && auth.status === 'anonymous')
    return <Navigate to="/login" replace />
  return <Outlet />
}
