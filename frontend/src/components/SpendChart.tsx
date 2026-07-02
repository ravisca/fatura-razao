import { formatBRL } from '../utils/currency'
import './SpendChart.css'

interface Props {
  totals: Record<string, number>
}

const PALETTE = ['var(--green-600)', 'var(--rust)', 'var(--gold)', 'var(--green-800)', 'var(--rust-dark)']

export default function SpendChart({ totals }: Props) {
  const entries = Object.entries(totals).sort((a, b) => b[1] - a[1])
  const max = Math.max(...entries.map(([, v]) => v), 1)

  return (
    <section className="chart-card">
      <p className="chart-card__title">Gasto por titular</p>
      <div className="chart-rows">
        {entries.map(([name, value], i) => (
          <div className="chart-row" key={name}>
            <span className="chart-row__label">{name}</span>
            <div className="chart-row__track">
              <div
                className="chart-row__bar"
                style={{
                  width: `${(value / max) * 100}%`,
                  background: PALETTE[i % PALETTE.length],
                }}
              />
            </div>
            <span className="chart-row__value mono">{formatBRL(value)}</span>
          </div>
        ))}
      </div>
    </section>
  )
}
