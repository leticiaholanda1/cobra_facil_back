import { useState } from 'react'
import { Alert, Button, Card, Form, Input, Typography } from 'antd'
import {
  LockOutlined,
  SafetyCertificateOutlined,
  UserOutlined,
} from '@ant-design/icons'
import { authError, signIn } from '@/services/auth'

interface Credentials {
  username: string
  password: string
}
export function LoginPage() {
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  async function submit(values: Credentials) {
    setError(null)
    setLoading(true)
    try {
      await signIn(values.username, values.password)
    } catch (failure) {
      setError(authError(failure))
    } finally {
      setLoading(false)
    }
  }
  return (
    <main className="login-page">
      <section className="login-brand" aria-labelledby="brand-title">
        <SafetyCertificateOutlined className="login-mark" aria-hidden="true" />
        <Typography.Title id="brand-title">Cobra Fácil</Typography.Title>
        <Typography.Paragraph>
          Gestão inteligente de crediário e cobranças
        </Typography.Paragraph>
        <p className="login-caption">
          Mais organização para a sua loja.
          <br />
          Mais tranquilidade no seu dia.
        </p>
      </section>
      <Card className="login-card">
        <Typography.Title level={2}>Boas-vindas</Typography.Title>
        <Typography.Paragraph type="secondary">
          Entre com seu usuário para continuar.
        </Typography.Paragraph>
        {error && (
          <Alert
            className="auth-alert"
            title={error}
            type="error"
            showIcon
            role="alert"
          />
        )}
        <Form<Credentials>
          layout="vertical"
          onFinish={(values) => {
            void submit(values)
          }}
          requiredMark={false}
          disabled={loading}
        >
          <Form.Item
            label="Usuário"
            name="username"
            rules={[
              {
                required: true,
                whitespace: true,
                message: 'Informe seu usuário.',
              },
            ]}
          >
            <Input
              prefix={<UserOutlined aria-hidden="true" />}
              autoComplete="username"
              autoCapitalize="none"
              spellCheck={false}
              size="large"
            />
          </Form.Item>
          <Form.Item
            label="Senha"
            name="password"
            rules={[{ required: true, message: 'Informe sua senha.' }]}
          >
            <Input.Password
              prefix={<LockOutlined aria-hidden="true" />}
              autoComplete="current-password"
              size="large"
            />
          </Form.Item>
          <Button
            type="primary"
            htmlType="submit"
            aria-label="Entrar"
            block
            size="large"
            loading={loading}
          >
            Entrar
          </Button>
        </Form>
        <p className="login-help">
          Precisa de acesso? Fale com o responsável pela sua loja.
        </p>
      </Card>
    </main>
  )
}
