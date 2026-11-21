const apiUrl = new URL(
  import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000',
)

if (
  !['http:', 'https:'].includes(apiUrl.protocol) ||
  apiUrl.username ||
  apiUrl.password
) {
  throw new Error('VITE_API_BASE_URL deve ser uma URL HTTP(S) sem credenciais.')
}

export const env = {
  apiBaseUrl: apiUrl.href.replace(/\/$/, ''),
  mode: import.meta.env.MODE,
  isDevelopment: import.meta.env.DEV,
}
