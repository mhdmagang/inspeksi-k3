import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Scanner } from '@yudiel/react-qr-scanner'
import {
  AlertCircle,
  Camera,
  CheckCircle2,
  ClipboardCheck,
  ExternalLink,
  History,
  Keyboard,
  Loader2,
  RotateCcw,
  Search,
  X,
} from 'lucide-react'
import { KATEGORI_LABEL } from '../lib/helpers'
import { extractAssetCodeFromQr, findAssetByCode } from '../lib/qrParse'

function formatCameraErrorMessage(err) {
  const kind = err?.kind || ''
  const name = err?.name || ''
  const msg = String(err?.message || '')

  if (kind === 'permission-denied' || name === 'NotAllowedError') {
    return 'Izin kamera ditolak. Aktifkan izin kamera di pengaturan browser HP lalu coba lagi, atau gunakan tab Kode Manual.'
  }
  if (kind === 'no-camera' || name === 'NotFoundError') {
    return 'Kamera tidak ditemukan pada perangkat ini. Gunakan tab Kode Manual untuk mencari alat.'
  }
  if (kind === 'in-use' || name === 'NotReadableError') {
    return 'Kamera sedang digunakan aplikasi lain. Tutup aplikasi tersebut lalu coba lagi.'
  }
  if (kind === 'insecure-context' || name === 'SecurityError') {
    return 'Kamera hanya aktif di alamat HTTPS (seperti Vercel) atau localhost.'
  }
  if (kind === 'overconstrained' || name === 'OverconstrainedError') {
    return 'Kamera belakang tidak kompatibel dengan pengaturan ini. Gunakan tab Kode Manual untuk mencari alat.'
  }
  return msg || 'Kamera tidak dapat diakses. Gunakan tab Kode Manual untuk mencari atau mengetik kode alat.'
}

export default function QrScannerModal({
  isOpen,
  initialTab = 'camera',
  assets = [],
  onClose,
  onInspectAsset,
  onViewHistory,
}) {
  const [tab, setTab] = useState(initialTab) // 'camera' | 'manual'
  const [paused, setPaused] = useState(false)
  const [lookingUp, setLookingUp] = useState(false)
  const [cameraError, setCameraError] = useState('')
  const [scanError, setScanError] = useState('')
  const [matchedAsset, setMatchedAsset] = useState(null)
  const [lastRaw, setLastRaw] = useState('')
  const [manualQuery, setManualQuery] = useState('')

  useEffect(() => {
    if (!isOpen) return
    setTab(initialTab)
    setPaused(false)
    setLookingUp(false)
    setCameraError('')
    setScanError('')
    setMatchedAsset(null)
    setLastRaw('')
    setManualQuery('')
  }, [isOpen, initialTab])

  const manualMatches = useMemo(() => {
    const q = manualQuery.trim().toLowerCase()
    const list = assets || []
    if (!q) return list.slice(0, 8)
    return list
      .filter((a) => {
        const kat = (KATEGORI_LABEL[a.kategori] || a.kategori || '').toLowerCase()
        return (
          String(a.kode_alat || '').toLowerCase().includes(q) ||
          String(a.nama_alat || '').toLowerCase().includes(q) ||
          String(a.lokasi || '').toLowerCase().includes(q) ||
          kat.includes(q)
        )
      })
      .slice(0, 12)
  }, [assets, manualQuery])

  if (!isOpen) return null

  async function processRawValue(rawText) {
    const trimmed = String(rawText || '').trim()
    if (!trimmed) return

    setPaused(true)
    setScanError('')
    setMatchedAsset(null)
    setLastRaw(trimmed)
    setLookingUp(true)

    try {
      const { code, isExternalUrl } = extractAssetCodeFromQr(trimmed)
      if (!code) {
        setScanError(
          isExternalUrl
            ? 'QR ini mengarah ke URL di luar format alat K3. Pastikan QR berasal dari stiker aplikasi ini.'
            : 'Kode alat pada QR tidak terbaca.'
        )
        return
      }

      const found = await findAssetByCode(code, assets)
      if (!found) {
        setScanError(`Alat dengan kode "${code}" tidak ditemukan di database.`)
        return
      }

      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        navigator.vibrate(60)
      }
      setMatchedAsset(found)
    } catch (err) {
      setScanError(err?.message || 'Gagal memproses hasil scan QR.')
    } finally {
      setLookingUp(false)
    }
  }

  function handleCameraScan(detectedCodes) {
    if (paused || lookingUp || !Array.isArray(detectedCodes) || detectedCodes.length === 0) return
    const first = detectedCodes[0]?.rawValue
    if (first) processRawValue(first)
  }

  async function handleManualSubmit(e) {
    e.preventDefault()
    if (!manualQuery.trim()) return
    await processRawValue(manualQuery.trim())
  }

  function handleResetScan() {
    setMatchedAsset(null)
    setScanError('')
    setCameraError('')
    setLastRaw('')
    setPaused(false)
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/65 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        className="flex max-h-[92vh] w-full max-w-md flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl sm:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3.5">
          <div>
            <h2 className="text-base font-bold text-slate-900">Scan QR Alat K3</h2>
            <p className="text-[11px] text-slate-500">
              Langsung pilih untuk isi inspeksi atau lihat riwayat
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup scanner"
            className="rounded-xl p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Tab Kamera vs Kode Manual */}
        <div className="grid grid-cols-2 gap-1.5 border-b border-slate-100 bg-slate-50/70 p-2">
          <button
            type="button"
            onClick={() => {
              setTab('camera')
              handleResetScan()
            }}
            className={`inline-flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-semibold transition ${
              tab === 'camera'
                ? 'bg-emerald-700 text-white shadow-xs'
                : 'text-slate-600 hover:bg-white'
            }`}
          >
            <Camera className="h-3.5 w-3.5" />
            <span>Kamera QR</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('manual')
              setPaused(true)
              setScanError('')
            }}
            className={`inline-flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-semibold transition ${
              tab === 'manual'
                ? 'bg-emerald-700 text-white shadow-xs'
                : 'text-slate-600 hover:bg-white'
            }`}
          >
            <Keyboard className="h-3.5 w-3.5" />
            <span>Kode Manual</span>
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-4 overflow-y-auto p-4 sm:p-5">
          {/* Kartu Alat Ditemukan */}
          {matchedAsset ? (
            <div className="space-y-4 rounded-2xl border border-emerald-200 bg-emerald-50/60 p-4">
              <div className="flex items-start gap-2.5">
                <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-700" />
                <div className="min-w-0">
                  <p className="text-[11px] font-bold uppercase tracking-wide text-emerald-700">
                    Alat Terdeteksi
                  </p>
                  <p className="text-lg font-bold text-slate-900">{matchedAsset.kode_alat}</p>
                  <p className="text-xs font-medium text-slate-700">
                    {KATEGORI_LABEL[matchedAsset.kategori] || matchedAsset.kategori} •{' '}
                    {matchedAsset.nama_alat || '-'}
                  </p>
                  <p className="text-xs text-slate-500">Lokasi: {matchedAsset.lokasi || '-'}</p>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {typeof onInspectAsset === 'function' ? (
                  <button
                    type="button"
                    onClick={() => {
                      onInspectAsset(matchedAsset)
                      onClose()
                    }}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-700 px-3.5 py-2.5 text-xs font-semibold text-white shadow-sm transition hover:bg-emerald-800"
                  >
                    <ClipboardCheck className="h-4 w-4" />
                    <span>Isi Inspeksi</span>
                  </button>
                ) : (
                  <Link
                    to={`/alat/${encodeURIComponent(matchedAsset.kode_alat)}`}
                    onClick={onClose}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-700 px-3.5 py-2.5 text-xs font-semibold text-white shadow-sm transition hover:bg-emerald-800"
                  >
                    <ExternalLink className="h-4 w-4" />
                    <span>Buka Halaman Alat</span>
                  </Link>
                )}

                <button
                  type="button"
                  onClick={() => {
                    onClose()
                    if (typeof onViewHistory === 'function') onViewHistory(matchedAsset)
                  }}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-emerald-300 bg-white px-3.5 py-2.5 text-xs font-semibold text-emerald-800 transition hover:bg-emerald-100"
                >
                  <History className="h-4 w-4" />
                  <span>Lihat Riwayat</span>
                </button>
              </div>

              <button
                type="button"
                onClick={handleResetScan}
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-semibold text-slate-500 transition hover:text-slate-800"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Scan alat lain</span>
              </button>
            </div>
          ) : tab === 'camera' ? (
            <>
              {/* Area Kamera */}
              <div className="relative aspect-square w-full overflow-hidden rounded-2xl border border-slate-200 bg-slate-950">
                {!cameraError ? (
                  <Scanner
                    onScan={handleCameraScan}
                    onError={(err) => setCameraError(formatCameraErrorMessage(err))}
                    formats={['qr_code']}
                    paused={paused}
                    scanDelay={350}
                    allowMultiple={false}
                    sound={false}
                    constraints={{ facingMode: 'environment' }}
                    components={{
                      finder: true,
                      torch: true,
                      zoom: true,
                      onOff: false,
                    }}
                    styles={{
                      container: { width: '100%', height: '100%' },
                      video: { width: '100%', height: '100%', objectFit: 'cover' },
                    }}
                  />
                ) : (
                  <div className="flex h-full flex-col items-center justify-center gap-3 px-6 text-center text-white">
                    <AlertCircle className="h-8 w-8 text-amber-400" />
                    <p className="text-xs leading-relaxed text-slate-200">{cameraError}</p>
                    <button
                      type="button"
                      onClick={() => setCameraError('')}
                      className="rounded-xl bg-white/15 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-white/25"
                    >
                      Coba Buka Kamera Lagi
                    </button>
                  </div>
                )}

                {lookingUp && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-slate-950/75 text-white">
                    <Loader2 className="h-6 w-6 animate-spin text-emerald-400" />
                    <span className="text-xs font-semibold">Mencari data alat...</span>
                  </div>
                )}
              </div>

              <p className="text-center text-[11px] text-slate-500">
                Arahkan kamera ke stiker QR alat K3. Gunakan ikon senter bila area redup.
              </p>
            </>
          ) : (
            /* Tab Input Kode Manual */
            <div className="space-y-3">
              <form onSubmit={handleManualSubmit} className="flex gap-2">
                <div className="relative flex-1">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={manualQuery}
                    onChange={(e) => {
                      setManualQuery(e.target.value)
                      setScanError('')
                    }}
                    placeholder="Ketik kode alat, mis. APAR-001"
                    className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-9 pr-3 text-xs text-slate-800 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-100 sm:text-sm"
                  />
                </div>
                <button
                  type="submit"
                  disabled={lookingUp || !manualQuery.trim()}
                  className="inline-flex shrink-0 items-center justify-center rounded-xl bg-emerald-700 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-emerald-800 disabled:opacity-50"
                >
                  {lookingUp ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Cari'}
                </button>
              </form>

              {manualMatches.length > 0 && (
                <div className="space-y-1.5">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                    {manualQuery.trim() ? 'Hasil Pencarian' : 'Daftar Alat'}
                  </p>
                  <div className="max-h-64 divide-y divide-slate-100 overflow-y-auto rounded-xl border border-slate-200 bg-white">
                    {manualMatches.map((asset) => (
                      <div
                        key={asset.id}
                        className="flex items-center justify-between gap-2 px-3 py-2.5 hover:bg-emerald-50/40"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-xs font-bold text-slate-900">
                            {asset.kode_alat}
                          </p>
                          <p className="truncate text-[11px] text-slate-500">
                            {KATEGORI_LABEL[asset.kategori] || asset.kategori} •{' '}
                            {asset.lokasi || '-'}
                          </p>
                        </div>
                        <div className="flex shrink-0 items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              onClose()
                              if (typeof onViewHistory === 'function') onViewHistory(asset)
                            }}
                            className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-800 hover:bg-emerald-100"
                          >
                            <History className="h-3 w-3" />
                            <span>Riwayat</span>
                          </button>
                          {typeof onInspectAsset === 'function' ? (
                            <button
                              type="button"
                              onClick={() => {
                                onInspectAsset(asset)
                                onClose()
                              }}
                              className="rounded-lg bg-emerald-700 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-emerald-800"
                            >
                              Pilih
                            </button>
                          ) : (
                            <Link
                              to={`/alat/${encodeURIComponent(asset.kode_alat)}`}
                              onClick={onClose}
                              className="rounded-lg bg-emerald-700 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-emerald-800"
                            >
                              Buka
                            </Link>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Pesan Error Scan / Lookup */}
          {scanError && !matchedAsset && (
            <div className="space-y-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-3 text-xs text-rose-700">
              <div className="flex items-start gap-2">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <div className="min-w-0">
                  <p className="font-semibold">{scanError}</p>
                  {lastRaw && (
                    <p className="mt-0.5 break-all text-[10px] text-rose-600/80">
                      Isi QR: {lastRaw}
                    </p>
                  )}
                </div>
              </div>
              {tab === 'camera' && (
                <button
                  type="button"
                  onClick={handleResetScan}
                  className="inline-flex items-center gap-1 rounded-lg bg-white px-2.5 py-1 text-[11px] font-semibold text-rose-700 ring-1 ring-inset ring-rose-200 hover:bg-rose-100"
                >
                  <RotateCcw className="h-3 w-3" />
                  <span>Scan Ulang</span>
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}