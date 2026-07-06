import { useMemo, useState } from 'react'
import { Transacao } from '../api'
import { dateSortKey, formatBRL, parseBRL } from '../utils/currency'
import './TransactionsTable.css'

interface Props {
  transactions: Transacao[]
  cardholders: string[]
}

type SortKey = 'data' | 'valor' | null
type SortDir = 'asc' | 'desc'

const SECTION_LABEL: Record<string, string> = {
  compras_saques: 'Compra/saque',
  pagamento: 'Pagamento',
  produtos_servicos: 'Serviço',
}

export default function TransactionsTable({ transactions, cardholders }: Props) {
  const [selectedCards, setSelectedCards] = useState<Set<string>>(new Set())
  const [search, setSearch] = useState('')
  const [sortKey, setSortKey] = useState<SortKey>(null)
  const [sortDir, setSortDir] = useState<SortDir>('desc')

  function toggleCard(name: string) {
    setSelectedCards((prev) => {
      const next = new Set(prev)
      if (next.has(name)) next.delete(name)
      else next.add(name)
      return next
    })
  }

  const filtered = useMemo(() => {
    let rows = transactions
    if (selectedCards.size > 0) rows = rows.filter((t) => selectedCards.has(t.cartao))
    if (search.trim()) {
      const q = search.trim().toLowerCase()
      rows = rows.filter((t) => t.estabelecimento.toLowerCase().includes(q))
    }
    if (sortKey) {
      rows = [...rows].sort((a, b) => {
        const av = sortKey === 'data' ? dateSortKey(a.data) : parseBRL(a.valor)
        const bv = sortKey === 'data' ? dateSortKey(b.data) : parseBRL(b.valor)
        return sortDir === 'asc' ? av - bv : bv - av
      })
    }
    return rows
  }, [transactions, selectedCards, search, sortKey, sortDir])

  function toggleSort(key: Exclude<SortKey, null>) {
    if (sortKey !== key) {
      setSortKey(key)
      setSortDir('desc')
    } else {
      setSortDir((d) => (d === 'desc' ? 'asc' : 'desc'))
    }
  }

  function sortIndicator(key: Exclude<SortKey, null>) {
    if (sortKey !== key) return ''
    return sortDir === 'desc' ? ' ↓' : ' ↑'
  }

  return (
    <section className="tx-card">
      <div className="tx-toolbar">
        <div className="tx-tabs">
          <button
            className={`tx-tab ${selectedCards.size === 0 ? 'tx-tab--active' : ''}`}
            onClick={() => setSelectedCards(new Set())}
          >
            Todos
          </button>
          {cardholders.map((name) => (
            <button
              key={name}
              className={`tx-tab ${selectedCards.has(name) ? 'tx-tab--active' : ''}`}
              onClick={() => toggleCard(name)}
              aria-pressed={selectedCards.has(name)}
            >
              {name}
            </button>
          ))}
        </div>
        <input
          className="tx-search"
          type="search"
          placeholder="Buscar estabelecimento…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

      <div className="tx-table-wrap">
        <table className="tx-table">
          <thead>
            <tr>
              <th>Cartão</th>
              <th className="tx-th--sortable" onClick={() => toggleSort('data')}>
                Data{sortIndicator('data')}
              </th>
              <th>Estabelecimento</th>
              <th>Parcela</th>
              <th>Categoria / Cidade</th>
              <th className="tx-th--sortable tx-th--right" onClick={() => toggleSort('valor')}>
                Valor{sortIndicator('valor')}
              </th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((t, i) => {
              const value = parseBRL(t.valor)
              return (
                <tr key={`${t.cartao}-${t.data}-${t.estabelecimento}-${i}`}>
                  <td className="tx-td--card">{t.cartao}</td>
                  <td className="mono">{t.data}</td>
                  <td>
                    {t.estabelecimento}
                    {t.secao !== 'compras_saques' && (
                      <span className="tx-badge">{SECTION_LABEL[t.secao]}</span>
                    )}
                  </td>
                  <td className="mono tx-td--muted">{t.parcela || '—'}</td>
                  <td className="tx-td--muted">{t.categoria_cidade || '—'}</td>
                  <td className={`mono tx-td--right ${value < 0 ? 'tx-td--negative' : ''}`}>
                    {formatBRL(value)}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
        {filtered.length === 0 && (
          <p className="tx-empty">Nenhum lançamento encontrado com esse filtro.</p>
        )}
      </div>

      <p className="tx-count mono">{filtered.length} lançamento(s)</p>
    </section>
  )
}
