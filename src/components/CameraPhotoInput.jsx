import { useEffect, useRef, useState } from 'react'
import { Camera, RefreshCw } from 'lucide-react'

function formatUkuran(bytes) {
  if (!bytes && bytes !== 0) return ''
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

export default function CameraPhotoInput({ file, onChange, error }) {
  const inputRef = useRef(null)
  const [previewUrl, setPreviewUrl] = useState('')

  // Buat & bersihkan object URL pratinjau
  useEffect(() => {
    if (!file) {
      setPreviewUrl('')
      return
    }
    const url = URL.createObjectURL(file)
    setPreviewUrl(url)
    return () => URL.revokeObjectURL(url)
  }, [file])

  function handleFileChange(event) {
    const selected = event.target.files?.[0] || null
    if (onChange) onChange(selected)
    // Reset value agar bisa memilih ulang file yang sama
    event.target.value = ''
  }

  function openCamera() {
    inputRef.current?.click()
  }

  return (
    <div className="space-y-2">
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={handleFileChange}
      />

      {previewUrl ? (
        <div className="space-y-2">
          <img
            src={previewUrl}
            alt="Pratinjau foto"
            className="max-h-64 w-full rounded-lg border border-slate-200 bg-slate-50 object-contain"
          />
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs text-slate-500">
              Ukuran: {formatUkuran(file?.size)}
            </span>
            <button
              type="button"
              onClick={openCamera}
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
            >
              <RefreshCw className="h-4 w-4" />
              Foto Ulang
            </button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          onClick={openCamera}
          className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-lg bg-green-600 px-4 text-sm font-semibold text-white transition hover:bg-green-700"
        >
          <Camera className="h-5 w-5" />
          Ambil Foto
        </button>
      )}

      {error && <p className="text-sm text-red-600">{error}</p>}
    </div>
  )
}