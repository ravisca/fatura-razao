import { FaturaResult } from '../api'
import { formatBRL } from '../utils/currency'
import './SummaryCards.css'

interface Props {
  result: FaturaResult
}

export default function SummaryCards({ result }: Props) {
  return (
    <section className="summary-grid">
      <div className="summary-card summary-card--hero">
        <p className="summary-card__label">Total da fatura · vence em {result.vencimento}</p>
        <p className="summary-card__value mono">{formatBRL(result.total_geral)}</p>
      </div>

      {result.cardholders.map((name) => (
        <div className="summary-card" key={name}>
          <p className="summary-card__label">{name}</p>
          <p className="summary-card__value summary-card__value--sm mono">
            {formatBRL(result.totals_por_cartao[name] ?? 0)}
          </p>
        </div>
      ))}
    </section>
  )
}
