import { useCallback, useState } from 'react'
import { FaturaResult, parseFatura, ApiError } from './api'
import UploadView from './components/UploadView'
import ResultsView from './components/ResultsView'
import ReconcileView from './components/ReconcileView'

type Status = 'idle' | 'loading' | 'error'
type Mode = 'fatura' | 'reconcile'

export default function App() {
  const [mode, setMode] = useState<Mode>('fatura')
  const [status, setStatus] = useState<Status>('idle')
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [result, setResult] = useState<FaturaResult | null>(null)

  const handleFile = useCallback(async (file: File) => {
    setStatus('loading')
    setErrorMessage(null)
    try {
      const data = await parseFatura(file)
      setResult(data)
      setStatus('idle')
    } catch (err) {
      const message = err instanceof ApiError ? err.message : 'Erro inesperado ao processar o arquivo.'
      setErrorMessage(message)
      setStatus('error')
    }
  }, [])

  const reset = useCallback(() => {
    setResult(null)
    setStatus('idle')
    setErrorMessage(null)
  }, [])

  if (mode === 'reconcile') {
    return <ReconcileView onSwitchMode={() => setMode('fatura')} />
  }

  if (result) {
    return <ResultsView result={result} onReset={reset} />
  }

  return (
    <UploadView
      isLoading={status === 'loading'}
      errorMessage={status === 'error' ? errorMessage : null}
      onFileSelected={handleFile}
      onSwitchMode={() => setMode('reconcile')}
    />
  )
}
