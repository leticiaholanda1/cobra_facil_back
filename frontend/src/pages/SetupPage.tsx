import { useState } from 'react'
import { useAuth } from '@/auth/useAuth'
import { authError, signOut } from '@/services/auth'
import { Alert, Button, Card, Tag, Typography } from 'antd'
import { CheckCircleOutlined } from '@ant-design/icons'
import { env } from '@/config/env'

export function SetupPage() {
  const auth = useAuth()
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  async function logout() {
    setLoading(true)
    setError(null)
    try {
      await signOut()
    } catch (failure) {
      setError(authError(failure))
    } finally {
      setLoading(false)
    }
  }
  return (
    <main className="setup-page">
      <Card className="setup-card">
        <CheckCircleOutlined className="setup-icon" aria-hidden="true" />
        <Typography.Title level={1}>Cobra Fácil</Typography.Title>
        <Typography.Paragraph>
          O frontend está configurado e pronto para receber as telas reais.
        </Typography.Paragraph>
        <Tag color="blue">
          Ambiente: {env.isDevelopment ? 'desenvolvimento' : env.mode}
        </Tag>
        <Typography.Paragraph className="session-user">
          Olá, {auth.user?.username}.
        </Typography.Paragraph>
        {error && (
          <Alert
            className="auth-alert"
            title={error}
            type="error"
            role="alert"
          />
        )}
        <Button
          onClick={() => {
            void logout()
          }}
          loading={loading}
          aria-label="Sair"
        >
          Sair
        </Button>
      </Card>
    </main>
  )
}
