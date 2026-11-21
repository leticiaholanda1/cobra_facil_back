export const digits = (value: string) => value.replace(/\D/g, '')
export function cpfDisplay(value: string | null, masked = false) {
  if (!value) return 'Não informado'
  const cpf = digits(value)
  return masked
    ? `***.${cpf.slice(3, 6)}.${cpf.slice(6, 9)}-**`
    : cpf.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4')
}
export function phoneDisplay(value: string) {
  const phone = digits(value)
  return phone.length === 10 || phone.length === 11
    ? phone.replace(/^(\d{2})(\d{4,5})(\d{4})$/, '($1) $2-$3')
    : value || 'Não informado'
}
const moedaBr = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
})
const dataBr = new Intl.DateTimeFormat('pt-BR')

export const money = (value: string) => moedaBr.format(Number(value))
export const dateDisplay = (value: string) =>
  dataBr.format(new Date(value.length === 10 ? `${value}T12:00:00` : value))
