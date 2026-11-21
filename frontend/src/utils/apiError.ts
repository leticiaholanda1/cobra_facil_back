import axios from 'axios'

export function apiError(error: unknown): string {
  if (!axios.isAxiosError<{ detail?: unknown }>(error))
    return 'Não foi possível concluir a operação. Tente novamente.'
  if (error.response?.status === 404) return 'Registro não encontrado.'
  if (error.response?.status === 401)
    return 'Sua sessão expirou. Entre novamente.'
  if (error.response?.status === 403)
    return 'Acesso negado ou verificação de segurança recusada. Atualize a página e tente novamente.'
  const detail = error.response?.data?.detail
  return typeof detail === 'string'
    ? detail
    : error.response
      ? 'Não foi possível concluir a operação. Tente novamente.'
      : error.message
}
function validationMessages(value: unknown): string[] {
  if (Array.isArray(value)) return value.flatMap(validationMessages)
  if (value && typeof value === 'object')
    return Object.values(value).flatMap(validationMessages)
  return typeof value === 'string' ? [value] : []
}

export function validationErrors(
  error: unknown,
): { name: string; errors: string[] }[] {
  if (
    !axios.isAxiosError<Record<string, unknown>>(error) ||
    error.response?.status !== 400 ||
    !error.response.data ||
    typeof error.response.data !== 'object'
  )
    return []
  return Object.entries(error.response.data).map(([name, value]) => ({
    name,
    errors: validationMessages(value),
  }))
}
