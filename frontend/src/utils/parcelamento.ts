export function parseCentavos(value: string) {
  const normalized = value.trim().replace(',', '.')
  if (!/^\d{1,12}(?:\.\d{1,2})?$/.test(normalized)) return null
  const [whole, fraction = ''] = normalized.split('.')
  return Number(whole) * 100 + Number(fraction.padEnd(2, '0'))
}

export function decimal(centavos: number) {
  return `${Math.floor(centavos / 100)}.${String(centavos % 100).padStart(2, '0')}`
}
