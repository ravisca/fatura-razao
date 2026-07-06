import { useMemo, useRef, useState } from 'react'
import { reconcile, ReconcileResult, ApiError, FaturaLancamento, Match } from '../api'
import { formatBRL } from '../utils/currency'
import { downloadCsv } from '../utils/csvDownload'
import './ReconcileView.css'

function numBR(n: number): string {
  return n.toFixed(2).replace('.', ',')
}

function csvLine(cells: (string | number)[]): string {
  return cells
    .map((c) => {
      const s = String(c)
      return /[";\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s
    })
    .join(';')
}

function buildSoFaturaCsv(rows: FaturaLancamento[]): string {
  const lines = [
    csvLine(['cartao', 'data', 'estabelecimento', 'parcela', 'categoria_cidade', 'valor']),
    ...rows.map((r) =>
      csvLine([r.cartao, r.data, r.estabelecimento, r.parcela, r.categoria_cidade, numBR(r.valor)]),
    ),
  ]
  return '﻿' + lines.join('\r\n') + '\r\n'
}

function buildConciliadosCsv(rows: Match[]): string {
  const lines = [
    csvLine([
      'confianca', 'valor', 'fatura_data', 'fatura_estabelecimento',
      'fatura_cartao', 'app_data', 'app_descricao', 'app_categoria',
    ]),
    ...rows.map((m) =>
      csvLine([
        m.confianca, numBR(m.valor), m.fatura.data, m.fatura.estabelecimento,
        m.fatura.cartao, m.app.data, m.app.descricao, m.app.categoria,
      ]),
    ),
  ]
  return '﻿' + lines.join('\r\n') + '\r\n'
}

interface Props {
  onSwitchMode: () => void
}

type Tab = 'so_fatura' | 'so_app' | 'conciliados'

const CONF_LABEL: Record<string, string> = {
  alta: 'data + valor',
  media: 'valor, data ~',
  baixa: 'só valor',
}

export default function ReconcileView({ onSwitchMode }: Props) {
  const [faturaPdf, setFaturaPdf] = useState<File | null>(null)
  const [appCsv, setAppCsv] = useState<File | null>(null)
  const [status, setStatus] = useState<'idle' | 'loading' | 'error'>('idle')
  const [error, setError] = useState<string | null>(null)
  const [result, setResult] = useState<ReconcileResult | null>(null)
  const [tab, setTab] = useState<Tab>('so_fatura')
  const [selectedCards, setSelectedCards] = useState<Set<string>>(new Set())

  const faturaRef = useRef<HTMLInputElement>(null)
  const appRef = useRef<HTMLInputElement>(null)

  function toggleCard(name: string) {
    setSelectedCards((prev) => {
      const next = new Set(prev)
      if (next.has(name)) next.delete(name)
      else next.add(name)
      return next
    })
  }

  // cartões derivados dos lançamentos reais (não da lista de titulares do parser,
  // que pode conter ruídos como "Lançamentos internacionais"); ordenados por nome.
  const availableCards = useMemo(() => {
    if (!result) return []
    const set = new Set<string>()
    result.so_fatura.forEach((t) => set.add(t.cartao))
    result.conciliados.forEach((m) => set.add(m.fatura.cartao))
    return [...set].sort()
  }, [result])

  const soFaturaView = useMemo(() => {
    if (!result) return []
    if (selectedCards.size === 0) return result.so_fatura
    return result.so_fatura.filter((t) => selectedCards.has(t.cartao))
  }, [result, selectedCards])

  const conciliadosView = useMemo(() => {
    if (!result) return []
    if (selectedCards.size === 0) return result.conciliados
    return result.conciliados.filter((m) => selectedCards.has(m.fatura.cartao))
  }, [result, selectedCards])

  async function run() {
    if (!faturaPdf || !appCsv) return
    setStatus('loading')
    setError(null)
    try {
      const data = await reconcile(faturaPdf, appCsv)
      setResult(data)
      setStatus('idle')
      setTab('so_fatura')
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Erro inesperado ao conciliar.')
      setStatus('error')
    }
  }

  function resetFiles() {
    setResult(null)
    setFaturaPdf(null)
    setAppCsv(null)
    setError(null)
    setStatus('idle')
    setSelectedCards(new Set())
  }

  const vencTag = result?.vencimento?.replaceAll('/', '-') ?? ''

  return (
    <div className="rec-page">
      <header className="rec-header">
        <div className="rec-header__mast">
          <span className="upload-page__mast-mark">§</span>
          <span className="upload-page__mast-word">RAZÃO</span>
          <span className="rec-header__tag">· conciliação</span>
        </div>
        <button className="ghost-button" onClick={result ? resetFiles : onSwitchMode}>
          {result ? '← Nova conciliação' : '← Voltar para leitura de fatura'}
        </button>
      </header>

      <main className="rec-main">
        {!result && (
          <section className="rec-intro">
            <h1 className="rec-intro__title">
              Sua fatura <em>versus</em> seu controlador.
            </h1>
            <p className="rec-intro__lede">
              Suba o PDF da fatura e o CSV exportado do seu app de finanças. Eu cruzo os dois
              por valor e data e mostro o que bateu, o que está na fatura mas você ainda não
              lançou, e o que está no app sem correspondência.
            </p>

            <div className="rec-drops">
              <FileSlot
                label="1 · Fatura (PDF)"
                accept="application/pdf"
                file={faturaPdf}
                inputRef={faturaRef}
                onPick={(f) => setFaturaPdf(f)}
              />
              <FileSlot
                label="2 · Extrato do app (CSV)"
                accept=".csv,text/csv"
                file={appCsv}
                inputRef={appRef}
                onPick={(f) => setAppCsv(f)}
              />
            </div>

            <button
              className="primary-button rec-run"
              disabled={!faturaPdf || !appCsv || status === 'loading'}
              onClick={run}
            >
              {status === 'loading' ? 'Conciliando…' : 'Conciliar lançamentos'}
            </button>

            {error && (
              <div className="rec-error" role="alert">
                <strong>Não deu certo.</strong> {error}
              </div>
            )}

            <p className="rec-intro__foot">
              Nada é salvo — os dois arquivos são processados em memória e descartados na resposta.
            </p>
          </section>
        )}

        {result && (
          <>
            <div className="rec-summary">
              <SummaryStat
                tone="ok"
                value={result.resumo.qtd_conciliados}
                label="conciliados"
                money={result.resumo.valor_conciliado}
              />
              <SummaryStat
                tone="warn"
                value={result.resumo.qtd_so_fatura}
                label="só na fatura"
                money={result.resumo.valor_so_fatura}
                hint="na fatura, não lançados no app"
              />
              <SummaryStat
                tone="alert"
                value={result.resumo.qtd_so_app}
                label="só no app"
                money={result.resumo.valor_so_app}
                hint="no app, sem par na fatura"
              />
            </div>

            <div className="rec-tabs">
              <button
                className={`rec-tab ${tab === 'so_fatura' ? 'rec-tab--active' : ''}`}
                onClick={() => setTab('so_fatura')}
              >
                Só na fatura ({result.resumo.qtd_so_fatura})
              </button>
              <button
                className={`rec-tab ${tab === 'so_app' ? 'rec-tab--active' : ''}`}
                onClick={() => setTab('so_app')}
              >
                Só no app ({result.resumo.qtd_so_app})
              </button>
              <button
                className={`rec-tab ${tab === 'conciliados' ? 'rec-tab--active' : ''}`}
                onClick={() => setTab('conciliados')}
              >
                Conciliados ({result.resumo.qtd_conciliados})
              </button>
            </div>

            {tab !== 'so_app' && availableCards.length > 1 && (
              <div className="rec-cardfilter">
                <span className="rec-cardfilter__label">Cartão:</span>
                <button
                  className={`rec-chip ${selectedCards.size === 0 ? 'rec-chip--active' : ''}`}
                  onClick={() => setSelectedCards(new Set())}
                >
                  Todos
                </button>
                {availableCards.map((name) => (
                  <button
                    key={name}
                    className={`rec-chip ${selectedCards.has(name) ? 'rec-chip--active' : ''}`}
                    onClick={() => toggleCard(name)}
                    aria-pressed={selectedCards.has(name)}
                  >
                    {name.split(' ')[0]}
                  </button>
                ))}
              </div>
            )}

            {tab === 'so_fatura' && (
              <Panel
                onDownload={() =>
                  downloadCsv(buildSoFaturaCsv(soFaturaView), `conciliacao_${vencTag}_so_fatura.csv`)
                }
                downloadLabel="Baixar 'só na fatura'"
              >
                {Object.keys(result.resumo.so_fatura_por_cartao).length > 0 && (
                  <p className="rec-bycard">
                    {Object.entries(result.resumo.so_fatura_por_cartao).map(([c, v]) => (
                      <span key={c} className="rec-bycard__item">
                        {c.split(' ')[0]}: <strong className="mono">{formatBRL(v)}</strong>
                      </span>
                    ))}
                  </p>
                )}
                <table className="rec-table">
                  <thead>
                    <tr>
                      <th>Cartão</th>
                      <th>Data</th>
                      <th>Estabelecimento</th>
                      <th>Parcela</th>
                      <th className="rec-th--right">Valor</th>
                    </tr>
                  </thead>
                  <tbody>
                    {soFaturaView.map((t, i) => (
                      <tr key={i}>
                        <td className="rec-td--muted">{t.cartao.split(' ')[0]}</td>
                        <td className="mono">{t.data}</td>
                        <td>{t.estabelecimento}</td>
                        <td className="mono rec-td--muted">{t.parcela || '—'}</td>
                        <td className="mono rec-td--right">{formatBRL(t.valor)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <p className="rec-count mono">{soFaturaView.length} lançamento(s)</p>
              </Panel>
            )}

            {tab === 'so_app' && (
              <Panel
                onDownload={() =>
                  downloadCsv(result.csv_so_app, `conciliacao_${vencTag}_so_app.csv`)
                }
                downloadLabel="Baixar 'só no app'"
              >
                <p className="rec-note">
                  Estes lançamentos estão no seu controlador mas não bateram com nenhuma linha da
                  fatura — geralmente duplicatas, divergência de centavos numa parcela, ou gastos
                  de outra origem. Vale revisar.
                </p>
                <table className="rec-table">
                  <thead>
                    <tr>
                      <th>Data</th>
                      <th>Descrição</th>
                      <th>Categoria</th>
                      <th className="rec-th--right">Valor</th>
                    </tr>
                  </thead>
                  <tbody>
                    {result.so_app.map((t, i) => (
                      <tr key={i}>
                        <td className="mono">{t.data}</td>
                        <td>{t.descricao}</td>
                        <td className="rec-td--muted">{t.categoria || '—'}</td>
                        <td className="mono rec-td--right">{formatBRL(t.valor)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </Panel>
            )}

            {tab === 'conciliados' && (
              <Panel
                onDownload={() =>
                  downloadCsv(buildConciliadosCsv(conciliadosView), `conciliacao_${vencTag}_conciliados.csv`)
                }
                downloadLabel="Baixar conciliados"
              >
                <table className="rec-table">
                  <thead>
                    <tr>
                      <th>Data</th>
                      <th>Fatura</th>
                      <th>App</th>
                      <th>Match</th>
                      <th className="rec-th--right">Valor</th>
                    </tr>
                  </thead>
                  <tbody>
                    {conciliadosView.map((m, i) => (
                      <tr key={i}>
                        <td className="mono">{m.fatura.data}</td>
                        <td>{m.fatura.estabelecimento}</td>
                        <td className="rec-td--muted">{m.app.descricao}</td>
                        <td>
                          <span className={`rec-badge rec-badge--${m.confianca}`}>
                            {CONF_LABEL[m.confianca]}
                          </span>
                        </td>
                        <td className="mono rec-td--right">{formatBRL(m.valor)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <p className="rec-count mono">{conciliadosView.length} lançamento(s)</p>
              </Panel>
            )}
          </>
        )}
      </main>
    </div>
  )
}

function FileSlot({
  label,
  accept,
  file,
  inputRef,
  onPick,
}: {
  label: string
  accept: string
  file: File | null
  inputRef: React.RefObject<HTMLInputElement>
  onPick: (f: File) => void
}) {
  return (
    <label className={`rec-slot ${file ? 'rec-slot--filled' : ''}`}>
      <input
        ref={inputRef}
        type="file"
        accept={accept}
        className="rec-slot__input"
        onChange={(e) => {
          const f = e.target.files?.[0]
          if (f) onPick(f)
        }}
      />
      <span className="rec-slot__label">{label}</span>
      <span className="rec-slot__file">{file ? file.name : 'clique para escolher'}</span>
    </label>
  )
}

function SummaryStat({
  tone,
  value,
  label,
  money,
  hint,
}: {
  tone: 'ok' | 'warn' | 'alert'
  value: number
  label: string
  money: number
  hint?: string
}) {
  return (
    <div className={`rec-stat rec-stat--${tone}`}>
      <span className="rec-stat__value mono">{value}</span>
      <span className="rec-stat__label">{label}</span>
      <span className="rec-stat__money mono">{formatBRL(money)}</span>
      {hint && <span className="rec-stat__hint">{hint}</span>}
    </div>
  )
}

function Panel({
  children,
  onDownload,
  downloadLabel,
}: {
  children: React.ReactNode
  onDownload: () => void
  downloadLabel: string
}) {
  return (
    <section className="rec-panel">
      <div className="rec-panel__bar">
        <button className="secondary-button" onClick={onDownload}>
          ⇩ {downloadLabel}
        </button>
      </div>
      <div className="rec-table-wrap">{children}</div>
    </section>
  )
}
