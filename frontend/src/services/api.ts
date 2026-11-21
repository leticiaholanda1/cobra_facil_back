import axios from 'axios'
import { env } from '@/config/env'

const safeMethods = new Set(['get', 'head', 'options', 'trace'])
const apiOrigin = new URL(env.apiBaseUrl).origin

export const api = axios.create({
  baseURL: env.apiBaseUrl,
  withCredentials: true,
  timeout: 15_000,
  xsrfCookieName: 'csrftoken',
  xsrfHeaderName: 'X-CSRFToken',
  // Somente escritas na origem configurada recebem o CSRF legível no navegador.
  withXSRFToken: (config) => {
    const target = new URL(api.getUri(config), env.apiBaseUrl)
    return (
      target.origin === apiOrigin &&
      !safeMethods.has(config.method?.toLowerCase() ?? 'get')
    )
  },
})

api.interceptors.request.use((config) => {
  // Evita que URLs absolutas enviem cookies da sessão a outras origens.
  if (new URL(api.getUri(config), env.apiBaseUrl).origin !== apiOrigin) {
    throw new Error('O cliente da API aceita apenas a origem configurada.')
  }
  return config
})

api.interceptors.response.use(
  (response) => response,
  (error: unknown) => {
    if (
      axios.isAxiosError(error) &&
      !error.response &&
      !axios.isCancel(error)
    ) {
      error.message =
        error.code === 'ECONNABORTED'
          ? 'O servidor demorou para responder. Tente novamente.'
          : 'Não foi possível conectar à API. Verifique a conexão e a configuração do servidor.'
    }
    return Promise.reject(error)
  },
)
