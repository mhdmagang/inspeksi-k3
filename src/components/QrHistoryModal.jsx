import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  ExternalLink,
  History,
  Image as ImageIcon,
  Loader2,
  MapPin,
  PenLine,
  User,
  X,
} from 'lucide-react'
import { supabase } from '../lib/supabase'
import {
  KATEGORI_LABEL,
  formatTanggalID,
  getEquipmentConfig,
  getFrekuensiLabel,
  isNegativeAnswer,
} from '../lib/helpers'
import { getEffectiveInspectionDate } from '../lib/inspectionTracking'

const SKIP_LEGACY_KEYS = new Set([
  '_jenis',
  'tanggal_pengecekan',
  'frekuensi',
  'tanda_tangan_url',
  'tipe_kotak',
  'items',
  'kadaluarsa',
  'isian_tambahan',
  'ttd',
  'tanda_tangan',
  'signature',
  'foto',
  'photo',
])

function formatCheckKey(key) {
  return String(key || '')
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase())
}

function parseHasilCek(hasilCek, effDate, catConfig = null) {
  if (!hasilCek || typeof hasilCek !== 'object' || Array.isArray(hasilCek)) {
    return { entries: [], ttdUrl: '', tipeKotak: '' }
  }

  const ttdUrl =
    typeof hasilCek.tanda_tangan_url === 'string' ? hasilCek.tanda_tangan_url : ''
  const tipeKotak =
    typeof hasilCek.tipe_kotak === 'string' ? hasilCek.tipe_kotak : ''

  const entries = []

  // 1. Daftar item checklist (APAR, Hydrant, kategori dinamis, & P3K)
  if (hasilCek.items && typeof hasilCek.items === 'object' && !Array.isArray(hasilCek.items)) {
    for (const [k, val] of Object.entries(hasilCek.items)) {
      if (val && typeof val === 'object' && 'aktual' in val && 'standar' in val) {
        const isWarning = Number(val.aktual) < Number(val.standar)
        entries.push({
          key: `item-${k}`,
          label: k,
          value: `${val.aktual} / ${val.standar}`,
          isWarning,
        })
      } else if (val !== null && val !== undefined && val !== '') {
        const strVal = String(val)
        entries.push({
          key: `item-${k}`,
          label: k,
          value: strVal,
          isWarning: Boolean(
            (catConfig?.negativeValue && strVal === catConfig.negativeValue) ||
              isNegativeAnswer(strVal)
          ),
        })
      }
    }
  }

  // 2. Isian tambahan (teks, angka vs standar, & kalender kedaluwarsa)
  if (hasilCek.isian_tambahan && typeof hasilCek.isian_tambahan === 'object') {
    for (const [k, val] of Object.entries(hasilCek.isian_tambahan)) {
      if (val && typeof val === 'object') {
        const rawVal = val.value
        if (rawVal === null || rawVal === undefined || String(rawVal).trim() === '') continue

        const label = String(val.label || formatCheckKey(k)).replace(/:\s*$/, '').trim()
        const type = String(val.type || 'text').toLowerCase()

        if (type === 'number') {
          const aktual = Number(rawVal)
          const unit = val.unit ? ` ${String(val.unit).trim()}` : ''
          const hasStandar =
            val.standar !== null &&
            val.standar !== undefined &&
            val.standar !== '' &&
            Number.isFinite(Number(val.standar))
          const std = hasStandar ? Number(val.standar) : null
          const isWarning = Boolean(std !== null && Number.isFinite(aktual) && aktual < std)

          entries.push({
            key: `extra-${k}`,
            label,
            value:
              std !== null && Number.isFinite(aktual)
                ? `${aktual} / ${std}${unit}`
                : `${Number.isFinite(aktual) ? aktual : String(rawVal).trim()}${unit}`,
            isWarning,
          })
        } else if (type === 'date') {
          const dateStr = String(rawVal).slice(0, 10)
          const isValidDate = /^\d{4}-\d{2}-\d{2}$/.test(dateStr)
          entries.push({
            key: `extra-${k}`,
            label,
            value: isValidDate ? formatTanggalID(dateStr) : String(rawVal).trim(),
            isWarning: Boolean(val.isExpiry && isValidDate && effDate && dateStr < effDate),
          })
        } else {
          entries.push({
            key: `extra-${k}`,
            label,
            value: String(rawVal).trim(),
            isWarning: false,
          })
        }
      } else if (val !== null && val !== undefined && String(val).trim() !== '') {
        entries.push({
          key: `extra-${k}`,
          label: formatCheckKey(k),
          value: String(val).trim(),
          isWarning: false,
        })
      }
    }
  }

  // 3. Tanggal kedaluwarsa cairan P3K
  if (hasilCek.kadaluarsa && typeof hasilCek.kadaluarsa === 'object') {
    for (const [k, val] of Object.entries(hasilCek.kadaluarsa)) {
      if (!val) continue
      const dateStr = String(val).slice(0, 10)
      entries.push({
        key: `exp-${k}`,
        label: `Exp. ${k}`,
        value: formatTanggalID(dateStr),
        isWarning: Boolean(effDate && dateStr < effDate),
      })
    }
  }

  // 4. Fallback untuk format riwayat lama (flat key-value)
  if (entries.length === 0) {
    for (const [k, val] of Object.entries(hasilCek)) {
      if (SKIP_LEGACY_KEYS.has(String(k).toLowerCase())) continue
      if (val === null || val === undefined || val === '' || typeof val === 'object') continue
      if (typeof val === 'string' && val.startsWith('data:image')) continue
      const strVal = String(val)
      entries.push({
        key: `legacy-${k}`,
        label: formatCheckKey(k),
        value: strVal,
        isWarning: Boolean(
          (catConfig?.negativeValue && strVal === catConfig.negativeValue) ||
            isNegativeAnswer(strVal)
        ),
      })
    }
  }

  return { entries, ttdUrl, tipeKotak }
}

function getStatusBadge(status) {
  const lower = String(status || '').toLowerCase()
  if (lower === 'laik') {
    return {
      cls: 'bg-emerald-100 text-emerald-800 border-emerald-200',
      Icon: CheckCircle2,
    }
  }
  if (lower.includes('perbaikan') || lower.includes('tidak laik')) {
    return {
      cls: 'bg-rose-100 text-rose-700 border-rose-200',
      Icon: AlertTriangle,
    }
  }
  return {
    cls: 'bg-slate-100 text-slate-600 border-slate-200',
    Icon: Clock,
  }
}

export default function QrHistoryModal({
  isOpen,
  asset,
  labelMap,
  configMap,
  onClose,
  onInspectAsset,
}) {
  const [rows, setRows] = useState([])
  const [loading, setLoading] = useState(false)
  const [errorMsg, setErrorMsg] = useState('')
  const [expandedId, setExpandedId] = useState(null)

  useEffect(() => {
    if (!isOpen || !asset?.id) return undefined
    let active = true

    async function fetchHistory() {
      setLoading(true)
      setErrorMsg('')
      setExpandedId(null)

      const { data, error } = await supabase
        .from('inspections')
        .select(
          'id, asset_id, tanggal_inspeksi, inspector_name, status_hasil, hasil_cek, catatan, foto_url'
        )
        .eq('asset_id', asset.id)
        .order('tanggal_inspeksi', { ascending: false })
        .limit(50)

      if (!active) return
      if (error) {
        setErrorMsg(`Gagal memuat riwayat: ${error.message}`)
        setRows([])
      } else {
        const sorted = [...(data || [])].sort((a, b) => {
          const dA = getEffectiveInspectionDate(a)
          const dB = getEffectiveInspectionDate(b)
          if (dB !== dA) return dB.localeCompare(dA)
          return String(b.tanggal_inspeksi || '').localeCompare(String(a.tanggal_inspeksi || ''))
        })
        setRows(sorted)
      }
      setLoading(false)
    }

    fetchHistory()
    return () => {
      active = false
    }
  }, [isOpen, asset?.id])

  if (!isOpen || !asset) return null

  const katLabel =
    labelMap?.[asset.kategori] || KATEGORI_LABEL[asset.kategori] || asset.kategori || '-'
  const catConfig = configMap?.[asset.kategori] ?? getEquipmentConfig(asset.kategori)
  const isSemester = catConfig?.frekuensi === 'semester'
  const freqLabel = catConfig?.frekuensiLabel || getFrekuensiLabel(asset.kategori)
  const latestRow = rows[0] || null
  const latestStatus = latestRow?.status_hasil || asset.status || 'Belum Diinspeksi'
  const badge = getStatusBadge(latestStatus)
  const BadgeIcon = badge.Icon

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/60 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        className="flex max-h-[90vh] w-full max-w-xl flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl sm:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-slate-100 bg-gradient-to-r from-green-50 to-emerald-50/70 px-5 py-4">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-emerald-700">
              <History className="h-3.5 w-3.5" />
              <span>Riwayat Inspeksi</span>
            </div>
            <h2 className="mt-0.5 truncate text-lg font-bold text-slate-900">
              {asset.kode_alat}
            </h2>
            <p className="truncate text-xs text-slate-600">
              {katLabel} • {asset.nama_alat || katLabel}
            </p>
            <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
              <span className="inline-flex items-center gap-1 text-[11px] text-slate-500">
                <MapPin className="h-3 w-3 shrink-0" />
                {asset.lokasi || '-'}
              </span>
              {isSemester && (
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-800 ring-1 ring-inset ring-amber-200">
                  <CalendarClock className="h-3 w-3" />
                  {freqLabel}
                </span>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup riwayat"
            className="rounded-xl p-1.5 text-slate-400 transition hover:bg-white hover:text-slate-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Ringkasan Status Terakhir */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-5 py-3 text-xs">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 font-bold ${badge.cls}`}
          >
            <BadgeIcon className="h-3.5 w-3.5" />
            {latestStatus}
          </span>
          <span className="text-slate-500">
            Total tercatat: <strong className="text-slate-800">{rows.length}</strong> inspeksi
          </span>
        </div>

        {/* Isi Daftar Riwayat */}
        <div className="flex-1 space-y-2.5 overflow-y-auto px-5 py-4">
          {loading ? (
            <div className="flex items-center justify-center gap-2 py-12 text-sm text-slate-500">
              <Loader2 className="h-4 w-4 animate-spin text-emerald-600" />
              <span>Memuat riwayat inspeksi...</span>
            </div>
          ) : errorMsg ? (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-700">
              {errorMsg}
            </div>
          ) : rows.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-200 px-4 py-10 text-center">
              <History className="mx-auto mb-2 h-7 w-7 text-slate-300" />
              <p className="text-sm font-semibold text-slate-700">Belum ada riwayat inspeksi</p>
              <p className="mt-1 text-xs text-slate-500">
                Alat ini belum pernah tercatat diinspeksi sebelumnya.
              </p>
            </div>
          ) : (
            rows.map((row) => {
              const effDate = getEffectiveInspectionDate(row)
              const rowBadge = getStatusBadge(row.status_hasil)
              const RowIcon = rowBadge.Icon
              const { entries, ttdUrl, tipeKotak } = parseHasilCek(
                row.hasil_cek,
                effDate,
                catConfig
              )
              const isExpanded = expandedId === row.id

              return (
                <div
                  key={row.id}
                  className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-xs"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <p className="text-xs font-bold text-slate-900 sm:text-sm">
                          {effDate ? formatTanggalID(effDate) : '-'}
                        </p>
                        {tipeKotak && (
                          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-700">
                            Tipe {tipeKotak}
                          </span>
                        )}
                      </div>
                      <p className="inline-flex items-center gap-1 text-[11px] text-slate-500">
                        <User className="h-3 w-3 shrink-0" />
                        <span>{row.inspector_name || 'Inspektor tidak tercatat'}</span>
                      </p>
                    </div>
                    <span
                      className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold ${rowBadge.cls}`}
                    >
                      <RowIcon className="h-3 w-3" />
                      {row.status_hasil || '-'}
                    </span>
                  </div>

                  {row.catatan && (
                    <p className="mt-2 rounded-lg bg-slate-50 px-2.5 py-2 text-xs text-slate-700">
                      {row.catatan}
                    </p>
                  )}

                  {(entries.length > 0 || row.foto_url || ttdUrl) && (
                    <div className="mt-2.5 flex flex-wrap items-center gap-3 text-[11px]">
                      {entries.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setExpandedId(isExpanded ? null : row.id)}
                          className="font-semibold text-emerald-700 hover:underline"
                        >
                          {isExpanded
                            ? 'Sembunyikan detail cek'
                            : `Lihat detail cek (${entries.length} poin)`}
                        </button>
                      )}

                      {row.foto_url && (
                        <a
                          href={row.foto_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 font-medium text-slate-600 hover:text-emerald-700 hover:underline"
                        >
                          <ImageIcon className="h-3.5 w-3.5" />
                          <span>Foto Bukti</span>
                        </a>
                      )}

                      {ttdUrl && (
                        <a
                          href={ttdUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 font-medium text-slate-600 hover:text-emerald-700 hover:underline"
                        >
                          <PenLine className="h-3.5 w-3.5" />
                          <span>Tanda Tangan</span>
                        </a>
                      )}
                    </div>
                  )}

                  {isExpanded && entries.length > 0 && (
                    <div className="mt-2 grid grid-cols-1 gap-1.5 rounded-lg border border-slate-100 bg-slate-50/70 p-2.5 sm:grid-cols-2">
                      {entries.map((item) => (
                        <div
                          key={item.key}
                          className="flex items-start justify-between gap-2 text-[11px]"
                        >
                          <span className="text-slate-500">{item.label}</span>
                          <span
                            className={`shrink-0 text-right font-semibold ${
                              item.isWarning ? 'text-rose-700' : 'text-slate-800'
                            }`}
                          >
                            {item.value}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )
            })
          )}
        </div>

        {/* Footer Aksi */}
        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-100 bg-slate-50/70 px-5 py-3.5">
          <Link
            to={`/alat/${encodeURIComponent(asset.kode_alat)}`}
            onClick={onClose}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-100"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            <span>Halaman Detail</span>
          </Link>

          {typeof onInspectAsset === 'function' && (
            <button
              type="button"
              onClick={() => {
                onInspectAsset(asset)
                onClose()
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 px-4 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-emerald-800"
            >
              <ClipboardCheck className="h-3.5 w-3.5" />
              <span>Isi Inspeksi Alat Ini</span>
            </button>
          )}
        </div>
      </div>
    </div>
  )
}