import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { QRCodeSVG } from 'qrcode.react'
import {
  Plus,
  QrCode,
  Trash2,
  Download,
  Printer,
  FileSpreadsheet,
  Search,
  X,
  RotateCcw,
  LayoutList,
  CalendarClock,
  SlidersHorizontal,
  RefreshCw,
} from 'lucide-react'
import { supabase } from '../lib/supabase'
import { formatTanggalID } from '../lib/helpers'
import { buildCategoryLookup, fetchEquipmentCategories } from '../lib/categoryStore'
import CustomSelect from '../components/CustomSelect'
import AnimatedNumber from '../components/AnimatedNumber'
import QrDownloadSection from '../components/QrDownloadSection'
import InspectionCompliancePanel from '../components/InspectionCompliancePanel'
import AdminCategoryManager from '../components/AdminCategoryManager'
import { exportLaporanExcel } from '../lib/exportExcel'
import {
  buildComplianceReport,
  getCurrentYearMonth,
} from '../lib/inspectionTracking'

const ADMIN_CACHE_KEY = 'k3_admin_panel_cache_v1'
let memoryAdminCache = null

function readAdminCache() {
  if (memoryAdminCache) return memoryAdminCache
  try {
    const raw = sessionStorage.getItem(ADMIN_CACHE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw)
    if (parsed && Array.isArray(parsed.assets) && Array.isArray(parsed.inspections)) {
      memoryAdminCache = parsed
      return parsed
    }
  } catch {
    // Abaikan jika sessionStorage tidak tersedia
  }
  return null
}

function writeAdminCache(payload) {
  memoryAdminCache = payload
  try {
    sessionStorage.setItem(ADMIN_CACHE_KEY, JSON.stringify(payload))
  } catch {
    // Abaikan jika kuota penuh; cache memori tetap aktif
  }
}

function formatClockLocal(dateObj) {
  const h = String(dateObj.getHours()).padStart(2, '0')
  const min = String(dateObj.getMinutes()).padStart(2, '0')
  return `${h}:${min}`
}

async function fetchAdminPanelData() {
  const [assetsRes, inspectionsRes, catRes] = await Promise.all([
    supabase.from('assets').select('*').order('created_at', { ascending: false }),
    supabase
      .from('inspections')
      .select('id, asset_id, tanggal_inspeksi, inspector_name, status_hasil, hasil_cek')
      .order('tanggal_inspeksi', { ascending: false }),
    fetchEquipmentCategories(),
  ])

  return { assetsRes, inspectionsRes, catRes }
}

const APAR_JENIS_OPTIONS = [
  { value: 'CO2', label: 'CO2', hint: 'Carbon Dioxide' },
  { value: 'DCP', label: 'DCP', hint: 'Dry Chemical Powder' },
  { value: 'Foam', label: 'Foam', hint: 'AFFF' },
  { value: 'Clean Agent', label: 'Clean Agent', hint: 'Gas bersih (non-residu)' },
  { value: 'Lainnya', label: 'Lainnya', hint: 'Tulis jenis sendiri' },
]

const APAR_VOLUME_OPTIONS = [
  { value: '1 kg', label: '1 kg' },
  { value: '2 kg', label: '2 kg' },
  { value: '3 kg', label: '3 kg' },
  { value: '3,5 kg', label: '3,5 kg' },
  { value: '4,5 kg', label: '4,5 kg' },
  { value: '5 kg', label: '5 kg' },
  { value: '6 kg', label: '6 kg' },
  { value: '9 kg', label: '9 kg' },
  { value: '25 kg', label: '25 kg' },
  { value: '50 kg', label: '50 kg' },
  { value: '6 L', label: '6 L', hint: 'Media cair / Foam' },
  { value: '9 L', label: '9 L', hint: 'Media cair / Foam' },
  { value: 'Lainnya', label: 'Lainnya', hint: 'Tulis ukuran sendiri' },
]

const P3K_TIPE_OPTIONS = [
  { value: 'A', label: 'Tipe A', hint: '≤ 25 pekerja/buruh' },
  { value: 'B', label: 'Tipe B', hint: '≤ 50 pekerja/buruh' },
  { value: 'C', label: 'Tipe C', hint: '≤ 100 pekerja/buruh' },
]

const KODE_PLACEHOLDER = {
  apar: 'mis. APAR-003',
  hydrant: 'mis. HYDRANT-002',
  p3k: 'mis. P3K-002',
}

function getLokasiPlaceholder(kategori) {
  if (kategori === 'hydrant') return 'mis. Line 1, Depan Loading SF'
  return 'mis. Area Produksi, Gudang, atau Office'
}

function getStatusBadgeClass(status) {
  const lower = String(status || '').toLowerCase()
  if (lower === 'laik') {
    return 'bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-200'
  }
  if (lower.includes('kedaluwarsa')) {
    return 'bg-amber-50 text-amber-700 ring-1 ring-inset ring-amber-200'
  }
  if (lower.includes('perbaikan') || lower.includes('tidak laik')) {
    return 'bg-rose-50 text-rose-700 ring-1 ring-inset ring-rose-200'
  }
  return 'bg-slate-100 text-slate-600 ring-1 ring-inset ring-slate-200'
}

export default function AdminPanel() {
  const [initialCache] = useState(() => readAdminCache())
  const [activeTab, setActiveTab] = useState('alat') // 'alat' | 'qr' | 'tracking' | 'kategori'
  const [assets, setAssets] = useState(() => initialCache?.assets || [])
  const [inspections, setInspections] = useState(() => initialCache?.inspections || [])
  const [categoryRows, setCategoryRows] = useState(() => initialCache?.categoryRows || [])
  const [syncing, setSyncing] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [lastUpdated, setLastUpdated] = useState(() => initialCache?.updatedAt || '')
  const [exporting, setExporting] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [qrAsset, setQrAsset] = useState(null)
  const [notice, setNotice] = useState(null) // { type: 'success' | 'error', text: string }

  // Filter & pencarian daftar alat
  const [searchQuery, setSearchQuery] = useState('')
  const [filterKategori, setFilterKategori] = useState('semua')
  const [filterStatus, setFilterStatus] = useState('semua')

  // Form dinamis tambah alat
  const [form, setForm] = useState({
    kategori: 'apar',
    kode_alat: '',
    lokasi: '',
    // khusus APAR
    apar_jenis: 'CO2',
    apar_jenis_custom: '',
    apar_volume: '5 kg',
    apar_volume_custom: '',
    tgl_kedaluwarsa: '',
    // khusus Kotak P3K
    p3k_tipe: 'A',
  })

  const categoryLookup = useMemo(() => buildCategoryLookup(categoryRows), [categoryRows])

  const handleCategoriesChanged = useCallback((rows) => {
    const nextRows = rows || []
    setCategoryRows(nextRows)
    const prev = readAdminCache()
    if (prev) {
      writeAdminCache({ ...prev, categoryRows: nextRows })
    }
  }, [])

  const adminKategoriOptions = useMemo(
    () =>
      categoryLookup.active.map((cat) => {
        const isSemester = cat.frekuensi === 'semester'
        const freqText = cat.frekuensi_label || '1×/Semester'
        const hint = isSemester
          ? [cat.deskripsi, freqText].filter(Boolean).join(' • ')
          : cat.deskripsi
        return {
          value: cat.slug,
          label: cat.label,
          ...(hint ? { hint } : {}),
        }
      }),
    [categoryLookup.active]
  )

  const trackingKategoriKeys = useMemo(() => {
    const usedKeys = new Set()
    assets.forEach((a) => {
      if (a?.kategori) usedKeys.add(a.kategori)
    })
    const keys = categoryLookup.all
      .filter((c) => c.is_active || usedKeys.has(c.slug))
      .map((c) => c.slug)
    usedKeys.forEach((k) => {
      if (!keys.includes(k)) keys.push(k)
    })
    return keys
  }, [assets, categoryLookup.all])

  const selectedKategori = useMemo(() => {
    if (adminKategoriOptions.some((o) => o.value === form.kategori)) {
      return form.kategori
    }
    return adminKategoriOptions[0]?.value || 'apar'
  }, [adminKategoriOptions, form.kategori])

  const getKodePlaceholder = useCallback(
    (kat) => {
      if (KODE_PLACEHOLDER[kat]) return KODE_PLACEHOLDER[kat]
      const prefix =
        categoryLookup.configMap[kat]?.kodePrefix ||
        categoryLookup.all.find((c) => c.slug === kat)?.kode_prefix ||
        'ALAT'
      return `mis. ${prefix}-001`
    },
    [categoryLookup.all, categoryLookup.configMap]
  )

  const applyFetchResult = useCallback((result) => {
    const { assetsRes, inspectionsRes, catRes } = result
    let nextAssets = memoryAdminCache?.assets || []
    let nextInspections = memoryAdminCache?.inspections || []
    let nextCategories = memoryAdminCache?.categoryRows || []

    if (assetsRes.error) {
      setNotice({ type: 'error', text: `Gagal memuat daftar alat: ${assetsRes.error.message}` })
    } else {
      nextAssets = assetsRes.data || []
      setAssets(nextAssets)
    }

    if (!inspectionsRes.error) {
      nextInspections = inspectionsRes.data || []
      setInspections(nextInspections)
    }

    if (!catRes.error) {
      nextCategories = catRes.rows || []
      setCategoryRows(nextCategories)
    }

    const updatedAt = formatClockLocal(new Date())
    setLastUpdated(updatedAt)
    writeAdminCache({
      assets: nextAssets,
      inspections: nextInspections,
      categoryRows: nextCategories,
      updatedAt,
    })
  }, [])

  const loadData = useCallback(async () => {
    const result = await fetchAdminPanelData()
    applyFetchResult(result)
    setSyncing(false)
  }, [applyFetchResult])

  async function handleRefresh() {
    setRefreshing(true)
    const result = await fetchAdminPanelData()
    applyFetchResult(result)
    setRefreshing(false)
  }

  useEffect(() => {
    let active = true
    ;(async () => {
      const result = await fetchAdminPanelData()
      if (!active) return
      applyFetchResult(result)
      setSyncing(false)
    })()
    return () => {
      active = false
    }
  }, [applyFetchResult])

  // Hitung badge jumlah alat belum diinspeksi bulan berjalan
  const { year: curYear, month: curMonth } = useMemo(() => getCurrentYearMonth(), [])
  const uncheckedCountThisMonth = useMemo(
    () =>
      buildComplianceReport({
        assets,
        inspections,
        year: curYear,
        month: curMonth,
      }).summary.unchecked,
    [assets, inspections, curYear, curMonth]
  )

  // Nama alat otomatis sesuai kategori
  const jenisAparFinal =
    form.apar_jenis === 'Lainnya' ? form.apar_jenis_custom.trim() : form.apar_jenis
  const volumeAparFinal =
    form.apar_volume === 'Lainnya' ? form.apar_volume_custom.trim() : form.apar_volume

  const generatedNamaAlat = useMemo(() => {
    const kodeClean = form.kode_alat.trim().toUpperCase()
    if (selectedKategori === 'apar') {
      return ['APAR', jenisAparFinal, volumeAparFinal].filter(Boolean).join(' ')
    }
    if (selectedKategori === 'p3k') {
      return `Kotak P3K Tipe ${form.p3k_tipe}`
    }
    const cfg = categoryLookup.configMap[selectedKategori]
    return cfg?.defaultName || categoryLookup.labelMap[selectedKategori] || kodeClean
  }, [
    selectedKategori,
    form.kode_alat,
    form.p3k_tipe,
    jenisAparFinal,
    volumeAparFinal,
    categoryLookup.configMap,
    categoryLookup.labelMap,
  ])

  const selectedEqConfig = categoryLookup.configMap[selectedKategori] || null

  function handleKategoriChange(nextKategori) {
    setNotice(null)
    setForm((prev) => ({
      ...prev,
      kategori: nextKategori,
      tgl_kedaluwarsa: nextKategori === 'apar' ? prev.tgl_kedaluwarsa : '',
    }))
  }

  async function handleTambah(e) {
    e.preventDefault()
    setNotice(null)

    const kodeClean = form.kode_alat.trim().toUpperCase()
    const lokasiClean = form.lokasi.trim()

    if (!kodeClean || !lokasiClean) {
      setNotice({ type: 'error', text: 'Kode alat dan lokasi penempatan wajib diisi.' })
      return
    }

    if (selectedKategori === 'apar') {
      if (!jenisAparFinal) {
        setNotice({ type: 'error', text: 'Silakan isi jenis APAR terlebih dahulu.' })
        return
      }
      if (!volumeAparFinal) {
        setNotice({ type: 'error', text: 'Silakan isi volume/kapasitas APAR terlebih dahulu.' })
        return
      }
    }

    const payload = {
      kode_alat: kodeClean,
      kategori: selectedKategori,
      nama_alat: generatedNamaAlat,
      lokasi: lokasiClean,
      spesifikasi: null,
      tgl_kedaluwarsa: selectedKategori === 'apar' ? form.tgl_kedaluwarsa || null : null,
    }

    setSubmitting(true)
    const { error } = await supabase.from('assets').insert([payload])
    setSubmitting(false)

    if (error) {
      const pesan =
        error.code === '23505'
          ? `Kode alat ${kodeClean} sudah terdaftar.`
          : `Gagal menambah alat: ${error.message}`
      setNotice({ type: 'error', text: pesan })
      return
    }

    setForm((prev) => ({
      ...prev,
      kategori: selectedKategori,
      kode_alat: '',
      lokasi: '',
      tgl_kedaluwarsa: '',
    }))
    setNotice({
      type: 'success',
      text: `${kodeClean} (${generatedNamaAlat}) berhasil ditambahkan.`,
    })
    loadData()
  }

  async function handleHapus(asset) {
    if (!window.confirm(`Hapus alat ${asset.kode_alat} beserta riwayat inspeksinya?`)) return
    const { error } = await supabase.from('assets').delete().eq('id', asset.id)
    if (error) {
      setNotice({ type: 'error', text: `Gagal menghapus alat: ${error.message}` })
      return
    }
    if (qrAsset?.id === asset.id) setQrAsset(null)
    setNotice({ type: 'success', text: `Alat ${asset.kode_alat} berhasil dihapus.` })
    loadData()
  }

  function unduhSvg(kodeAlat) {
    const svgEl = document.getElementById('qr-print-svg')
    if (!svgEl) return
    const serialized = new XMLSerializer().serializeToString(svgEl)
    const blob = new Blob([serialized], { type: 'image/svg+xml;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `QR-${kodeAlat}.svg`
    a.click()
    URL.revokeObjectURL(url)
  }

  async function handleEksporExcel() {
    setExporting(true)
    setNotice(null)
    try {
      const { data, error } = await supabase
        .from('inspections')
        .select(
          'tanggal_inspeksi, inspector_name, status_hasil, hasil_cek, catatan, assets(kode_alat, kategori, nama_alat, lokasi)'
        )
        .order('tanggal_inspeksi', { ascending: false })

      if (error) {
        setNotice({ type: 'error', text: `Gagal mengambil data riwayat: ${error.message}` })
        return
      }

      await exportLaporanExcel({ inspections: data || [], assets })
      setNotice({ type: 'success', text: 'File Excel laporan K3 berhasil diunduh.' })
    } catch (err) {
      setNotice({
        type: 'error',
        text: `Gagal membuat file Excel: ${err?.message || 'Terjadi kesalahan.'}`,
      })
    } finally {
      setExporting(false)
    }
  }

  const kategoriFilterOptions = useMemo(() => {
    const counts = {}
    for (const a of assets) {
      counts[a.kategori] = (counts[a.kategori] || 0) + 1
    }

    const keys = categoryLookup.all
      .filter((c) => c.is_active || (counts[c.slug] || 0) > 0)
      .map((c) => c.slug)

    Object.keys(counts).forEach((k) => {
      if (!keys.includes(k)) keys.push(k)
    })

    return [
      { value: 'semua', label: 'Semua Alat', count: assets.length },
      ...keys.map((k) => ({
        value: k,
        label: categoryLookup.labelMap[k] || k,
        count: counts[k] || 0,
      })),
    ]
  }, [assets, categoryLookup.all, categoryLookup.labelMap])

  const statusFilterOptions = useMemo(() => {
    const countMap = new Map()
    for (const a of assets) {
      const s = a.status || 'Belum Diinspeksi'
      countMap.set(s, (countMap.get(s) || 0) + 1)
    }
    const baseOrder = ['Laik', 'Perlu Perbaikan']
    const allStatuses = Array.from(new Set([...baseOrder, ...countMap.keys()]))
    return [
      { value: 'semua', label: 'Semua Status', count: assets.length },
      ...allStatuses.map((s) => ({
        value: s,
        label: s,
        count: countMap.get(s) || 0,
      })),
    ]
  }, [assets])

  const filteredAssets = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return assets.filter((a) => {
      if (filterKategori !== 'semua' && a.kategori !== filterKategori) return false
      const normalizedStatus = a.status || 'Belum Diinspeksi'
      if (filterStatus !== 'semua' && normalizedStatus !== filterStatus) return false
      if (!q) return true
      const haystack = [
        a.kode_alat,
        a.nama_alat,
        a.lokasi,
        categoryLookup.labelMap[a.kategori] || a.kategori,
      ]
        .join(' ')
        .toLowerCase()
      return haystack.includes(q)
    })
  }, [assets, searchQuery, filterKategori, filterStatus, categoryLookup.labelMap])

  const isFiltered =
    searchQuery.trim() !== '' || filterKategori !== 'semua' || filterStatus !== 'semua'

  function resetFilters() {
    setSearchQuery('')
    setFilterKategori('semua')
    setFilterStatus('semua')
  }

  const isBusySync = syncing || refreshing
  const labelClass = 'mb-1.5 block text-xs font-semibold text-slate-600'
  const inputClass =
    'w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-800 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none focus:ring-4 focus:ring-emerald-100'

  const tabs = [
    {
      key: 'alat',
      label: 'Daftar & Tambah Alat',
      icon: LayoutList,
      badge: assets.length > 0 ? assets.length : null,
      badgeCls: 'bg-slate-100 text-slate-700',
    },
    {
      key: 'qr',
      label: 'Download QR Alat',
      icon: QrCode,
      badge: null,
      badgeCls: '',
    },
    {
      key: 'tracking',
      label: 'Tracking Inspeksi',
      icon: CalendarClock,
      badge: uncheckedCountThisMonth > 0 ? uncheckedCountThisMonth : null,
      badgeCls: 'bg-amber-100 text-amber-800',
    },
    {
      key: 'kategori',
      label: 'Kelola Jenis & Form',
      icon: SlidersHorizontal,
      badge: categoryLookup.active.length > 0 ? categoryLookup.active.length : null,
      badgeCls: 'bg-slate-100 text-slate-700',
    },
  ]

  return (
    <main className="mx-auto max-w-5xl space-y-6 px-4 py-8">
      {/* Header Panel Admin */}
      <div className="card-enter flex flex-wrap items-center justify-between gap-3 print:hidden">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Panel Admin</h1>
          <p className="mt-0.5 text-xs text-slate-500">
            {isBusySync ? (
              <span className="text-emerald-700">Sinkronisasi data terbaru...</span>
            ) : (
              lastUpdated && (
                <span className="text-emerald-700">Diperbarui {lastUpdated}</span>
              )
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleRefresh}
            disabled={refreshing}
            title="Refresh data dari Supabase"
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-medium text-slate-700 shadow-sm transition-colors hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-800 disabled:opacity-60"
          >
            <RefreshCw
              className={`h-4 w-4 ${isBusySync ? 'animate-spin text-emerald-600' : ''}`}
            />
            <span>{refreshing ? 'Memuat...' : 'Refresh'}</span>
          </button>

          <button
            type="button"
            onClick={handleEksporExcel}
            disabled={exporting}
            className="inline-flex items-center gap-2 rounded-xl bg-slate-800 px-4 py-2.5 text-sm font-medium text-white shadow-sm transition-colors hover:bg-slate-900 disabled:cursor-not-allowed disabled:opacity-60"
          >
            <FileSpreadsheet className="h-4 w-4 text-emerald-400" />
            {exporting ? 'Menyiapkan Excel...' : 'Ekspor Excel Riwayat'}
          </button>
        </div>
      </div>

      {/* Navigasi Tab Panel Admin */}
      <div className="card-enter flex flex-wrap gap-2 rounded-2xl border border-slate-200 bg-white p-1.5 shadow-sm print:hidden">
        {tabs.map((tab) => {
          const Icon = tab.icon
          const active = activeTab === tab.key
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => setActiveTab(tab.key)}
              className={`inline-flex flex-1 items-center justify-center gap-2 rounded-xl px-3.5 py-2.5 text-xs font-semibold transition sm:flex-none sm:text-sm ${
                active
                  ? 'bg-emerald-600 text-white shadow-sm'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span className="whitespace-nowrap">{tab.label}</span>
              {tab.badge !== null && (
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-bold tabular-nums ${
                    active ? 'bg-white/20 text-white' : tab.badgeCls
                  }`}
                >
                  <AnimatedNumber value={tab.badge} />
                </span>
              )}
            </button>
          )
        })}
      </div>

      {/* TAB 1: Daftar & Tambah Alat */}
      {activeTab === 'alat' && (
        <>
          {/* Form Tambah Alat Dinamis */}
          <form
            onSubmit={handleTambah}
            className="card-enter relative z-30 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm print:hidden"
          >
            <div className="mb-4 flex flex-wrap items-end gap-3 border-b border-slate-100 pb-4">
              <div className="w-full sm:w-72">
                <label className={labelClass}>Jenis Alat</label>
                <CustomSelect
                  value={selectedKategori}
                  options={adminKategoriOptions}
                  onChange={handleKategoriChange}
                  ariaLabel="Pilih jenis alat"
                />
              </div>
              {selectedEqConfig?.frekuensi === 'semester' && (
                <span className="inline-flex items-center rounded-full bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-800 ring-1 ring-inset ring-amber-200">
                  Frekuensi inspeksi: {selectedEqConfig.frekuensiLabel || '1×/Semester'} (2× setahun)
                </span>
              )}
            </div>

            {selectedKategori === 'apar' ? (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                <div>
                  <label className={labelClass}>Kode Alat</label>
                  <input
                    required
                    placeholder={getKodePlaceholder('apar')}
                    value={form.kode_alat}
                    onChange={(e) => setForm({ ...form, kode_alat: e.target.value })}
                    className={inputClass}
                  />
                </div>

                <div>
                  <label className={labelClass}>Jenis APAR</label>
                  <CustomSelect
                    value={form.apar_jenis}
                    options={APAR_JENIS_OPTIONS}
                    onChange={(val) => setForm({ ...form, apar_jenis: val })}
                    ariaLabel="Pilih jenis APAR"
                  />
                  {form.apar_jenis === 'Lainnya' && (
                    <input
                      required
                      placeholder="Tulis jenis APAR..."
                      value={form.apar_jenis_custom}
                      onChange={(e) => setForm({ ...form, apar_jenis_custom: e.target.value })}
                      className={`${inputClass} mt-2`}
                    />
                  )}
                </div>

                <div>
                  <label className={labelClass}>Volume / Kapasitas</label>
                  <CustomSelect
                    value={form.apar_volume}
                    options={APAR_VOLUME_OPTIONS}
                    onChange={(val) => setForm({ ...form, apar_volume: val })}
                    ariaLabel="Pilih volume APAR"
                  />
                  {form.apar_volume === 'Lainnya' && (
                    <input
                      required
                      placeholder="mis. 4 kg atau 12 L"
                      value={form.apar_volume_custom}
                      onChange={(e) => setForm({ ...form, apar_volume_custom: e.target.value })}
                      className={`${inputClass} mt-2`}
                    />
                  )}
                </div>

                <div className="lg:col-span-2">
                  <label className={labelClass}>Lokasi Penempatan</label>
                  <input
                    required
                    placeholder="mis. Line 1, Area CD II"
                    value={form.lokasi}
                    onChange={(e) => setForm({ ...form, lokasi: e.target.value })}
                    className={inputClass}
                  />
                </div>

                <div>
                  <label className={labelClass}>
                    Tanggal Kedaluwarsa{' '}
                    <span className="font-normal text-slate-400">(opsional)</span>
                  </label>
                  <input
                    type="date"
                    value={form.tgl_kedaluwarsa}
                    onChange={(e) => setForm({ ...form, tgl_kedaluwarsa: e.target.value })}
                    className={inputClass}
                  />
                </div>
              </div>
            ) : selectedKategori === 'p3k' ? (
              <div className="grid gap-4 sm:grid-cols-3">
                <div>
                  <label className={labelClass}>Kode Alat</label>
                  <input
                    required
                    placeholder={getKodePlaceholder('p3k')}
                    value={form.kode_alat}
                    onChange={(e) => setForm({ ...form, kode_alat: e.target.value })}
                    className={inputClass}
                  />
                </div>

                <div>
                  <label className={labelClass}>Tipe Kotak P3K</label>
                  <CustomSelect
                    value={form.p3k_tipe}
                    options={P3K_TIPE_OPTIONS}
                    onChange={(val) => setForm({ ...form, p3k_tipe: val })}
                    ariaLabel="Pilih tipe kotak P3K"
                  />
                </div>

                <div>
                  <label className={labelClass}>Lokasi Penempatan</label>
                  <input
                    required
                    placeholder="mis. Edu Room, Office"
                    value={form.lokasi}
                    onChange={(e) => setForm({ ...form, lokasi: e.target.value })}
                    className={inputClass}
                  />
                </div>
              </div>
            ) : (
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className={labelClass}>Kode Alat</label>
                  <input
                    required
                    placeholder={getKodePlaceholder(selectedKategori)}
                    value={form.kode_alat}
                    onChange={(e) => setForm({ ...form, kode_alat: e.target.value })}
                    className={inputClass}
                  />
                </div>

                <div>
                  <label className={labelClass}>Lokasi Penempatan</label>
                  <input
                    required
                    placeholder={getLokasiPlaceholder(selectedKategori)}
                    value={form.lokasi}
                    onChange={(e) => setForm({ ...form, lokasi: e.target.value })}
                    className={inputClass}
                  />
                </div>
              </div>
            )}

            <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
              <div className="min-h-[24px] text-sm">
                {notice && (
                  <span
                    className={`inline-flex items-center rounded-lg px-3 py-1 text-xs font-medium ring-1 ring-inset ${
                      notice.type === 'error'
                        ? 'bg-rose-50 text-rose-700 ring-rose-200'
                        : 'bg-emerald-50 text-emerald-700 ring-emerald-200'
                    }`}
                  >
                    {notice.text}
                  </span>
                )}
              </div>
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-60"
              >
                <Plus className="h-4 w-4" />
                {submitting ? 'Menyimpan...' : 'Tambah Alat'}
              </button>
            </div>
          </form>

          {/* Kartu Cetak QR Code Satuan */}
          {qrAsset && (
            <section className="card-enter mx-auto max-w-sm rounded-2xl border border-slate-300 bg-white p-6 text-center shadow-sm">
              <p className="text-xs font-semibold uppercase text-emerald-700">
                {categoryLookup.labelMap[qrAsset.kategori] || qrAsset.kategori}
              </p>
              <h2 className="text-lg font-bold text-slate-900">{qrAsset.kode_alat}</h2>
              <p className="mb-4 text-xs text-slate-500">{qrAsset.lokasi}</p>
              <div className="inline-block rounded-xl border border-slate-200 bg-white p-2">
                <QRCodeSVG
                  id="qr-print-svg"
                  value={`${window.location.origin}/alat/${qrAsset.kode_alat}`}
                  size={220}
                  level="M"
                  marginSize={4}
                />
              </div>
              <p className="mt-2 break-all text-[11px] text-slate-500">
                {`${window.location.origin}/alat/${qrAsset.kode_alat}`}
              </p>
              <div className="mt-4 flex justify-center gap-2 print:hidden">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
                >
                  <Printer className="h-4 w-4" /> Cetak
                </button>
                <button
                  type="button"
                  onClick={() => unduhSvg(qrAsset.kode_alat)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  <Download className="h-4 w-4" /> Unduh SVG
                </button>
                <button
                  type="button"
                  onClick={() => setQrAsset(null)}
                  className="rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-500 hover:bg-slate-50"
                >
                  Tutup
                </button>
              </div>
            </section>
          )}

          {/* Tabel Master Alat + Filter & Pencarian */}
          <section className="card-enter rounded-2xl border border-slate-200 bg-white shadow-sm print:hidden">
            <div className="relative z-20 space-y-3 rounded-t-2xl border-b border-slate-100 px-4 py-4">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                <div className="relative flex-1">
                  <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    placeholder="Cari kode, nama alat, atau lokasi..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-white py-2 pl-10 pr-9 text-sm text-slate-800 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none focus:ring-4 focus:ring-emerald-100"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      aria-label="Hapus pencarian"
                      onClick={() => setSearchQuery('')}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-2.5 sm:flex sm:shrink-0">
                  <CustomSelect
                    value={filterKategori}
                    options={kategoriFilterOptions}
                    onChange={setFilterKategori}
                    className="sm:w-52"
                    ariaLabel="Filter kategori alat"
                  />
                  <CustomSelect
                    value={filterStatus}
                    options={statusFilterOptions}
                    onChange={setFilterStatus}
                    align="right"
                    className="sm:w-48"
                    ariaLabel="Filter status alat"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                <span>
                  Menampilkan{' '}
                  <strong className="tabular-nums text-slate-800">
                    <AnimatedNumber value={filteredAssets.length} />
                  </strong>{' '}
                  dari{' '}
                  <strong className="tabular-nums text-slate-800">
                    <AnimatedNumber value={assets.length} />
                  </strong>{' '}
                  alat
                </span>
                {isFiltered && (
                  <button
                    type="button"
                    onClick={resetFilters}
                    className="inline-flex items-center gap-1 font-medium text-emerald-700 hover:text-emerald-800 hover:underline"
                  >
                    <RotateCcw className="h-3 w-3" /> Reset filter
                  </button>
                )}
              </div>
            </div>

            <div className="overflow-x-auto rounded-b-2xl">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Kode</th>
                    <th className="px-4 py-3">Kategori</th>
                    <th className="px-4 py-3">Nama Alat</th>
                    <th className="px-4 py-3">Lokasi</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {syncing && assets.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-10 text-center text-sm text-slate-400">
                        Memuat daftar alat...
                      </td>
                    </tr>
                  ) : filteredAssets.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-10 text-center text-sm text-slate-500">
                        {assets.length === 0 ? (
                          'Belum ada alat yang terdaftar.'
                        ) : (
                          <div className="space-y-2">
                            <p>Tidak ada alat yang cocok dengan pencarian atau filter.</p>
                            <button
                              type="button"
                              onClick={resetFilters}
                              className="rounded-lg bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-100"
                            >
                              Tampilkan semua alat
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  ) : (
                    filteredAssets.map((a) => {
                      const cfg = categoryLookup.configMap[a.kategori]
                      const isSemester = cfg?.frekuensi === 'semester'
                      return (
                        <tr key={a.id} className="hover:bg-slate-50">
                          <td className="whitespace-nowrap px-4 py-3 font-semibold">
                            <Link
                              to={`/alat/${a.kode_alat}`}
                              className="text-emerald-700 hover:underline"
                            >
                              {a.kode_alat}
                            </Link>
                          </td>
                          <td className="whitespace-nowrap px-4 py-3">
                            <div>{categoryLookup.labelMap[a.kategori] || a.kategori}</div>
                            {isSemester && (
                              <span className="mt-0.5 inline-flex rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-800 ring-1 ring-inset ring-amber-200">
                                {cfg?.frekuensiLabel || '1×/Semester'}
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-3">
                            <div className="text-slate-800">{a.nama_alat}</div>
                            {a.kategori === 'apar' && a.tgl_kedaluwarsa && (
                              <div className="text-[11px] text-slate-400">
                                Exp: {formatTanggalID(a.tgl_kedaluwarsa)}
                              </div>
                            )}
                          </td>
                          <td className="px-4 py-3">{a.lokasi}</td>
                          <td className="whitespace-nowrap px-4 py-3">
                            <span
                              className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium ${getStatusBadgeClass(
                                a.status
                              )}`}
                            >
                              {a.status || 'Belum Diinspeksi'}
                            </span>
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 text-right">
                            <button
                              type="button"
                              onClick={() => setQrAsset(a)}
                              className="mr-2 inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-2.5 py-1.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-100"
                            >
                              <QrCode className="h-3.5 w-3.5" /> QR
                            </button>
                            <button
                              type="button"
                              onClick={() => handleHapus(a)}
                              aria-label={`Hapus ${a.kode_alat}`}
                              className="inline-flex items-center rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </td>
                        </tr>
                      )
                    })
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}

      {/* TAB 2: Checklist & Download QR Alat */}
      {activeTab === 'qr' && (
        <div className="print:hidden">
          <QrDownloadSection assets={assets} />
        </div>
      )}

      {/* TAB 3: Tracking & Notifikasi Belum Diinspeksi */}
      {activeTab === 'tracking' && (
        <div className="print:hidden">
          <InspectionCompliancePanel
            assets={assets}
            inspections={inspections}
            labelMap={categoryLookup.labelMap}
            kategoriKeys={trackingKategoriKeys}
          />
        </div>
      )}

      {/* TAB 4: Kelola Jenis Alat & Pertanyaan Form */}
      {activeTab === 'kategori' && (
        <div className="print:hidden">
          <AdminCategoryManager onCategoriesChanged={handleCategoriesChanged} />
        </div>
      )}
    </main>
  )
}