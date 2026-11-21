import { Button, Card, Typography } from 'antd'
import { Users } from 'lucide-react'
import { Link } from 'react-router-dom'

export function HomePage() {
  return (
    <section>
      <div className="page-heading">
        <div>
          <Typography.Title level={1}>
            Sua loja, mais organizada
          </Typography.Title>
          <Typography.Paragraph type="secondary">
            Gerencie o cadastro dos seus clientes e consulte o histórico
            financeiro.
          </Typography.Paragraph>
        </div>
      </div>
      <Card className="home-card">
        <Users size={32} color="#1677ff" />
        <Typography.Title level={2}>Gestão de clientes</Typography.Title>
        <Typography.Paragraph>
          Cadastre, encontre e mantenha as informações dos clientes em dia.
        </Typography.Paragraph>
        <Link to="/clientes">
          <Button type="primary" size="large">
            Acessar clientes
          </Button>
        </Link>
      </Card>
      <Typography.Paragraph className="future-note" type="secondary">
        Use o menu Vendas para registrar compras e consultar parcelas.
      </Typography.Paragraph>
    </section>
  )
}
