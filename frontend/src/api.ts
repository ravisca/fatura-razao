export type Secao = 'compras_saques' | 'pagamento' | 'produtos_servicos' | 'parceladas_futuras'

export interface Transacao {
  cartao: string
  data: string
  estabelecimento: string
  parcela: string
  categoria_cidade: string
  valor: string
  secao: Secao
}

export interface FaturaResult {
  vencimento: string
  titular: string
  cardholders: string[]
  totals_por_cartao: Record<string, number>
  total_geral: number
  transactions_atual: Transacao[]
  transactions_futuras: Transacao[]
  csv_atual: string
  csv_futuras: string
}

export class ApiError extends Error {}

async function postForm<T>(url: string, form: FormData): Promise<T> {
  let response: Response
  try {
    response = await fetch(url, { method: 'POST', body: form })
  } catch {
    throw new ApiError('Não foi possível conectar ao servidor. Verifique sua conexão e tente novamente.')
  }

  if (!response.ok) {
    let detail = 'Não foi possível processar o(s) arquivo(s) enviado(s).'
    try {
      const body = await response.json()
      if (body?.detail) detail = body.detail
    } catch {
      // resposta sem corpo JSON, mantém mensagem padrão
    }
    throw new ApiError(detail)
  }

  return (await response.json()) as T
}

export async function parseFatura(file: File): Promise<FaturaResult> {
  const form = new FormData()
  form.append('file', file)
  return postForm<FaturaResult>('/api/parse', form)
}

// ---- Conciliação ----

export interface FaturaLancamento {
  cartao: string
  data: string
  estabelecimento: string
  parcela: string
  categoria_cidade: string
  valor: number
}

export interface AppLancamento {
  descricao: string
  valor: number
  data: string
  categoria: string
  cartao: string
  parcela: string
  observacoes: string
}

export interface Match {
  confianca: 'alta' | 'media' | 'baixa'
  valor: number
  fatura: FaturaLancamento
  app: AppLancamento
}

export interface ReconcileResult {
  vencimento: string
  cardholders: string[]
  conciliados: Match[]
  so_fatura: FaturaLancamento[]
  so_app: AppLancamento[]
  resumo: {
    total_fatura_despesas: number
    total_app: number
    qtd_conciliados: number
    valor_conciliado: number
    qtd_so_fatura: number
    valor_so_fatura: number
    so_fatura_por_cartao: Record<string, number>
    qtd_so_app: number
    valor_so_app: number
  }
  csv_conciliados: string
  csv_so_fatura: string
  csv_so_app: string
}

export async function reconcile(faturaPdf: File, appCsv: File): Promise<ReconcileResult> {
  const form = new FormData()
  form.append('fatura', faturaPdf)
  form.append('app_csv', appCsv)
  return postForm<ReconcileResult>('/api/reconcile', form)
}
