import { useState } from 'react'
import { Alert, Button, Drawer, Layout, Menu, Typography } from 'antd'
import {
  BadgeDollarSign,
  CreditCard,
  House,
  LogOut,
  Menu as MenuIcon,
  Receipt,
  ShoppingBag,
  Users,
  Wallet,
} from 'lucide-react'
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '@/auth/useAuth'
import { authError, signOut } from '@/services/auth'

export function MainLayout() {
  const { user } = useAuth()
  const location = useLocation()
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const [leaving, setLeaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const items = [
    { key: '/', icon: <House size={19} />, label: 'Início' },
    { key: '/clientes', icon: <Users size={19} />, label: 'Clientes' },
    { key: '/vendas', label: 'Vendas', icon: <ShoppingBag size={19} /> },
    ...[
      { key: 'parcelas', label: 'Parcelas', icon: <Receipt size={19} /> },
      { key: 'pagamentos', label: 'Pagamentos', icon: <Wallet size={19} /> },
      { key: 'cobrancas', label: 'Cobranças', icon: <CreditCard size={19} /> },
    ].map((item) => ({
      ...item,
      disabled: true,
      label: (
        <span>
          {item.label}
          <small className="soon">Em breve</small>
        </span>
      ),
    })),
  ]
  const selected = '/' + (location.pathname.split('/')[1] ?? '')
  const section = items.find((item) => item.key === selected)?.label
  const menu = (
    <nav aria-label="Navegação principal">
      <Menu
        mode="inline"
        selectedKeys={[selected]}
        items={items}
        onClick={({ key }) => {
          navigate(key)
          setOpen(false)
        }}
      />
    </nav>
  )
  async function logout() {
    if (leaving) return
    setLeaving(true)
    setError(null)
    try {
      await signOut()
    } catch (failure) {
      setError(authError(failure))
    } finally {
      setLeaving(false)
    }
  }
  return (
    <Layout className="app-layout">
      <Layout.Sider width={232} theme="light" className="desktop-sidebar">
        <Link to="/" className="app-brand">
          <BadgeDollarSign size={30} />
          Cobra Fácil
        </Link>
        <p className="nav-caption">GESTÃO DA LOJA</p>
        {menu}
      </Layout.Sider>
      <Drawer
        title="Cobra Fácil"
        placement="left"
        open={open}
        onClose={() => setOpen(false)}
        size={280}
      >
        {menu}
      </Drawer>
      <Layout className="app-body">
        <Layout.Header className="app-header">
          <div className="header-navigation">
            <Button
              className="mobile-menu"
              aria-label="Abrir menu"
              icon={<MenuIcon size={20} />}
              onClick={() => setOpen(true)}
            />
            <Typography.Text strong>
              {selected === '/' ? 'Cobra Fácil' : section}
            </Typography.Text>
          </div>
          <div className="header-user">
            <span className="user-name" title={user?.username}>
              Olá, {user?.username}.
            </span>
            <Button
              aria-label="Sair"
              icon={<LogOut size={17} />}
              loading={leaving}
              onClick={() => {
                void logout()
              }}
            >
              Sair
            </Button>
          </div>
        </Layout.Header>
        <Layout.Content className="app-content">
          {error && (
            <Alert
              className="auth-alert"
              title={error}
              type="error"
              role="alert"
            />
          )}
          <Outlet />
        </Layout.Content>
      </Layout>
    </Layout>
  )
}
