import { DragEvent, useCallback, useRef, useState } from 'react'
import './UploadView.css'

interface Props {
  isLoading: boolean
  errorMessage: string | null
  onFileSelected: (file: File) => void
  onSwitchMode?: () => void
}

export default function UploadView({ isLoading, errorMessage, onFileSelected, onSwitchMode }: Props) {
  const [isDragging, setIsDragging] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)

  const handleFiles = useCallback(
    (files: FileList | null) => {
      const file = files?.[0]
      if (file) onFileSelected(file)
    },
    [onFileSelected],
  )

  const onDrop = useCallback(
    (e: DragEvent<HTMLDivElement>) => {
      e.preventDefault()
      setIsDragging(false)
      if (isLoading) return
      handleFiles(e.dataTransfer.files)
    },
    [handleFiles, isLoading],
  )

  return (
    <div className="upload-page">
      <header className="upload-page__mast">
        <span className="upload-page__mast-mark">§</span>
        <span className="upload-page__mast-word">RAZÃO</span>
      </header>

      <main className="upload-card">
        <p className="upload-card__eyebrow">Leitor de faturas · cartão Itaú</p>
        <h1 className="upload-card__title">
          Sua fatura,
          <br />
          <em>lançamento por lançamento.</em>
        </h1>
        <p className="upload-card__lede">
          Envie o PDF da fatura e receba, em segundos, todos os lançamentos separados por
          titular do cartão — prontos para conferir e exportar em CSV.
        </p>

        <div
          className={`dropzone ${isDragging ? 'dropzone--active' : ''} ${isLoading ? 'dropzone--busy' : ''}`}
          onDragOver={(e) => {
            e.preventDefault()
            if (!isLoading) setIsDragging(true)
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={onDrop}
          role="button"
          tabIndex={0}
          aria-disabled={isLoading}
          onKeyDown={(e) => {
            if ((e.key === 'Enter' || e.key === ' ') && !isLoading) inputRef.current?.click()
          }}
        >
          <span className="dropzone__corner dropzone__corner--tl" />
          <span className="dropzone__corner dropzone__corner--tr" />
          <span className="dropzone__corner dropzone__corner--bl" />
          <span className="dropzone__corner dropzone__corner--br" />

          <input
            ref={inputRef}
            type="file"
            accept="application/pdf"
            className="dropzone__input"
            onChange={(e) => handleFiles(e.target.files)}
            disabled={isLoading}
            tabIndex={-1}
          />

          {isLoading ? (
            <div className="dropzone__state">
              <span className="dropzone__spinner" aria-hidden="true" />
              <span className="dropzone__state-title">Lendo lançamento a lançamento…</span>
              <span className="dropzone__state-sub">Isso leva só alguns segundos.</span>
            </div>
          ) : (
            <div className="dropzone__state">
              <span className="dropzone__icon" aria-hidden="true">
                <svg width="34" height="34" viewBox="0 0 24 24" fill="none">
                  <path
                    d="M12 3v12m0-12 4.5 4.5M12 3 7.5 7.5M4 16.5V19a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2.5"
                    stroke="currentColor"
                    strokeWidth="1.6"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </span>
              <span className="dropzone__state-title">Arraste o PDF da fatura aqui</span>
              <span className="dropzone__state-sub">ou clique para escolher o arquivo</span>
            </div>
          )}
        </div>

        {errorMessage && (
          <div className="upload-card__error" role="alert">
            <strong>Não deu certo.</strong> {errorMessage}
          </div>
        )}

        <p className="upload-card__footnote">
          Nada é salvo no servidor — o PDF é processado em memória e descartado assim que a
          resposta é enviada.
        </p>

        {onSwitchMode && (
          <button type="button" className="upload-card__switch" onClick={onSwitchMode}>
            Conferir a fatura contra meu controlador de gastos →
          </button>
        )}
      </main>
    </div>
  )
}
