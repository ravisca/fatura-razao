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

export async function parseFatura(file: File): Promise<FaturaResult> {
  const form = new FormData()
  form.append('file', file)

  let response: Response
  try {
    response = await fetch('/api/parse', { method: 'POST', body: form })
  } catch {
    throw new ApiError('Não foi possível conectar ao servidor. Verifique sua conexão e tente novamente.')
  }

  if (!response.ok) {
    let detail = 'Não foi possível processar o arquivo enviado.'
    try {
      const body = await response.json()
      if (body?.detail) detail = body.detail
    } catch {
      // resposta sem corpo JSON, mantém mensagem padrão
    }
    throw new ApiError(detail)
  }

  return (await response.json()) as FaturaResult
}
