import { App as AntApp, ConfigProvider } from 'antd'
import ptBR from 'antd/locale/pt_BR'
import { RouterProvider } from 'react-router-dom'
import { theme } from '@/config/theme'
import { router } from '@/routes'
export default function App() {
  return (
    <ConfigProvider theme={theme} locale={ptBR}>
      <AntApp>
        <RouterProvider router={router} />
      </AntApp>
    </ConfigProvider>
  )
}
