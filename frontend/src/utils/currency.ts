/** Converte string pt-BR ("1.234,56" ou "-7.226,47") para number. */
export function parseBRL(value: string): number {
  const normalized = value.replace(/\./g, '').replace(',', '.')
  const n = Number(normalized)
  return Number.isFinite(n) ? n : 0
}

/** Formata number como moeda BRL: R$ 1.234,56 */
export function formatBRL(value: number): string {
  return value.toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })
}

/** Converte data "DD/MM" em número ordenável dentro do mesmo ano-calendário da fatura. */
export function dateSortKey(ddmm: string): number {
  const [d, m] = ddmm.split('/').map(Number)
  if (!d || !m) return 0
  return m * 100 + d
}
