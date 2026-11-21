import { createBrowserRouter, Navigate } from 'react-router-dom'
import { AuthGate } from '@/auth/AuthGate'
import { MainLayout } from '@/components/MainLayout'
import { HomePage } from '@/pages/HomePage'
import { ClientesPage } from '@/pages/ClientesPage'
import { ClienteDetailPage } from '@/pages/ClienteDetailPage'
import { VendasPage } from '@/pages/VendasPage'
import { NovaVendaPage } from '@/pages/NovaVendaPage'
import { VendaDetailPage } from '@/pages/VendaDetailPage'
import { LoginPage } from '@/pages/LoginPage'

export const router = createBrowserRouter([
  {
    element: <AuthGate publicOnly />,
    children: [{ path: '/login', element: <LoginPage /> }],
  },
  {
    element: <AuthGate />,
    children: [
      {
        element: <MainLayout />,
        children: [
          { path: '/', element: <HomePage /> },
          { path: '/clientes', element: <ClientesPage /> },
          { path: '/clientes/:id', element: <ClienteDetailPage /> },
          { path: '/vendas', element: <VendasPage /> },
          { path: '/vendas/nova', element: <NovaVendaPage /> },
          { path: '/vendas/:id', element: <VendaDetailPage /> },
        ],
      },
    ],
  },
  { path: '*', element: <Navigate to="/" replace /> },
])
