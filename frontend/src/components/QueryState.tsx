import { Alert, Button, Space, Spin } from 'antd'

export function QueryState({
  loading,
  error,
  reload,
}: {
  loading: boolean
  error?: string
  reload: () => void
}) {
  if (loading)
    return (
      <div className="query-loading" role="status">
        <Space>
          <Spin />
          Carregando…
        </Space>
      </div>
    )
  if (error)
    return (
      <Alert
        type="error"
        showIcon
        title={error}
        role="alert"
        action={<Button onClick={reload}>Tentar novamente</Button>}
      />
    )
  return null
}
