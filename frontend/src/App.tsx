import { useCallback, useState } from 'react'
import { FaturaResult, parseFatura, ApiError } from './api'
import UploadView from './components/UploadView'
import ResultsView from './components/ResultsView'

type Status = 'idle' | 'loading' | 'error'

export default function App() {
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

  if (result) {
    return <ResultsView result={result} onReset={reset} />
  }

  return (
    <UploadView
      isLoading={status === 'loading'}
      errorMessage={status === 'error' ? errorMessage : null}
      onFileSelected={handleFile}
    />
  )
}
