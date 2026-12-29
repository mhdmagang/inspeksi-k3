import { useEffect, useMemo, useState } from 'react'
import { useParams, Link } from 'react-router-dom'
import { CalendarDays, ChevronDown, ChevronUp, ClipboardList } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { buildCategoryLookup, fetchEquipmentCategories } from '../lib/categoryStore'
import {
  KATEGORI_LABEL,
  formatTanggalID,
  getEquipmentConfig,
  getFrekuensiLabel,
  isNegativeAnswer,
} from '../lib/helpers'

const POSITIVE_BADGE_VALUES = new Set(['Ya', 'OK', 'Sesuai', 'Good'])

function getTodayLocal() {
  const now = new Date()
  const year = now.getFullYear()
  const month = String(now.getMonth() + 1).padStart(2, '0')
  const day = String(now.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function getBadgeAspek(nilai, eqConfig = null) {
  if (eqConfig?.positiveValue && nilai === eqConfig.positiveValue) {
    return 'bg-green-100 text-green-700'
  }
  if (eqConfig?.negativeValue && nilai === eqConfig.negativeValue) {
    return 'bg-red-100 text-red-700'
  }
  if (POSITIVE_BADGE_VALUES.has(nilai)) return 'bg-green-100 text-green-700'
  if (isNegativeAnswer(nilai)) return 'bg-red-100 text-red-700'
  return 'bg-slate-200 text-slate-700'
}

export default function DetailAlat() {
  const { kode } = useParams()
  const [asset, setAsset] = useState(null)
  const [categories, setCategories] = useState([])
  const [inspections, setInspections] = useState([])
  const [loading, setLoading] = useState(true)
  const [openId, setOpenId] = useState(null)

  const today = getTodayLocal()
  const categoryLookup = useMemo(() => buildCategoryLookup(categories), [categories])

  useEffect(() => {
    let active = true

    async function load() {
      setLoading(true)
      const [assetRes, catRes] = await Promise.all([
        supabase
          .from('assets')
          .select('*')
          .eq('kode_alat', (kode || '').toUpperCase())
          .maybeSingle(),
        fetchEquipmentCategories().catch(() => ({ rows: [], error: true })),
      ])

      if (!active) return

      const assetData = assetRes.data || null
      setAsset(assetData)
      if (!catRes?.error && Array.isArray(catRes?.rows)) {
        setCategories(catRes.rows)
      }

      if (assetData) {
        const { data: insData } = await supabase
          .from('inspections')
          .select('*')
          .eq('asset_id', assetData.id)
          .order('tanggal_inspeksi', { ascending: false })

        if (!active) return
        setInspections(insData || [])
        if (insData && insData.length > 0) setOpenId(insData[0].id)
      } else {
        setInspections([])
        setOpenId(null)
      }

      setLoading(false)
    }

    load()
    return () => {
      active = false
    }
  }, [kode])

  if (loading) {
    return <p className="p-8 text-center text-sm text-slate-500">Memuat riwayat alat...</p>
  }

  if (!asset) {
    return (
      <main className="mx-auto max-w-xl px-4 py-12 text-center">
        <h1 className="text-xl font-bold text-slate-900">Alat tidak ditemukan</h1>
        <p className="mt-2 text-sm text-slate-600">Kode "{kode}" belum terdaftar di sistem.</p>
        <Link
          to="/form"
          className="mt-4 inline-block rounded-lg bg-green-700 px-4 py-2 text-sm font-medium text-white hover:bg-green-800"
        >
          Kembali ke Form
        </Link>
      </main>
    )
  }

  const eqConfig = categoryLookup.configMap[asset.kategori] ?? getEquipmentConfig(asset.kategori)
  const katLabel =
    categoryLookup.labelMap[asset.kategori] || KATEGORI_LABEL[asset.kategori] || asset.kategori
  const freqLabel = eqConfig?.frekuensiLabel || getFrekuensiLabel(asset.kategori)
  const noteLabel = (eqConfig?.noteLabel || 'Keterangan').replace(/\s*\(opsional\)/i, '')

  const badgeStatus = (s) =>
    s === 'Laik' ? 'bg-green-100 text-green-800' : 'bg-amber-100 text-amber-800'

  return (
    <main className="mx-auto max-w-3xl space-y-6 px-4 py-8">
      <div className="rounded-2xl border border-green-100 bg-white p-6 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-xs font-semibold uppercase tracking-wide text-green-700">
                {katLabel} • {asset.kode_alat}
              </p>
              {eqConfig?.frekuensi === 'semester' && (
                <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800">
                  {freqLabel}
                </span>
              )}
            </div>
            <h1 className="mt-1 text-2xl font-bold text-slate-900">{asset.nama_alat}</h1>
            <p className="mt-1 text-sm text-slate-600">Lokasi: {asset.lokasi}</p>
            {asset.spesifikasi && (
              <p className="text-sm text-slate-500">Spesifikasi: {asset.spesifikasi}</p>
            )}
            {asset.tgl_kedaluwarsa && (
              <p className="text-sm text-slate-500">
                Kedaluwarsa: {formatTanggalID(String(asset.tgl_kedaluwarsa).slice(0, 10))}
              </p>
            )}
          </div>
          <span
            className={`rounded-full px-3 py-1 text-xs font-semibold ${badgeStatus(asset.status)}`}
          >
            {asset.status}
          </span>
        </div>

        <Link
          to="/form"
          className="mt-5 inline-flex min-h-11 items-center gap-2 rounded-lg bg-green-700 px-4 py-2 text-sm font-semibold text-white hover:bg-green-800"
        >
          <ClipboardList className="h-4 w-4" /> Isi Inspeksi Baru
        </Link>
      </div>

      <section className="space-y-3">
        <h2 className="text-lg font-bold text-slate-900">
          Riwayat Inspeksi ({inspections.length})
        </h2>

        {inspections.length === 0 ? (
          <p className="rounded-xl border border-dashed border-slate-300 bg-white p-6 text-center text-sm text-slate-500">
            Belum ada riwayat inspeksi untuk alat ini.
          </p>
        ) : (
          inspections.map((item) => {
            const isOpen = openId === item.id
            const hasil = item.hasil_cek || {}
            const jenis = hasil._jenis
            const tanggalPengecekan = hasil.tanggal_pengecekan || null

            const headerDate = tanggalPengecekan
              ? formatTanggalID(tanggalPengecekan)
              : new Date(item.tanggal_inspeksi).toLocaleDateString('id-ID', {
                  day: 'numeric',
                  month: 'long',
                  year: 'numeric',
                })

            const checklistEntries =
              jenis && jenis !== 'p3k'
                ? Object.entries(hasil.items || {})
                : !jenis
                  ? Object.entries(hasil)
                  : []

            const isianTambahanEntries =
              hasil.isian_tambahan && typeof hasil.isian_tambahan === 'object'
                ? Object.entries(hasil.isian_tambahan)
                : []

            const p3kEntries = jenis === 'p3k' ? Object.entries(hasil.items || {}) : []
            const p3kExpiryEntries = jenis === 'p3k' ? Object.entries(hasil.kadaluarsa || {}) : []

            return (
              <div
                key={item.id}
                className="overflow-hidden rounded-xl border border-green-100 bg-white shadow-sm"
              >
                <button
                  onClick={() => setOpenId(isOpen ? null : item.id)}
                  className="flex w-full items-center justify-between px-4 py-3.5 text-left hover:bg-green-50/50"
                >
                  <div>
                    <p className="text-sm font-semibold text-slate-900">
                      {headerDate}
                      <span
                        className={`ml-2 rounded-full px-2 py-0.5 text-xs ${badgeStatus(item.status_hasil)}`}
                      >
                        {item.status_hasil}
                      </span>
                    </p>
                    <p className="mt-0.5 text-xs text-slate-500">
                      Inspektor: {item.inspector_name}
                      {jenis === 'p3k' && hasil.tipe_kotak && ` • Tipe Kotak ${hasil.tipe_kotak}`}
                    </p>
                  </div>
                  {isOpen ? (
                    <ChevronUp className="h-5 w-5 text-slate-400" />
                  ) : (
                    <ChevronDown className="h-5 w-5 text-slate-400" />
                  )}
                </button>

                {isOpen && (
                  <div className="space-y-4 border-t border-slate-100 bg-green-50/30 px-4 py-4">
                    {tanggalPengecekan && (
                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
                        <CalendarDays className="h-4 w-4 text-green-700" />
                        <span>
                          Tanggal Pengecekan:{' '}
                          <strong className="text-slate-800">
                            {formatTanggalID(tanggalPengecekan)}
                          </strong>
                        </span>
                      </div>
                    )}

                    {/* Tampilan khusus Kotak P3K */}
                    {jenis === 'p3k' && (
                      <div className="space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p className="text-xs font-semibold uppercase tracking-wide text-green-800">
                            Daftar Isi Kotak P3K
                          </p>
                          {hasil.tipe_kotak && (
                            <span className="rounded-full bg-green-100 px-2.5 py-0.5 text-xs font-semibold text-green-800">
                              Tipe Kotak {hasil.tipe_kotak}
                            </span>
                          )}
                        </div>

                        {p3kEntries.length > 0 && (
                          <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
                            <table className="w-full text-left text-sm">
                              <thead className="border-b border-slate-200 bg-slate-50 text-xs text-slate-600">
                                <tr>
                                  <th className="px-3 py-2 font-semibold">Nama Item</th>
                                  <th className="px-3 py-2 text-right font-semibold">
                                    Aktual / Standar
                                  </th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-slate-100">
                                {p3kEntries.map(([nama, detail]) => {
                                  const aktual = Number(detail?.aktual ?? 0)
                                  const standar = Number(detail?.standar ?? 0)
                                  const kurang = aktual < standar
                                  return (
                                    <tr key={nama}>
                                      <td className="px-3 py-2 text-slate-700">{nama}</td>
                                      <td className="px-3 py-2 text-right">
                                        <span
                                          className={`inline-block rounded px-2 py-0.5 text-xs font-semibold ${
                                            kurang
                                              ? 'bg-red-100 text-red-700'
                                              : 'bg-green-100 text-green-700'
                                          }`}
                                        >
                                          {aktual} / {standar}
                                        </span>
                                      </td>
                                    </tr>
                                  )
                                })}
                              </tbody>
                            </table>
                          </div>
                        )}

                        {p3kExpiryEntries.length > 0 && (
                          <div className="rounded-lg border border-slate-200 bg-white p-3">
                            <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-600">
                              Tanggal Kedaluwarsa Cairan
                            </p>
                            <div className="space-y-1.5">
                              {p3kExpiryEntries.map(([nama, expDate]) => {
                                const expired = Boolean(expDate && expDate < today)
                                return (
                                  <div
                                    key={nama}
                                    className="flex flex-wrap items-center justify-between gap-2 text-sm"
                                  >
                                    <span className="text-slate-700">{nama}</span>
                                    <div className="flex items-center gap-2">
                                      <span
                                        className={`text-xs font-medium ${
                                          expired ? 'text-red-700' : 'text-slate-700'
                                        }`}
                                      >
                                        {expDate ? formatTanggalID(expDate) : '-'}
                                      </span>
                                      {expired && (
                                        <span className="rounded bg-red-100 px-2 py-0.5 text-[11px] font-semibold text-red-700">
                                          Kedaluwarsa
                                        </span>
                                      )}
                                    </div>
                                  </div>
                                )
                              })}
                            </div>
                          </div>
                        )}
                      </div>
                    )}

                    {/* Tampilan APAR, Hydrant, kategori dinamis, dan data riwayat lama */}
                    {checklistEntries.length > 0 && (
                      <div className="space-y-1.5">
                        {checklistEntries.map(([label, nilai]) => {
                          const nilaiText = String(nilai)
                          return (
                            <div
                              key={label}
                              className="flex items-center justify-between gap-3 rounded-lg bg-white px-3 py-2 text-sm"
                            >
                              <span className="text-slate-700">{label}</span>
                              <span
                                className={`shrink-0 rounded px-2 py-0.5 text-xs font-semibold ${getBadgeAspek(nilaiText, eqConfig)}`}
                              >
                                {nilaiText}
                              </span>
                            </div>
                          )
                        })}
                      </div>
                    )}

                    {/* Isian tambahan (teks, angka vs standar, & kalender kedaluwarsa) */}
                    {isianTambahanEntries.length > 0 && (
                      <div className="space-y-1.5">
                        {isianTambahanEntries.map(([key, info]) => {
                          const isObj = typeof info === 'object' && info !== null
                          const label = String((isObj ? info.label : '') || key)
                            .replace(/:\s*$/, '')
                            .trim()
                          const rawVal = isObj ? info.value : info
                          const hasValue =
                            rawVal !== null &&
                            rawVal !== undefined &&
                            String(rawVal).trim() !== ''
                          const type = isObj ? String(info.type || 'text').toLowerCase() : 'text'

                          if (type === 'number' && hasValue) {
                            const aktual = Number(rawVal)
                            const unit = info.unit ? ` ${String(info.unit).trim()}` : ''
                            const hasStandar =
                              info.standar !== null &&
                              info.standar !== undefined &&
                              info.standar !== '' &&
                              Number.isFinite(Number(info.standar))
                            const std = hasStandar ? Number(info.standar) : null
                            const kurang =
                              std !== null && Number.isFinite(aktual) && aktual < std

                            return (
                              <div
                                key={key}
                                className="flex items-center justify-between gap-3 rounded-lg bg-white px-3 py-2 text-sm"
                              >
                                <div className="min-w-0">
                                  <p className="text-slate-700">{label}</p>
                                  {std !== null && (
                                    <p className="text-[11px] text-slate-500">
                                      Standar: {std}
                                      {unit}
                                    </p>
                                  )}
                                </div>
                                <span
                                  className={`shrink-0 rounded px-2 py-0.5 text-xs font-semibold ${
                                    std === null
                                      ? 'bg-slate-100 text-slate-800'
                                      : kurang
                                        ? 'bg-red-100 text-red-700'
                                        : 'bg-green-100 text-green-700'
                                  }`}
                                >
                                  {std !== null && Number.isFinite(aktual)
                                    ? `${aktual} / ${std}${unit}`
                                    : `${Number.isFinite(aktual) ? aktual : String(rawVal).trim()}${unit}`}
                                </span>
                              </div>
                            )
                          }

                          if (type === 'date' && hasValue) {
                            const dateStr = String(rawVal).slice(0, 10)
                            const isValidDate = /^\d{4}-\d{2}-\d{2}$/.test(dateStr)
                            const expired = Boolean(info.isExpiry && isValidDate && dateStr < today)

                            return (
                              <div
                                key={key}
                                className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-white px-3 py-2 text-sm"
                              >
                                <span className="text-slate-700">{label}</span>
                                <div className="flex items-center gap-2">
                                  <span
                                    className={`text-xs font-semibold ${
                                      expired ? 'text-red-700' : 'text-slate-800'
                                    }`}
                                  >
                                    {isValidDate ? formatTanggalID(dateStr) : String(rawVal).trim()}
                                  </span>
                                  {expired && (
                                    <span className="rounded bg-red-100 px-2 py-0.5 text-[11px] font-semibold text-red-700">
                                      Kedaluwarsa
                                    </span>
                                  )}
                                </div>
                              </div>
                            )
                          }

                          return (
                            <div key={key} className="rounded-lg bg-white px-3 py-2 text-sm">
                              <p className="text-xs font-medium text-slate-500">{label}</p>
                              <p className="mt-0.5 font-semibold text-slate-800">
                                {hasValue ? String(rawVal).trim() : '-'}
                              </p>
                            </div>
                          )
                        })}
                      </div>
                    )}

                    {item.catatan && (
                      <p className="text-sm text-slate-700">
                        <span className="font-semibold">{noteLabel}:</span> {item.catatan}
                      </p>
                    )}

                    {item.foto_url && (
                      <div className="space-y-1.5">
                        <p className="text-xs font-semibold text-slate-600">Foto Bukti Inspeksi</p>
                        <img
                          src={item.foto_url}
                          alt="Bukti inspeksi"
                          className="max-h-72 rounded-xl border border-slate-200 object-cover"
                        />
                      </div>
                    )}

                    {hasil.tanda_tangan_url && (
                      <div className="space-y-1.5">
                        <p className="text-xs font-semibold text-slate-600">Tanda Tangan Petugas</p>
                        <div className="inline-block rounded-xl border border-slate-200 bg-white p-2">
                          <img
                            src={hasil.tanda_tangan_url}
                            alt="Tanda tangan petugas"
                            className="max-h-28 w-auto object-contain"
                          />
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )
          })
        )}
      </section>
    </main>
  )
}