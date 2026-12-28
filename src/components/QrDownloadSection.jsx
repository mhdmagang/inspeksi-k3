import { useEffect, useMemo, useRef, useState } from 'react'
import QRCode from 'qrcode'
import { AlertTriangle, Download, Loader2, QrCode, Search } from 'lucide-react'
import CustomSelect from './CustomSelect'
import { ALL_KATEGORI_KEYS, KATEGORI_LABEL, getEquipmentConfig, getFrekuensiLabel } from '../lib/helpers'
import {
  defaultBuildQrUrl,
  downloadQrSelection,
  downloadSingleQrPng,
} from '../lib/qrDownload'

function QrThumb({ value }) {
  const canvasRef = useRef(null)

  useEffect(() => {
    let active = true
    const el = canvasRef.current
    if (!el || !value) return undefined

    QRCode.toCanvas(
      el,
      value,
      {
        width: 96,
        margin: 1,
        errorCorrectionLevel: 'M',
        color: { dark: '#0F172A', light: '#FFFFFF' },
      },
      () => {
        if (!active) return
      }
    )

    return () => {
      active = false
    }
  }, [value])

  return (
    <canvas
      ref={canvasRef}
      width={96}
      height={96}
      className="h-20 w-20 shrink-0 rounded-lg border border-slate-200 bg-white p-0.5"
    />
  )
}

export default function QrDownloadSection({
  assets = [],
  getQrUrl = defaultBuildQrUrl,
}) {
  const [selectedKategori, setSelectedKategori] = useState('semua')
  const [searchText, setSearchText] = useState('')
  const [selectedIds, setSelectedIds] = useState(() => new Set())
  const [downloading, setDownloading] = useState(false)
  const [progress, setProgress] = useState({ done: 0, total: 0 })
  const [singleLoadingId, setSingleLoadingId] = useState(null)
  const [errorMsg, setErrorMsg] = useState('')
  const selectAllRef = useRef(null)

  const categoryOptions = useMemo(() => {
    const keys = new Set(ALL_KATEGORI_KEYS)
    const counts = {}
    assets.forEach((a) => {
      if (a.kategori) {
        keys.add(a.kategori)
        counts[a.kategori] = (counts[a.kategori] || 0) + 1
      }
    })
    return [
      { value: 'semua', label: `Semua Alat (${assets.length})` },
      ...Array.from(keys).map((key) => ({
        value: key,
        label: `${KATEGORI_LABEL[key] || key} (${counts[key] || 0})`,
      })),
    ]
  }, [assets])

  const filteredAssets = useMemo(() => {
    const q = searchText.trim().toLowerCase()
    return assets.filter((a) => {
      if (selectedKategori !== 'semua' && a.kategori !== selectedKategori) return false
      if (!q) return true
      const katLabel = (KATEGORI_LABEL[a.kategori] || a.kategori || '').toLowerCase()
      return (
        String(a.kode_alat || '').toLowerCase().includes(q) ||
        String(a.nama_alat || '').toLowerCase().includes(q) ||
        String(a.lokasi || '').toLowerCase().includes(q) ||
        katLabel.includes(q)
      )
    })
  }, [assets, selectedKategori, searchText])

  const selectedAssets = useMemo(
    () => assets.filter((a) => selectedIds.has(a.id)),
    [assets, selectedIds]
  )

  const allFilteredSelected =
    filteredAssets.length > 0 && filteredAssets.every((a) => selectedIds.has(a.id))
  const someFilteredSelected =
    filteredAssets.some((a) => selectedIds.has(a.id)) && !allFilteredSelected

  useEffect(() => {
    if (selectAllRef.current) {
      selectAllRef.current.indeterminate = someFilteredSelected
    }
  }, [someFilteredSelected])

  function toggleOne(id) {
    setSelectedIds((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  function toggleSelectAllFiltered() {
    setSelectedIds((prev) => {
      const next = new Set(prev)
      if (allFilteredSelected) {
        filteredAssets.forEach((a) => next.delete(a.id))
      } else {
        filteredAssets.forEach((a) => next.add(a.id))
      }
      return next
    })
  }

  async function handleDownloadSelected() {
    if (selectedAssets.length === 0) return
    setErrorMsg('')
    setDownloading(true)
    setProgress({ done: 0, total: selectedAssets.length })
    try {
      await downloadQrSelection(selectedAssets, {
        getQrUrl,
        onProgress: (done, total) => setProgress({ done, total }),
      })
    } catch (err) {
      setErrorMsg(err?.message || 'Gagal menyiapkan file QR.')
    } finally {
      setDownloading(false)
      setProgress({ done: 0, total: 0 })
    }
  }

  async function handleDownloadOne(e, asset) {
    e.stopPropagation()
    setErrorMsg('')
    setSingleLoadingId(asset.id)
    try {
      await downloadSingleQrPng(asset, { getQrUrl })
    } catch (err) {
      setErrorMsg(err?.message || `Gagal mengunduh QR ${asset.kode_alat}.`)
    } finally {
      setSingleLoadingId(null)
    }
  }

  const downloadLabel = downloading
    ? progress.total > 1
      ? `Menyiapkan ${progress.done}/${progress.total}...`
      : 'Menyiapkan QR...'
    : selectedAssets.length === 1
      ? 'Download QR Alat (1 • PNG)'
      : selectedAssets.length > 1
        ? `Download QR Alat (${selectedAssets.length} • ZIP)`
        : 'Download QR Alat (0)'

  return (
    <section className="space-y-4">
      {/* Toolbar Filter & Tombol Download QR */}
      <div className="relative z-20 rounded-2xl border border-green-100 bg-white p-4 shadow-sm">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-start gap-2.5">
            <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-green-50 text-green-700">
              <QrCode className="h-5 w-5" />
            </span>
            <div>
              <h2 className="text-sm font-bold text-slate-900 sm:text-base">
                Cetak &amp; Download Stiker QR Alat
              </h2>
              <p className="text-[11px] text-slate-500 sm:text-xs">
                Pilih 1 alat untuk unduh <strong>PNG</strong>, atau lebih dari 1 untuk unduh sekaligus dalam <strong>ZIP</strong>
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={selectedAssets.length === 0 || downloading}
            onClick={handleDownloadSelected}
            className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-green-700 to-emerald-700 px-4 py-2 text-xs font-semibold text-white shadow-sm shadow-green-900/15 transition hover:from-green-800 hover:to-emerald-800 active:scale-95 disabled:cursor-not-allowed disabled:opacity-50 sm:text-sm"
          >
            {downloading ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Download className="h-4 w-4" />
            )}
            <span>{downloadLabel}</span>
          </button>
        </div>

        <div className="mt-3 grid grid-cols-1 gap-2.5 border-t border-slate-100 pt-3 sm:grid-cols-2">
          <CustomSelect
            value={selectedKategori}
            options={categoryOptions}
            onChange={setSelectedKategori}
            shape="pill"
            align="left"
            ariaLabel="Filter jenis alat QR"
            buttonClassName="min-h-10 text-xs sm:text-sm"
          />

          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              placeholder="Cari kode alat, nama, lokasi..."
              className="min-h-10 w-full rounded-xl border border-slate-200 bg-slate-50/70 py-2 pl-9 pr-3 text-xs text-slate-800 placeholder:text-slate-400 focus:border-green-500 focus:bg-white focus:outline-none sm:text-sm"
            />
          </div>
        </div>
      </div>

      {/* Bar Pilih Semua */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-white px-4 py-2.5 shadow-xs">
        <label className="inline-flex cursor-pointer items-center gap-2.5 text-xs font-semibold text-slate-700 sm:text-sm">
          <input
            ref={selectAllRef}
            type="checkbox"
            checked={allFilteredSelected}
            onChange={toggleSelectAllFiltered}
            disabled={filteredAssets.length === 0}
            className="h-4 w-4 rounded border-slate-300 text-green-700 focus:ring-green-600"
          />
          <span>Pilih Semua ({filteredAssets.length})</span>
        </label>

        <div className="flex items-center gap-3 text-xs text-slate-500">
          <span>
            <strong className="text-slate-800">{selectedAssets.length}</strong> alat dipilih
          </span>
          {selectedAssets.length > 0 && (
            <button
              type="button"
              onClick={() => setSelectedIds(new Set())}
              className="font-semibold text-green-700 hover:underline"
            >
              Reset
            </button>
          )}
        </div>
      </div>

      {errorMsg && (
        <div className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Grid Kartu QR */}
      {filteredAssets.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-200 bg-white px-4 py-12 text-center text-sm text-slate-500">
          Tidak ada alat yang cocok dengan filter saat ini.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {filteredAssets.map((asset) => {
            const checked = selectedIds.has(asset.id)
            const isSemester = getEquipmentConfig(asset.kategori)?.frekuensi === 'semester'
            const qrUrl = getQrUrl(asset)

            return (
              <div
                key={asset.id}
                onClick={() => toggleOne(asset.id)}
                className={`flex cursor-pointer items-center gap-3 rounded-2xl border p-3 transition ${
                  checked
                    ? 'border-green-500 bg-green-50/50 ring-1 ring-green-500/30'
                    : 'border-slate-200 bg-white hover:border-green-300 hover:bg-green-50/20'
                }`}
              >
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={() => toggleOne(asset.id)}
                  onClick={(e) => e.stopPropagation()}
                  aria-label={`Pilih QR ${asset.kode_alat}`}
                  className="h-4 w-4 shrink-0 rounded border-slate-300 text-green-700 focus:ring-green-600"
                />

                <QrThumb value={qrUrl} />

                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <p className="truncate text-sm font-bold text-slate-900">{asset.kode_alat}</p>
                    {isSemester && (
                      <span className="rounded-full bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800 ring-1 ring-inset ring-amber-200">
                        {getFrekuensiLabel(asset.kategori)}
                      </span>
                    )}
                  </div>
                  <p className="truncate text-xs font-medium text-green-800">
                    {KATEGORI_LABEL[asset.kategori] || asset.kategori || '-'}
                  </p>
                  <p className="truncate text-xs text-slate-600">{asset.nama_alat || '-'}</p>
                  <p className="truncate text-[11px] text-slate-500">{asset.lokasi || '-'}</p>

                  <button
                    type="button"
                    disabled={singleLoadingId === asset.id}
                    onClick={(e) => handleDownloadOne(e, asset)}
                    className="mt-1 inline-flex items-center gap-1 rounded-lg border border-green-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-green-800 transition hover:bg-green-100 disabled:opacity-60"
                  >
                    {singleLoadingId === asset.id ? (
                      <Loader2 className="h-3 w-3 animate-spin" />
                    ) : (
                      <Download className="h-3 w-3" />
                    )}
                    <span>Unduh PNG</span>
                  </button>
                </div>
              </div>
            )
          })}
        </div>
      )}
    </section>
  )
}