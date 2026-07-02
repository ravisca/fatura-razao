import { useState } from 'react'
import { FaturaResult } from '../api'
import { downloadCsv } from '../utils/csvDownload'
import SummaryCards from './SummaryCards'
import SpendChart from './SpendChart'
import TransactionsTable from './TransactionsTable'
import FutureInstallments from './FutureInstallments'
import './ResultsView.css'

interface Props {
  result: FaturaResult
  onReset: () => void
}

export default function ResultsView({ result, onReset }: Props) {
  const [showFuturas, setShowFuturas] = useState(false)
  const vencTag = result.vencimento.replaceAll('/', '-')

  return (
    <div className="results-page">
      <header className="results-header">
        <div className="results-header__mast">
          <span className="upload-page__mast-mark">§</span>
          <span className="upload-page__mast-word">RAZÃO</span>
        </div>
        <button className="ghost-button" onClick={onReset}>
          ← Nova fatura
        </button>
      </header>

      <main className="results-main">
        <SummaryCards result={result} />

        <SpendChart totals={result.totals_por_cartao} />

        <div className="download-row">
          <button
            className="primary-button"
            onClick={() => downloadCsv(result.csv_atual, `fatura_${vencTag}_lancamentos.csv`)}
          >
            ⇩ Baixar CSV da fatura atual
          </button>
          <button
            className="secondary-button"
            onClick={() => downloadCsv(result.csv_futuras, `fatura_${vencTag}_proximas_parcelas.csv`)}
          >
            ⇩ Baixar CSV de parcelas futuras
          </button>
        </div>

        <TransactionsTable
          transactions={result.transactions_atual}
          cardholders={result.cardholders}
        />

        <section className="futuras-section">
          <button
            className="futuras-toggle"
            onClick={() => setShowFuturas((v) => !v)}
            aria-expanded={showFuturas}
          >
            <span>{showFuturas ? '▾' : '▸'} Próximas parcelas (preview informativo)</span>
            <span className="futuras-toggle__count mono">{result.transactions_futuras.length} itens</span>
          </button>
          {showFuturas && <FutureInstallments transactions={result.transactions_futuras} />}
        </section>
      </main>
    </div>
  )
}
