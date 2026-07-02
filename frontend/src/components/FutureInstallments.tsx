import { Transacao } from '../api'
import { formatBRL, parseBRL } from '../utils/currency'
import './FutureInstallments.css'

interface Props {
  transactions: Transacao[]
}

export default function FutureInstallments({ transactions }: Props) {
  if (transactions.length === 0) {
    return <p className="futuras-empty">Nenhuma parcela futura identificada nesta fatura.</p>
  }

  return (
    <div className="futuras-table-wrap">
      <table className="futuras-table">
        <thead>
          <tr>
            <th>Data original</th>
            <th>Estabelecimento</th>
            <th>Parcela</th>
            <th className="tx-th--right">Valor</th>
          </tr>
        </thead>
        <tbody>
          {transactions.map((t, i) => (
            <tr key={`${t.data}-${t.estabelecimento}-${i}`}>
              <td className="mono">{t.data}</td>
              <td>{t.estabelecimento}</td>
              <td className="mono">{t.parcela || '—'}</td>
              <td className="mono tx-th--right">{formatBRL(parseBRL(t.valor))}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
