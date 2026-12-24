import { useEffect, useState } from 'react'
import { Download, ExternalLink, Loader2, X } from 'lucide-react'

export default function MediaLightbox({ media, onClose }) {
  const [downloading, setDownloading] = useState(false)
  const [dlError, setDlError] = useState('')

  useEffect(() => {
    if (!media) return undefined

    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'

    function handleKeyDown(e) {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', handleKeyDown)

    return () => {
      document.body.style.overflow = prevOverflow
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [media, onClose])

  if (!media) return null

  async function handleDownload() {
    setDownloading(true)
    setDlError('')
    try {
      const response = await fetch(media.url)
      if (!response.ok) throw new Error('Gagal mengambil gambar.')
      const blob = await response.blob()
      const objectUrl = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = objectUrl
      link.download = media.filename || 'bukti-inspeksi.jpg'
      document.body.appendChild(link)
      link.click()
      document.body.removeChild(link)
      setTimeout(() => URL.revokeObjectURL(objectUrl), 1500)
    } catch {
      setDlError('Unduhan langsung gagal di browser ini. Buka di tab baru untuk menyimpan.')
      window.open(media.url, '_blank', 'noopener,noreferrer')
    } finally {
      setDownloading(false)
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={media.title}
      onClick={onClose}
      className="modal-backdrop fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-3 sm:p-6"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="modal-panel flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl"
      >
        <div className="flex items-center justify-between gap-3 bg-gradient-to-r from-green-800 to-green-700 px-4 py-3 text-white sm:px-5">
          <div className="min-w-0">
            <h3 className="truncate text-sm font-bold sm:text-base">{media.title}</h3>
            {media.subtitle && (
              <p className="truncate text-xs text-green-100">{media.subtitle}</p>
            )}
          </div>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={handleDownload}
              disabled={downloading}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-white/15 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-white/25 disabled:opacity-60 sm:text-sm"
            >
              {downloading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Download className="h-4 w-4" />
              )}
              <span>{downloading ? 'Memuat...' : 'Download'}</span>
            </button>

            <a
              href={media.url}
              target="_blank"
              rel="noopener noreferrer"
              title="Buka di tab baru"
              aria-label="Buka di tab baru"
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-white/15 text-white transition hover:bg-white/25"
            >
              <ExternalLink className="h-4 w-4" />
            </a>

            <button
              type="button"
              onClick={onClose}
              title="Tutup"
              aria-label="Tutup"
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-white/15 text-white transition hover:bg-white/25"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="flex flex-1 items-center justify-center overflow-auto bg-slate-100 p-4 sm:p-6">
          {media.isSignature ? (
            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
              <img
                src={media.url}
                alt={media.title}
                className="max-h-[55vh] max-w-full object-contain"
              />
            </div>
          ) : (
            <img
              src={media.url}
              alt={media.title}
              className="max-h-[70vh] w-auto max-w-full rounded-xl bg-white object-contain shadow-sm"
            />
          )}
        </div>

        {dlError && (
          <div className="border-t border-amber-200 bg-amber-50 px-4 py-2 text-xs text-amber-800">
            {dlError}
          </div>
        )}
      </div>
    </div>
  )
}