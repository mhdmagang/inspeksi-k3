import InspectionCompliancePanel from '../components/InspectionCompliancePanel'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  ChevronRight,
  ClipboardCheck,
  Clock,
  Download,
  ExternalLink,
  Filter,
  Image as ImageIcon,
  Layers,
  Loader2,
  PenTool,
  RefreshCw,
  RotateCcw,
  Search,
} from 'lucide-react'
import { supabase } from '../lib/supabase'
import { formatTanggalID, isNegativeAnswer } from '../lib/helpers'
import { buildCategoryLookup, fetchEquipmentCategories } from '../lib/categoryStore'
import CustomSelect from '../components/CustomSelect'
import AnimatedNumber from '../components/AnimatedNumber'
import MediaLightbox from '../components/MediaLightbox'
import {
  DonutChartCard,
  HorizontalStackedBarChart,
  StackedColumnChart,
  exportAllChartsPng,
  exportSingleChartPng,
} from '../components/DashboardCharts'

const DASHBOARD_CACHE_KEY = 'k3_dashboard_cache_v1'
let memoryDashboardCache = null

function readDashboardCache() {
  if (memoryDashboardCache) return memoryDashboardCache
  try {
    const raw = sessionStorage.getItem(DASHBOARD_CACHE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw)
    if (parsed && Array.isArray(parsed.assets) && Array.isArray(parsed.inspections)) {
      memoryDashboardCache = parsed
      return parsed
    }
  } catch {
    // Abaikan jika sessionStorage tidak tersedia
  }
  return null
}

function writeDashboardCache(payload) {
  memoryDashboardCache = payload
  try {
    sessionStorage.setItem(DASHBOARD_CACHE_KEY, JSON.stringify(payload))
  } catch {
    // Abaikan jika kuota sessionStorage penuh; cache memori tetap aktif
  }
}

const BULAN_OPTIONS = [
  { value: 'all', label: 'Semua Bulan', short: 'Semua' },
  { value: '01', label: 'Januari', short: 'Jan' },
  { value: '02', label: 'Februari', short: 'Feb' },
  { value: '03', label: 'Maret', short: 'Mar' },
  { value: '04', label: 'April', short: 'Apr' },
  { value: '05', label: 'Mei', short: 'Mei' },
  { value: '06', label: 'Juni', short: 'Jun' },
  { value: '07', label: 'Juli', short: 'Jul' },
  { value: '08', label: 'Agustus', short: 'Agu' },
  { value: '09', label: 'September', short: 'Sep' },
  { value: '10', label: 'Oktober', short: 'Okt' },
  { value: '11', label: 'November', short: 'Nov' },
  { value: '12', label: 'Desember', short: 'Des' },
]

const STATUS_OPTIONS = [
  { value: 'semua', label: 'Semua Status' },
  { value: 'Laik', label: 'Laik' },
  { value: 'Perlu Perbaikan', label: 'Perlu Perbaikan' },
]

function toLocalDateStr(dateObj) {
  const y = dateObj.getFullYear()
  const m = String(dateObj.getMonth() + 1).padStart(2, '0')
  const d = String(dateObj.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

function getTodayLocal() {
  return toLocalDateStr(new Date())
}

function formatClockLocal(dateObj) {
  const h = String(dateObj.getHours()).padStart(2, '0')
  const min = String(dateObj.getMinutes()).padStart(2, '0')
  return `${h}:${min}`
}

function getEffectiveDateStr(row) {
  const customDate = row?.hasil_cek?.tanggal_pengecekan
  if (typeof customDate === 'string' && /^\d{4}-\d{2}-\d{2}/.test(customDate)) {
    return customDate.slice(0, 10)
  }
  if (row?.tanggal_inspeksi) {
    const parsed = new Date(row.tanggal_inspeksi)
    if (!Number.isNaN(parsed.getTime())) {
      return toLocalDateStr(parsed)
    }
  }
  return ''
}

function getLast12MonthsList() {
  const now = new Date()
  const list = []
  for (let i = 11; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1)
    const y = d.getFullYear()
    const m = String(d.getMonth() + 1).padStart(2, '0')
    const bulanObj = BULAN_OPTIONS.find((b) => b.value === m)
    const yy = String(y).slice(2)
    list.push({
      key: `${y}-${m}`,
      label: `${bulanObj?.label || m} ${y}`,
      shortLabel: `${bulanObj?.short || m} '${yy}`,
    })
  }
  return list
}

function getDaysDiff(targetDateStr, todayStr) {
  const t1 = new Date(`${todayStr}T00:00:00`).getTime()
  const t2 = new Date(`${targetDateStr}T00:00:00`).getTime()
  return Math.round((t2 - t1) / 86400000)
}

function ringkasTemuan(row, todayStr, configMap) {
  const hasil = row?.hasil_cek || {}
  const jenis = hasil._jenis
  const temuan = []
  const refDate = row?.effectiveDate || todayStr

  if (jenis === 'p3k') {
    Object.entries(hasil.items || {}).forEach(([nama, detail]) => {
      const aktual = Number(detail?.aktual ?? 0)
      const standar = Number(detail?.standar ?? 0)
      if (aktual < standar) temuan.push(`${nama} (${aktual}/${standar})`)
    })

    Object.entries(hasil.kadaluarsa || {}).forEach(([nama, expDate]) => {
      if (expDate && expDate < refDate) temuan.push(`${nama} kedaluwarsa`)
    })
  } else if (jenis && hasil.items && typeof hasil.items === 'object') {
    const cfg = configMap?.[jenis] || configMap?.[row?.assets?.kategori] || null
    Object.entries(hasil.items).forEach(([label, val]) => {
      const strVal = String(val ?? '')
      if ((cfg?.negativeValue && strVal === cfg.negativeValue) || isNegativeAnswer(strVal)) {
        temuan.push(`${label} (${strVal})`)
      }
    })
  } else if (!jenis) {
    Object.entries(hasil).forEach(([label, val]) => {
      if (label.startsWith('_') || label === 'tanda_tangan_url' || label === 'tanggal_pengecekan') {
        return
      }
      if (typeof val === 'string' && isNegativeAnswer(val)) {
        temuan.push(`${label} (${val})`)
      }
    })
  }

  // Cek temuan dari isian tambahan baru (angka kurang dari standar & kalender kedaluwarsa)
  const tambahan = hasil.isian_tambahan
  if (tambahan && typeof tambahan === 'object') {
    Object.entries(tambahan).forEach(([key, info]) => {
      if (!info || typeof info !== 'object') return
      const label = String(info.label || key).replace(/:\s*$/, '').trim()
      const type = String(info.type || 'text').toLowerCase()
      if (
        type === 'number' &&
        info.standar !== null &&
        info.standar !== undefined &&
        info.standar !== ''
      ) {
        const aktual = Number(info.value)
        const std = Number(info.standar)
        if (Number.isFinite(aktual) && Number.isFinite(std) && aktual < std) {
          const unit = info.unit ? ` ${String(info.unit).trim()}` : ''
          temuan.push(`${label} (${aktual}/${std}${unit})`)
        }
      } else if (type === 'date' && info.isExpiry && typeof info.value === 'string') {
        const dateOnly = info.value.slice(0, 10)
        if (/^\d{4}-\d{2}-\d{2}$/.test(dateOnly) && dateOnly < refDate) {
          temuan.push(`${label} kedaluwarsa`)
        }
      }
    })
  }

  return temuan
}

function extractIsianTambahan(row) {
  const tambahan = row?.hasil_cek?.isian_tambahan
  if (!tambahan || typeof tambahan !== 'object') return []

  return Object.entries(tambahan)
    .map(([key, info]) => {
      if (info && typeof info === 'object') {
        const label = String(info.label || key).replace(/:\s*$/, '').trim()
        const rawVal = info.value
        if (rawVal === null || rawVal === undefined || String(rawVal).trim() === '') return null
        const type = String(info.type || 'text').toLowerCase()

        let value = String(rawVal).trim()
        if (type === 'date' && /^\d{4}-\d{2}-\d{2}/.test(value)) {
          value = formatTanggalID(value.slice(0, 10))
        } else if (type === 'number') {
          const unit = info.unit ? ` ${String(info.unit).trim()}` : ''
          const hasStandar =
            info.standar !== null && info.standar !== undefined && info.standar !== ''
          if (hasStandar && Number.isFinite(Number(info.standar))) {
            value = `${Number(rawVal)} / ${Number(info.standar)}${unit}`
          } else {
            value = `${value}${unit}`
          }
        }

        return { key, label, value }
      }
      const value = String(info ?? '').trim()
      return value ? { key, label: key, value } : null
    })
    .filter(Boolean)
}

async function fetchDashboardData() {
  const assetPromise = supabase.from('assets').select('*')
  const catPromise = fetchEquipmentCategories()

  const insPromise = (async () => {
    const batchSize = 1000
    const allRows = []
    for (let page = 0; page < 10; page++) {
      const from = page * batchSize
      const to = from + batchSize - 1
      const { data, error } = await supabase
        .from('inspections')
        .select(
          'id, asset_id, inspector_name, tanggal_inspeksi, status_hasil, hasil_cek, catatan, foto_url, assets(kode_alat, nama_alat, kategori, lokasi, spesifikasi)'
        )
        .order('tanggal_inspeksi', { ascending: false })
        .range(from, to)

      if (error) return { data: null, error }
      if (data && data.length > 0) {
        allRows.push(...data)
      }
      if (!data || data.length < batchSize) break
    }
    return { data: allRows, error: null }
  })()

  const [assetRes, insRes, catRes] = await Promise.all([assetPromise, insPromise, catPromise])
  if (assetRes.error) throw new Error(`Gagal memuat data alat: ${assetRes.error.message}`)
  if (insRes.error) throw new Error(`Gagal memuat data inspeksi: ${insRes.error.message}`)

  return {
    assets: assetRes.data || [],
    inspections: insRes.data || [],
    categories: catRes.error ? [] : catRes.rows || [],
  }
}

export default function Dashboard() {
  const [initialCache] = useState(() => readDashboardCache())
  const [assets, setAssets] = useState(() => initialCache?.assets || [])
  const [inspections, setInspections] = useState(() => initialCache?.inspections || [])
  const [categories, setCategories] = useState(() => initialCache?.categories || [])
  const [syncing, setSyncing] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [fetchError, setFetchError] = useState('')
  const [lastUpdated, setLastUpdated] = useState(() => initialCache?.updatedAt || '')

  // 4 Box Filter
  const [filterPeriode, setFilterPeriode] = useState('last12')
  const [filterBulan, setFilterBulan] = useState('all')
  const [filterAlat, setFilterAlat] = useState('semua')
  const [filterStatus, setFilterStatus] = useState('semua')

  // UI state
  const [searchText, setSearchText] = useState('')
  const [visibleRows, setVisibleRows] = useState(15)
  const [showAllExpiry, setShowAllExpiry] = useState(false)
  const [downloadingKey, setDownloadingKey] = useState('')
  const [lightboxMedia, setLightboxMedia] = useState(null)

  const [todayStr] = useState(() => getTodayLocal())
  const currentYear = todayStr.slice(0, 4)

  const categoryLookup = useMemo(() => buildCategoryLookup(categories), [categories])

  const getKatLabel = useCallback(
    (kat) => categoryLookup.labelMap[kat] || kat || '-',
    [categoryLookup.labelMap]
  )

  const getKatConfig = useCallback(
    (kat) => categoryLookup.configMap[kat] || null,
    [categoryLookup.configMap]
  )

  const getKatFrekuensi = useCallback(
    (kat) => categoryLookup.configMap[kat]?.frekuensiLabel || 'Bulanan',
    [categoryLookup.configMap]
  )

  const dashboardKategoriKeys = useMemo(() => {
    const usedKeys = new Set()
    assets.forEach((a) => {
      if (a?.kategori) usedKeys.add(a.kategori)
    })
    inspections.forEach((row) => {
      if (row?.assets?.kategori) usedKeys.add(row.assets.kategori)
    })
    const keys = categoryLookup.all
      .filter((cat) => cat.is_active || usedKeys.has(cat.slug))
      .map((cat) => cat.slug)
    usedKeys.forEach((k) => {
      if (!keys.includes(k)) keys.push(k)
    })
    return keys
  }, [categoryLookup.all, assets, inspections])

  const alatOptions = useMemo(
    () => [
      { value: 'semua', label: 'Semua Alat' },
      ...dashboardKategoriKeys.map((key) => ({
        value: key,
        label: getKatLabel(key),
        ...(getKatConfig(key)?.frekuensi === 'semester'
          ? { hint: getKatFrekuensi(key) }
          : {}),
      })),
    ],
    [dashboardKategoriKeys, getKatLabel, getKatConfig, getKatFrekuensi]
  )

  useEffect(() => {
    let active = true
    ;(async () => {
      try {
        const result = await fetchDashboardData()
        if (!active) return
        const updatedAt = formatClockLocal(new Date())
        setAssets(result.assets)
        setInspections(result.inspections)
        setCategories(result.categories)
        setLastUpdated(updatedAt)
        setFetchError('')
        writeDashboardCache({ ...result, updatedAt })
      } catch (err) {
        if (!active) return
        setFetchError(err.message || 'Gagal memuat data dashboard.')
      } finally {
        if (active) setSyncing(false)
      }
    })()

    return () => {
      active = false
    }
  }, [])

  async function handleRefresh() {
    setRefreshing(true)
    setFetchError('')
    try {
      const result = await fetchDashboardData()
      const updatedAt = formatClockLocal(new Date())
      setAssets(result.assets)
      setInspections(result.inspections)
      setCategories(result.categories)
      setLastUpdated(updatedAt)
      writeDashboardCache({ ...result, updatedAt })
    } catch (err) {
      setFetchError(err.message || 'Gagal menyegarkan data.')
    } finally {
      setRefreshing(false)
    }
  }

  function handlePeriodeChange(val) {
    setFilterPeriode(val)
    if (val === 'last12') {
      setFilterBulan('all')
    }
    setVisibleRows(15)
  }

  function handleResetFilters() {
    setFilterPeriode('last12')
    setFilterBulan('all')
    setFilterAlat('semua')
    setFilterStatus('semua')
    setSearchText('')
    setVisibleRows(15)
  }

  const isFilterModified =
    filterPeriode !== 'last12' ||
    filterBulan !== 'all' ||
    filterAlat !== 'semua' ||
    filterStatus !== 'semua'

  const enrichedInspections = useMemo(() => {
    return inspections
      .map((row) => ({
        ...row,
        effectiveDate: getEffectiveDateStr(row),
      }))
      .sort((a, b) => {
        if (b.effectiveDate !== a.effectiveDate) {
          return b.effectiveDate.localeCompare(a.effectiveDate)
        }
        return String(b.tanggal_inspeksi || '').localeCompare(String(a.tanggal_inspeksi || ''))
      })
  }, [inspections])

  const yearOptions = useMemo(() => {
    const years = new Set([currentYear])
    enrichedInspections.forEach((row) => {
      if (row.effectiveDate && row.effectiveDate.length >= 4) {
        years.add(row.effectiveDate.slice(0, 4))
      }
    })
    return Array.from(years).sort((a, b) => b.localeCompare(a))
  }, [enrichedInspections, currentYear])

  const periodeOptions = useMemo(
    () => [
      { value: 'last12', label: '12 Bulan Terakhir' },
      { value: 'all', label: 'Semua Tahun' },
      ...yearOptions.map((yr) => ({
        value: yr,
        label: `Tahun ${yr}`,
      })),
    ],
    [yearOptions]
  )

  const last12Months = useMemo(() => getLast12MonthsList(), [])
  const last12Keys = useMemo(() => new Set(last12Months.map((m) => m.key)), [last12Months])

  const assetsByCategory = useMemo(() => {
    if (filterAlat === 'semua') return assets
    return assets.filter((a) => a.kategori === filterAlat)
  }, [assets, filterAlat])

  const periodInspections = useMemo(() => {
    return enrichedInspections.filter((row) => {
      const kat = row.assets?.kategori
      if (filterAlat !== 'semua' && kat !== filterAlat) return false

      const dateStr = row.effectiveDate
      if (!dateStr) return false
      const ym = dateStr.slice(0, 7)
      const yr = dateStr.slice(0, 4)
      const mo = dateStr.slice(5, 7)

      if (filterPeriode === 'last12') {
        if (!last12Keys.has(ym)) return false
      } else if (filterPeriode !== 'all') {
        if (yr !== filterPeriode) return false
      }

      if (filterPeriode !== 'last12' && filterBulan !== 'all' && mo !== filterBulan) {
        return false
      }

      return true
    })
  }, [enrichedInspections, filterAlat, filterPeriode, filterBulan, last12Keys])

  // Selaraskan filter 'Perlu Perbaikan' agar ikut menangkap baris 'Tidak Laik' sesuai CHECK constraint
  const filteredInspections = useMemo(() => {
    if (filterStatus === 'semua') return periodInspections
    if (filterStatus === 'Perlu Perbaikan') {
      return periodInspections.filter((row) => row.status_hasil !== 'Laik')
    }
    return periodInspections.filter((row) => row.status_hasil === filterStatus)
  }, [periodInspections, filterStatus])

  const unitStats = useMemo(() => {
    const latestByAsset = new Map()
    periodInspections.forEach((row) => {
      if (row.asset_id && !latestByAsset.has(row.asset_id)) {
        latestByAsset.set(row.asset_id, row)
      }
    })

    const buildCatStats = (catAssets) => {
      let laik = 0
      let perlu = 0
      let belum = 0
      catAssets.forEach((a) => {
        const latest = latestByAsset.get(a.id)
        if (!latest) {
          belum += 1
        } else if (latest.status_hasil === 'Laik') {
          laik += 1
        } else {
          perlu += 1
        }
      })
      return { total: catAssets.length, laik, perlu, belum, sudah: laik + perlu }
    }

    const overall = buildCatStats(assetsByCategory)
    const perCategory = {}
    dashboardKategoriKeys.forEach((kat) => {
      perCategory[kat] = buildCatStats(assets.filter((a) => a.kategori === kat))
    })

    const laikTx = periodInspections.filter((r) => r.status_hasil === 'Laik').length
    const perluTx = periodInspections.filter((r) => r.status_hasil !== 'Laik').length

    return { overall, perCategory, laikTx, perluTx }
  }, [assets, assetsByCategory, periodInspections, dashboardKategoriKeys])

  const activeFilterLabel = useMemo(() => {
    const pLabel =
      filterPeriode === 'last12'
        ? '12 Bulan Terakhir'
        : filterPeriode === 'all'
          ? 'Semua Tahun'
          : `Tahun ${filterPeriode}`
    const bLabel =
      filterPeriode !== 'last12' && filterBulan !== 'all'
        ? BULAN_OPTIONS.find((b) => b.value === filterBulan)?.short || filterBulan
        : null
    const aLabel = alatOptions.find((a) => a.value === filterAlat)?.label || 'Semua Alat'
    const sLabel = STATUS_OPTIONS.find((s) => s.value === filterStatus)?.label || 'Semua Status'
    return [pLabel, bLabel, aLabel, sLabel].filter(Boolean).join(' • ')
  }, [filterPeriode, filterBulan, filterAlat, filterStatus, alatOptions])

  const trendChartConfig = useMemo(() => {
    const isSingleMonth = filterPeriode !== 'last12' && filterBulan !== 'all'

    if (isSingleMonth) {
      const monthName =
        BULAN_OPTIONS.find((b) => b.value === filterBulan)?.label || filterBulan
      const buckets = [
        { key: 'w1', label: `Minggu 1 (Tgl 1–7) ${monthName}`, shortLabel: 'M1 (1–7)', laik: 0, perlu: 0 },
        { key: 'w2', label: `Minggu 2 (Tgl 8–14) ${monthName}`, shortLabel: 'M2 (8–14)', laik: 0, perlu: 0 },
        { key: 'w3', label: `Minggu 3 (Tgl 15–21) ${monthName}`, shortLabel: 'M3 (15–21)', laik: 0, perlu: 0 },
        { key: 'w4', label: `Minggu 4 (Tgl 22–28) ${monthName}`, shortLabel: 'M4 (22–28)', laik: 0, perlu: 0 },
        { key: 'w5', label: `Minggu 5 (Tgl 29–31) ${monthName}`, shortLabel: 'M5 (29–31)', laik: 0, perlu: 0 },
      ]
      filteredInspections.forEach((row) => {
        const day = Number(row.effectiveDate.slice(8, 10))
        const idx = day <= 7 ? 0 : day <= 14 ? 1 : day <= 21 ? 2 : day <= 28 ? 3 : 4
        if (row.status_hasil === 'Laik') buckets[idx].laik += 1
        else buckets[idx].perlu += 1
      })
      return {
        title: `Tren Inspeksi per Minggu (${monthName})`,
        subtitle: 'Jumlah pemeriksaan masuk per minggu pada bulan terpilih',
        data: buckets,
      }
    }

    if (filterPeriode === 'last12') {
      const map = new Map()
      const buckets = last12Months.map((m) => {
        const item = { key: m.key, label: m.label, shortLabel: m.shortLabel, laik: 0, perlu: 0 }
        map.set(m.key, item)
        return item
      })
      filteredInspections.forEach((row) => {
        const ym = row.effectiveDate.slice(0, 7)
        const target = map.get(ym)
        if (!target) return
        if (row.status_hasil === 'Laik') target.laik += 1
        else target.perlu += 1
      })
      return {
        title: 'Jumlah Inspeksi per Bulan',
        subtitle: 'Rekap jumlah pemeriksaan selama 12 bulan terakhir',
        data: buckets,
      }
    }

    const months = BULAN_OPTIONS.filter((b) => b.value !== 'all')
    const map = new Map()
    const buckets = months.map((m) => {
      const label =
        filterPeriode === 'all' ? `${m.label} (Semua Tahun)` : `${m.label} ${filterPeriode}`
      const item = { key: m.value, label, shortLabel: m.short, laik: 0, perlu: 0 }
      map.set(m.value, item)
      return item
    })
    filteredInspections.forEach((row) => {
      const mo = row.effectiveDate.slice(5, 7)
      const target = map.get(mo)
      if (!target) return
      if (row.status_hasil === 'Laik') target.laik += 1
      else target.perlu += 1
    })
    return {
      title:
        filterPeriode === 'all'
          ? 'Jumlah Inspeksi per Bulan (Gabungan Semua Tahun)'
          : `Jumlah Inspeksi per Bulan (${filterPeriode})`,
      subtitle: 'Jumlah pemeriksaan masuk berdasarkan hasil inspeksi',
      data: buckets,
    }
  }, [filterPeriode, filterBulan, filteredInspections, last12Months])

  const categoryBarData = useMemo(() => {
    const items = dashboardKategoriKeys.map((key, idx) => ({
      key,
      label: getKatLabel(key),
      laik: 0,
      perlu: 0,
      _idx: idx,
    }))
    const map = new Map(items.map((i) => [i.key, i]))
    filteredInspections.forEach((row) => {
      const target = map.get(row.assets?.kategori)
      if (!target) return
      if (row.status_hasil === 'Laik') target.laik += 1
      else target.perlu += 1
    })
    return items
      .sort((a, b) => {
        const diff = b.laik + b.perlu - (a.laik + a.perlu)
        if (diff !== 0) return diff
        if (b.perlu !== a.perlu) return b.perlu - a.perlu
        return a._idx - b._idx
      })
      .map(({ key, label, laik, perlu }) => ({ key, label, laik, perlu }))
  }, [filteredInspections, dashboardKategoriKeys, getKatLabel])

  // Peringatan Kedaluwarsa (Master Aset + Cairan P3K + Kalender Kedaluwarsa kategori dinamis)
  const expiryAlerts = useMemo(() => {
    const alerts = []

    // 1. Dari master aset (mis. tanggal kedaluwarsa APAR)
    assetsByCategory.forEach((a) => {
      const rawDate = a.tgl_kedaluwarsa || a.tanggal_kedaluwarsa || a.tanggal_kadaluarsa
      if (!rawDate) return
      const dateStr = String(rawDate).slice(0, 10)
      if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return
      const daysLeft = getDaysDiff(dateStr, todayStr)
      if (daysLeft <= 60) {
        alerts.push({
          id: `asset-${a.id}`,
          kode: a.kode_alat,
          kategori: a.kategori,
          lokasi: a.lokasi || '-',
          item: a.spesifikasi || a.nama_alat || 'Unit',
          dateStr,
          daysLeft,
        })
      }
    })

    // 2. Dari inspeksi P3K terakhir per kotak
    if (filterAlat === 'semua' || filterAlat === 'p3k') {
      const latestP3kByAsset = new Map()
      enrichedInspections.forEach((row) => {
        if (row.assets?.kategori === 'p3k' && row.asset_id && !latestP3kByAsset.has(row.asset_id)) {
          latestP3kByAsset.set(row.asset_id, row)
        }
      })

      latestP3kByAsset.forEach((row) => {
        const expMap = row.hasil_cek?.kadaluarsa || {}
        Object.entries(expMap).forEach(([namaCairan, expDate]) => {
          if (typeof expDate !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(expDate)) return
          const daysLeft = getDaysDiff(expDate, todayStr)
          if (daysLeft <= 60) {
            alerts.push({
              id: `p3k-${row.asset_id}-${namaCairan}`,
              kode: row.assets?.kode_alat || '-',
              kategori: 'p3k',
              lokasi: row.assets?.lokasi || '-',
              item: namaCairan,
              dateStr: expDate,
              daysLeft,
            })
          }
        })
      })
    }

    // 3. Dari isian kalender kedaluwarsa kategori dinamis
    const latestCustomByAsset = new Map()
    enrichedInspections.forEach((row) => {
      const kat = row.assets?.kategori
      if (filterAlat !== 'semua' && kat !== filterAlat) return
      if (kat === 'p3k') return
      if (row.asset_id && !latestCustomByAsset.has(row.asset_id)) {
        latestCustomByAsset.set(row.asset_id, row)
      }
    })

    latestCustomByAsset.forEach((row) => {
      const tambahan = row.hasil_cek?.isian_tambahan
      if (!tambahan || typeof tambahan !== 'object') return
      Object.entries(tambahan).forEach(([key, info]) => {
        if (!info || typeof info !== 'object') return
        if (String(info.type || '').toLowerCase() !== 'date' || !info.isExpiry) return
        const expDate = typeof info.value === 'string' ? info.value.slice(0, 10) : ''
        if (!/^\d{4}-\d{2}-\d{2}$/.test(expDate)) return
        const daysLeft = getDaysDiff(expDate, todayStr)
        if (daysLeft <= 60) {
          alerts.push({
            id: `custom-${row.asset_id}-${key}`,
            kode: row.assets?.kode_alat || '-',
            kategori: row.assets?.kategori || '-',
            lokasi: row.assets?.lokasi || '-',
            item: String(info.label || key).replace(/:\s*$/, '').trim(),
            dateStr: expDate,
            daysLeft,
          })
        }
      })
    })

    return alerts.sort((a, b) => a.daysLeft - b.daysLeft)
  }, [assetsByCategory, enrichedInspections, filterAlat, todayStr])

  const tableRows = useMemo(() => {
    const q = searchText.trim().toLowerCase()
    if (!q) return filteredInspections
    return filteredInspections.filter((row) => {
      const kode = (row.assets?.kode_alat || '').toLowerCase()
      const lokasi = (row.assets?.lokasi || '').toLowerCase()
      const nama = (row.assets?.nama_alat || '').toLowerCase()
      const katLabel = getKatLabel(row.assets?.kategori).toLowerCase()
      const insp = (row.inspector_name || '').toLowerCase()
      const cat = (row.catatan || '').toLowerCase()
      const extraText = extractIsianTambahan(row)
        .map((item) => `${item.label} ${item.value}`)
        .join(' ')
        .toLowerCase()
      return (
        kode.includes(q) ||
        lokasi.includes(q) ||
        nama.includes(q) ||
        katLabel.includes(q) ||
        insp.includes(q) ||
        cat.includes(q) ||
        extraText.includes(q)
      )
    })
  }, [filteredInspections, searchText, getKatLabel])

  function getAllVisibleChartSpecs() {
    const specs = []
    if (filterAlat === 'semua') {
      specs.push({
        type: 'donut',
        title: 'Status Unit — Semua Alat K3',
        laik: unitStats.overall.laik,
        perlu: unitStats.overall.perlu,
        belum: unitStats.overall.belum,
        statusFilter: filterStatus,
        badgeText: activeFilterLabel,
      })
    } else {
      const s = unitStats.perCategory[filterAlat] || { laik: 0, perlu: 0, belum: 0 }
      specs.push({
        type: 'donut',
        title: `Status Unit — ${getKatLabel(filterAlat)}`,
        laik: s.laik,
        perlu: s.perlu,
        belum: s.belum,
        statusFilter: filterStatus,
        badgeText: activeFilterLabel,
      })
    }

    specs.push({
      type: 'column',
      title: trendChartConfig.title,
      data: trendChartConfig.data,
      badgeText: activeFilterLabel,
    })

    if (filterAlat === 'semua') {
      specs.push({
        type: 'horizontal',
        title: 'Perbandingan Inspeksi per Kategori Alat',
        data: categoryBarData,
        badgeText: activeFilterLabel,
      })
    }

    return specs
  }

  async function handleDownloadSingle(key, spec, filename) {
    setDownloadingKey(key)
    try {
      await exportSingleChartPng(spec, filename)
    } finally {
      setDownloadingKey('')
    }
  }

  async function handleDownloadAll() {
    setDownloadingKey('all')
    try {
      await exportAllChartsPng(getAllVisibleChartSpecs(), activeFilterLabel, todayStr)
    } finally {
      setDownloadingKey('')
    }
  }

  const animKey = `${filterPeriode}-${filterBulan}-${filterAlat}-${filterStatus}`
  const isBusySync = refreshing || syncing
  const visibleExpiry = showAllExpiry ? expiryAlerts : expiryAlerts.slice(0, 6)
  const sudahPct =
    unitStats.overall.total > 0
      ? Math.round((unitStats.overall.sudah / unitStats.overall.total) * 100)
      : 0
  const laikPct =
    unitStats.overall.sudah > 0
      ? Math.round((unitStats.overall.laik / unitStats.overall.sudah) * 100)
      : 0
  const perluPct =
    unitStats.overall.sudah > 0
      ? Math.round((unitStats.overall.perlu / unitStats.overall.sudah) * 100)
      : 0

  const selectedIsSemester =
    filterAlat !== 'semua' && getKatConfig(filterAlat)?.frekuensi === 'semester'

  return (
    <main className="mx-auto max-w-6xl space-y-5 px-3 py-5 sm:space-y-6 sm:px-4 sm:py-7">
      {/* Header & 4 Box Filter */}
      <section className="card-enter relative z-30 rounded-2xl border border-green-100 bg-white p-4 shadow-sm sm:p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <span className="mt-0.5 h-10 w-1.5 shrink-0 rounded-full bg-gradient-to-b from-green-700 to-green-500" />
            <div>
              <h1 className="text-lg font-bold tracking-tight text-slate-900 sm:text-2xl">
                Dashboard Monitoring Inspeksi K3
              </h1>
              <p className="text-xs text-slate-500 sm:text-sm">
                Rekapitulasi kondisi {dashboardKategoriKeys.length} jenis peralatan &amp; fasilitas K3
                {isBusySync ? (
                  <span className="ml-2 inline-flex items-center gap-1 text-emerald-700">
                    • Sinkronisasi data...
                  </span>
                ) : (
                  lastUpdated && (
                    <span className="ml-2 inline-flex items-center gap-1 text-green-700">
                      • Diperbarui {lastUpdated}
                    </span>
                  )
                )}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={handleRefresh}
              disabled={refreshing}
              title="Refresh data dari Supabase tanpa memuat ulang halaman"
              className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:border-green-300 hover:bg-green-50 hover:text-green-800 active:scale-95 disabled:opacity-60 sm:text-sm"
            >
              <RefreshCw className={`h-4 w-4 ${isBusySync ? 'animate-spin text-green-700' : ''}`} />
              <span>{refreshing ? 'Memuat...' : 'Refresh'}</span>
            </button>

            <button
              type="button"
              onClick={handleDownloadAll}
              disabled={downloadingKey === 'all'}
              className="inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-green-700 to-green-800 px-4 py-2 text-xs font-semibold text-white shadow-sm shadow-green-900/15 transition hover:from-green-800 hover:to-green-900 active:scale-95 disabled:opacity-60 sm:flex-none sm:text-sm"
            >
              {downloadingKey === 'all' ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Download className="h-4 w-4" />
              )}
              <span>{downloadingKey === 'all' ? 'Menyiapkan...' : 'Unduh Grafik'}</span>
            </button>
          </div>
        </div>

        {/* Filter Bar */}
        <div className="mt-4 border-t border-slate-100 pt-4">
          <div className="mb-2.5 flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600">
              <Filter className="h-3.5 w-3.5 text-green-700" />
              Filter Data
            </span>
            {isFilterModified && (
              <button
                type="button"
                onClick={handleResetFilters}
                className="inline-flex items-center gap-1 text-xs font-semibold text-green-700 hover:text-green-900"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reset Filter
              </button>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
            <div>
              <span className="mb-1 block text-[11px] font-medium text-slate-500">
                Periode / Tahun
              </span>
              <CustomSelect
                value={filterPeriode}
                options={periodeOptions}
                onChange={handlePeriodeChange}
                align="left"
                shape="pill"
                ariaLabel="Filter periode atau tahun"
                buttonClassName="min-h-10 text-xs sm:text-sm"
              />
            </div>

            <div
              title={
                filterPeriode === 'last12'
                  ? 'Pilih Tahun tertentu atau Semua Tahun untuk mengaktifkan filter bulan'
                  : 'Pilih bulan'
              }
            >
              <span className="mb-1 block text-[11px] font-medium text-slate-500">Bulan</span>
              <CustomSelect
                value={filterBulan}
                options={BULAN_OPTIONS}
                disabled={filterPeriode === 'last12'}
                onChange={(val) => {
                  setFilterBulan(val)
                  setVisibleRows(15)
                }}
                align="right"
                shape="pill"
                ariaLabel="Filter bulan"
                buttonClassName="min-h-10 text-xs sm:text-sm"
              />
            </div>

            <div>
              <span className="mb-1 block text-[11px] font-medium text-slate-500">
                Jenis Alat
              </span>
              <CustomSelect
                value={filterAlat}
                options={alatOptions}
                onChange={(val) => {
                  setFilterAlat(val)
                  setVisibleRows(15)
                }}
                align="left"
                shape="pill"
                ariaLabel="Filter jenis alat"
                buttonClassName="min-h-10 text-xs sm:text-sm"
              />
            </div>

            <div>
              <span className="mb-1 block text-[11px] font-medium text-slate-500">
                Status Hasil
              </span>
              <CustomSelect
                value={filterStatus}
                options={STATUS_OPTIONS}
                onChange={(val) => {
                  setFilterStatus(val)
                  setVisibleRows(15)
                }}
                align="right"
                shape="pill"
                ariaLabel="Filter status hasil"
                buttonClassName="min-h-10 text-xs sm:text-sm"
              />
            </div>
          </div>

          {filterPeriode === 'last12' && (
            <p className="mt-2 text-[11px] text-slate-400">
              Pilih <strong>Semua Tahun</strong> atau tahun spesifik (mis.{' '}
              <strong>Tahun {currentYear}</strong>) untuk mengaktifkan filter bulan tertentu.
            </p>
          )}
        </div>
      </section>

      {fetchError && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          <span className="inline-flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            {fetchError}
          </span>
          <button
            type="button"
            onClick={handleRefresh}
            className="rounded-lg bg-red-600 px-3 py-1 text-xs font-semibold text-white hover:bg-red-700"
          >
            Coba Lagi
          </button>
        </div>
      )}

      {/* 5 Kartu KPI dengan Animasi Angka dari 0 */}
      <section className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        <div className="card-enter col-span-2 flex flex-col justify-between rounded-2xl bg-gradient-to-br from-green-800 to-green-700 p-4 text-white shadow-sm sm:col-span-1">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[11px] font-bold uppercase tracking-wider text-green-100">
              Total Aset
            </p>
            <Layers className="h-4 w-4 text-green-200" />
          </div>
          <p className="mt-2 text-3xl font-bold tabular-nums">
            <AnimatedNumber value={unitStats.overall.total} />
          </p>
          <p className="mt-1 text-[11px] text-green-100">
            {filterAlat === 'semua'
              ? `${dashboardKategoriKeys.length} kategori alat K3`
              : `${getKatLabel(filterAlat)}${
                  selectedIsSemester ? ` • ${getKatFrekuensi(filterAlat)}` : ''
                }`}
          </p>
        </div>

        <div
          className="card-enter flex flex-col justify-between rounded-2xl border border-teal-200 bg-teal-50/80 p-4"
          style={{ animationDelay: '40ms' }}
        >
          <div className="flex items-center justify-between gap-2">
            <p className="text-[11px] font-bold uppercase tracking-wider text-teal-800">
              Sudah Dicek
            </p>
            <ClipboardCheck className="h-4 w-4 text-teal-700" />
          </div>
          <p className="mt-2 text-2xl font-bold tabular-nums text-teal-900 sm:text-3xl">
            <AnimatedNumber value={unitStats.overall.sudah} />
            <span className="ml-1.5 text-xs font-semibold text-teal-700">
              (<AnimatedNumber value={sudahPct} suffix="%" />)
            </span>
          </p>
          <p className="mt-1 text-[11px] text-teal-700">
            <AnimatedNumber value={periodInspections.length} /> riwayat inspeksi
          </p>
        </div>

        <div
          className="card-enter flex flex-col justify-between rounded-2xl border border-green-200 bg-green-50 p-4"
          style={{ animationDelay: '80ms' }}
        >
          <div className="flex w-full items-center justify-between gap-2">
            <p className="text-[11px] font-bold uppercase tracking-wider text-green-800">Laik</p>
            <CheckCircle2 className="h-4 w-4 text-green-700" />
          </div>
          <p className="mt-2 text-2xl font-bold tabular-nums text-green-800 sm:text-3xl">
            <AnimatedNumber value={unitStats.overall.laik} />
            <span className="ml-1.5 text-xs font-semibold text-green-700">
              (<AnimatedNumber value={laikPct} suffix="%" />)
            </span>
          </p>
          <p className="mt-1 text-[11px] text-green-700">
            <AnimatedNumber value={unitStats.laikTx} /> cek laik
          </p>
        </div>

        <div
          className="card-enter flex flex-col justify-between rounded-2xl border border-red-200 bg-red-50/90 p-4"
          style={{ animationDelay: '120ms' }}
        >
          <div className="flex w-full items-center justify-between gap-2">
            <p className="text-[11px] font-bold uppercase tracking-wider text-red-700">
              Perlu Perbaikan
            </p>
            <AlertTriangle className="h-4 w-4 text-red-600" />
          </div>
          <p className="mt-2 text-2xl font-bold tabular-nums text-red-700 sm:text-3xl">
            <AnimatedNumber value={unitStats.overall.perlu} />
            <span className="ml-1.5 text-xs font-semibold text-red-600">
              (<AnimatedNumber value={perluPct} suffix="%" />)
            </span>
          </p>
          <p className="mt-1 text-[11px] text-red-600">
            <AnimatedNumber value={unitStats.perluTx} /> cek temuan
          </p>
        </div>

        <div
          className="card-enter flex flex-col justify-between rounded-2xl border border-amber-200 bg-amber-50/90 p-4"
          style={{ animationDelay: '160ms' }}
        >
          <div className="flex items-center justify-between gap-2">
            <p className="text-[11px] font-bold uppercase tracking-wider text-amber-800">
              Belum Dicek
            </p>
            <Clock className="h-4 w-4 text-amber-700" />
          </div>
          <p className="mt-2 text-2xl font-bold tabular-nums text-amber-900 sm:text-3xl">
            <AnimatedNumber value={unitStats.overall.belum} />
          </p>
          <p className="mt-1 text-[11px] text-amber-700">Unit belum dicek</p>
        </div>
      </section>

      <InspectionCompliancePanel
        assets={assets}
        inspections={enrichedInspections}
        labelMap={categoryLookup.labelMap}
        kategoriKeys={dashboardKategoriKeys}
      />

      {/* Status Unit: 1 Donut Total + 1 Kartu Ringkasan Kategori */}
      {filterAlat === 'semua' ? (
        <section className="space-y-4">
          <DonutChartCard
            title="Status Semua Unit K3"
            subtitle={`${unitStats.overall.total} unit terdaftar dari ${dashboardKategoriKeys.length} kategori`}
            laik={unitStats.overall.laik}
            perlu={unitStats.overall.perlu}
            belum={unitStats.overall.belum}
            statusFilter={filterStatus}
            badgeText={activeFilterLabel}
            expanded
            animationKey={`all-${animKey}`}
            downloading={downloadingKey === 'donut-all'}
            onDownload={() =>
              handleDownloadSingle(
                'donut-all',
                {
                  type: 'donut',
                  title: 'Status Unit — Semua Alat K3',
                  laik: unitStats.overall.laik,
                  perlu: unitStats.overall.perlu,
                  belum: unitStats.overall.belum,
                  statusFilter: filterStatus,
                  badgeText: activeFilterLabel,
                },
                `status-semua-alat-${todayStr}.png`
              )
            }
          />

          <div className="card-enter rounded-2xl border border-green-100 bg-white p-4 shadow-sm sm:p-5">
            <div className="mb-3.5 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span className="h-5 w-1 rounded-full bg-green-700" />
                <div>
                  <h2 className="text-sm font-bold text-slate-900 sm:text-base">
                    Ringkasan per Kategori ({dashboardKategoriKeys.length})
                  </h2>
                  <p className="text-[11px] text-slate-500">
                    Klik kategori untuk melihat grafik dan riwayat khusus alat tersebut
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-3 text-[11px] font-semibold text-slate-600">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-green-600" /> Laik
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-red-500" /> Perbaikan
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-amber-300" /> Belum Dicek
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
              {dashboardKategoriKeys.map((kat) => {
                const s = unitStats.perCategory[kat] || {
                  total: 0,
                  laik: 0,
                  perlu: 0,
                  belum: 0,
                  sudah: 0,
                }
                const isSemester = getKatConfig(kat)?.frekuensi === 'semester'
                const laikW = s.total > 0 ? (s.laik / s.total) * 100 : 0
                const perluW = s.total > 0 ? (s.perlu / s.total) * 100 : 0
                const belumW = s.total > 0 ? (s.belum / s.total) * 100 : 0

                return (
                  <button
                    key={kat}
                    type="button"
                    onClick={() => {
                      setFilterAlat(kat)
                      setVisibleRows(15)
                    }}
                    className="group flex flex-col justify-between rounded-xl border border-slate-200/80 bg-slate-50/50 p-3 text-left transition hover:border-green-300 hover:bg-green-50/50 active:scale-[0.99]"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-xs font-bold text-slate-900 group-hover:text-green-900">
                            {getKatLabel(kat)}
                          </span>
                          {isSemester && (
                            <span className="shrink-0 rounded-full bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800 ring-1 ring-inset ring-amber-200">
                              {getKatFrekuensi(kat)}
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 text-[11px] text-slate-500">
                          {s.total > 0 ? (
                            <>
                              <strong className="text-slate-700">{s.sudah}</strong>/{s.total} unit
                              dicek
                            </>
                          ) : (
                            'Belum ada unit terdaftar'
                          )}
                        </p>
                      </div>
                      <ChevronRight className="mt-0.5 h-4 w-4 shrink-0 text-slate-400 transition group-hover:translate-x-0.5 group-hover:text-green-700" />
                    </div>

                    <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
                      {s.total > 0 && (
                        <div className="flex h-full w-full">
                          <div
                            className="bg-green-600 transition-all duration-700 ease-out"
                            style={{ width: `${laikW}%` }}
                          />
                          <div
                            className="bg-red-500 transition-all duration-700 ease-out"
                            style={{ width: `${perluW}%` }}
                          />
                          <div
                            className="bg-amber-300 transition-all duration-700 ease-out"
                            style={{ width: `${belumW}%` }}
                          />
                        </div>
                      )}
                    </div>

                    <div className="mt-1.5 flex items-center justify-between text-[10px] font-semibold tabular-nums">
                      <span className="text-green-700">{s.laik} Laik</span>
                      <span className={s.perlu > 0 ? 'text-red-600' : 'text-slate-400'}>
                        {s.perlu} Temuan
                      </span>
                      <span className={s.belum > 0 ? 'text-amber-700' : 'text-slate-400'}>
                        {s.belum} Belum
                      </span>
                    </div>
                  </button>
                )
              })}
            </div>
          </div>
        </section>
      ) : (
        <section className="space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => {
                setFilterAlat('semua')
                setVisibleRows(15)
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-green-200 bg-white px-3 py-1.5 text-xs font-semibold text-green-800 transition hover:bg-green-50"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Kembali ke semua {dashboardKategoriKeys.length} kategori
            </button>
            {selectedIsSemester && (
              <span className="inline-flex items-center rounded-full bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-800 ring-1 ring-inset ring-amber-200">
                Frekuensi inspeksi: {getKatFrekuensi(filterAlat)} (2× setahun)
              </span>
            )}
          </div>

          <DonutChartCard
            title={`Status ${getKatLabel(filterAlat)}`}
            subtitle={`${unitStats.perCategory[filterAlat]?.total || 0} unit terdaftar • Frekuensi: ${getKatFrekuensi(filterAlat)}`}
            laik={unitStats.perCategory[filterAlat]?.laik || 0}
            perlu={unitStats.perCategory[filterAlat]?.perlu || 0}
            belum={unitStats.perCategory[filterAlat]?.belum || 0}
            statusFilter={filterStatus}
            badgeText={activeFilterLabel}
            expanded
            animationKey={`${filterAlat}-${animKey}`}
            downloading={downloadingKey === `donut-${filterAlat}`}
            onDownload={() => {
              const s = unitStats.perCategory[filterAlat] || { laik: 0, perlu: 0, belum: 0 }
              handleDownloadSingle(
                `donut-${filterAlat}`,
                {
                  type: 'donut',
                  title: `Status Unit — ${getKatLabel(filterAlat)}`,
                  laik: s.laik,
                  perlu: s.perlu,
                  belum: s.belum,
                  statusFilter: filterStatus,
                  badgeText: activeFilterLabel,
                },
                `status-${filterAlat}-${todayStr}.png`
              )
            }}
          />
        </section>
      )}

      {/* Grafik Utama Tren Inspeksi per Bulan / Minggu */}
      <section>
        <StackedColumnChart
          title={trendChartConfig.title}
          subtitle={trendChartConfig.subtitle}
          badgeText={activeFilterLabel}
          data={trendChartConfig.data}
          animationKey={`trend-${animKey}`}
          downloading={downloadingKey === 'trend'}
          onDownload={() =>
            handleDownloadSingle(
              'trend',
              {
                type: 'column',
                title: trendChartConfig.title,
                data: trendChartConfig.data,
                badgeText: activeFilterLabel,
              },
              `tren-inspeksi-${todayStr}.png`
            )
          }
        />
      </section>

      {/* Grafik Perbandingan Kategori Alat (Grafik Lokasi telah dihapus) */}
      {filterAlat === 'semua' && (
        <section>
          <HorizontalStackedBarChart
            title="Perbandingan Inspeksi per Alat"
            subtitle="Total inspeksi masuk menurut kategori alat"
            badgeText={activeFilterLabel}
            data={categoryBarData}
            animationKey={`cat-${animKey}`}
            downloading={downloadingKey === 'category'}
            onDownload={() =>
              handleDownloadSingle(
                'category',
                {
                  type: 'horizontal',
                  title: 'Perbandingan Inspeksi per Kategori Alat',
                  data: categoryBarData,
                  badgeText: activeFilterLabel,
                },
                `perbandingan-alat-${todayStr}.png`
              )
            }
          />
        </section>
      )}

      {/* Panel Peringatan Kedaluwarsa */}
      <section className="card-enter rounded-2xl border border-green-100 bg-white p-4 shadow-sm sm:p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <span
              className={`h-5 w-1 rounded-full ${
                expiryAlerts.length > 0 ? 'bg-amber-500' : 'bg-green-700'
              }`}
            />
            <h2 className="text-sm font-bold text-slate-900 sm:text-base">
              Peringatan Kedaluwarsa (≤ 60 Hari)
            </h2>
            <span
              className={`rounded-full px-2 py-0.5 text-xs font-bold ${
                expiryAlerts.length > 0
                  ? 'bg-amber-100 text-amber-800'
                  : 'bg-green-100 text-green-800'
              }`}
            >
              <AnimatedNumber value={expiryAlerts.length} />
            </span>
          </div>
          <span className="text-[11px] text-slate-500">
            Dari master alat, cairan Kotak P3K, &amp; kalender kedaluwarsa kategori terbaru
          </span>
        </div>

        {expiryAlerts.length === 0 ? (
          <div className="flex items-center gap-2 rounded-xl border border-green-100 bg-green-50/70 px-3.5 py-2.5 text-xs font-medium text-green-800 sm:text-sm">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-green-700" />
            <span>Tidak ada alat atau cairan yang kedaluwarsa dalam 60 hari ke depan.</span>
          </div>
        ) : (
          <div className="space-y-2">
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {visibleExpiry.map((al) => {
                const isExpired = al.daysLeft < 0
                return (
                  <Link
                    key={al.id}
                    to={`/alat/${al.kode}`}
                    className={`flex flex-col justify-between rounded-xl border p-3 transition hover:shadow-xs ${
                      isExpired
                        ? 'border-red-200 bg-red-50/70 hover:border-red-300'
                        : 'border-amber-200 bg-amber-50/70 hover:border-amber-300'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate text-xs font-bold text-slate-900">
                          {al.kode} • {al.item}
                        </p>
                        <p className="truncate text-[11px] text-slate-600">{al.lokasi}</p>
                      </div>
                      <span
                        className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                          isExpired ? 'bg-red-600 text-white' : 'bg-amber-200 text-amber-900'
                        }`}
                      >
                        {isExpired ? 'Lewat Batas' : `${al.daysLeft} hari`}
                      </span>
                    </div>
                    <p className="mt-2 text-[11px] font-medium text-slate-700">
                      Tgl kedaluwarsa: {formatTanggalID(al.dateStr)}
                    </p>
                  </Link>
                )
              })}
            </div>

            {expiryAlerts.length > 6 && (
              <button
                type="button"
                onClick={() => setShowAllExpiry((prev) => !prev)}
                className="text-xs font-semibold text-green-700 hover:underline"
              >
                {showAllExpiry
                  ? 'Ringkas peringatan'
                  : `Lihat semua ${expiryAlerts.length} peringatan`}
              </button>
            )}
          </div>
        )}
      </section>

      {/* Daftar Riwayat Inspeksi */}
      <section
        id="daftar-inspeksi"
        className="card-enter scroll-mt-20 overflow-hidden rounded-2xl border border-green-100 bg-white shadow-sm"
      >
        <div className="flex flex-col gap-3 bg-gradient-to-r from-green-800 to-green-700 px-4 py-3.5 text-white sm:flex-row sm:items-center sm:justify-between sm:px-5">
          <div className="flex items-center gap-2">
            <h2 className="text-sm font-bold sm:text-base">
              Daftar Riwayat Inspeksi (<AnimatedNumber value={tableRows.length} />)
            </h2>
          </div>

          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-green-200" />
            <input
              type="text"
              value={searchText}
              onChange={(e) => {
                setSearchText(e.target.value)
                setVisibleRows(15)
              }}
              placeholder="Cari kode, alat, lokasi, inspektor..."
              className="min-h-9 w-full rounded-xl border border-white/20 bg-white/15 py-1.5 pl-9 pr-3 text-xs text-white placeholder:text-green-100/80 focus:border-white/50 focus:bg-white/20 focus:outline-none sm:text-sm"
            />
          </div>
        </div>

        {syncing && inspections.length === 0 ? (
          <div className="flex items-center justify-center gap-2 px-4 py-12 text-sm text-slate-500">
            <Loader2 className="h-4 w-4 animate-spin text-emerald-600" />
            <span>Mengambil riwayat inspeksi terbaru...</span>
          </div>
        ) : tableRows.length === 0 ? (
          <div className="px-4 py-12 text-center text-sm text-slate-500">
            Tidak ada data inspeksi yang cocok dengan filter saat ini.
          </div>
        ) : (
          <>
            {/* Desktop Table */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-green-100 bg-green-50/70 text-[11px] font-bold uppercase tracking-wider text-green-900">
                  <tr>
                    <th className="px-4 py-3">Tanggal</th>
                    <th className="px-4 py-3">Alat &amp; Lokasi</th>
                    <th className="px-4 py-3">Inspektor</th>
                    <th className="px-4 py-3">Status &amp; Ringkasan</th>
                    <th className="px-4 py-3 text-right">Bukti &amp; TTD</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {tableRows.slice(0, visibleRows).map((row) => {
                    const kode = row.assets?.kode_alat || '-'
                    const kat = row.assets?.kategori
                    const isSemester = getKatConfig(kat)?.frekuensi === 'semester'
                    const ttdUrl = row.hasil_cek?.tanda_tangan_url || null
                    const temuan = ringkasTemuan(row, todayStr, categoryLookup.configMap)
                    const isianTambahan = extractIsianTambahan(row)
                    const isLaik = row.status_hasil === 'Laik'

                    return (
                      <tr key={row.id} className="align-top transition hover:bg-green-50/35">
                        <td className="whitespace-nowrap px-4 py-3 text-xs font-medium text-slate-700">
                          {row.effectiveDate ? formatTanggalID(row.effectiveDate) : '-'}
                        </td>
                        <td className="px-4 py-3">
                          <Link
                            to={`/alat/${kode}`}
                            className="inline-flex items-center gap-1 font-bold text-green-800 hover:underline"
                          >
                            {kode}
                            <ExternalLink className="h-3 w-3 opacity-60" />
                          </Link>
                          <div className="flex flex-wrap items-center gap-1.5 text-xs font-medium text-slate-700">
                            <span>
                              {getKatLabel(kat)}
                              {row.hasil_cek?.tipe_kotak
                                ? ` • Tipe ${row.hasil_cek.tipe_kotak}`
                                : ''}
                            </span>
                            {isSemester && (
                              <span className="rounded-full bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800 ring-1 ring-inset ring-amber-200">
                                {getKatFrekuensi(kat)}
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-slate-500">{row.assets?.lokasi || '-'}</p>
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-xs font-medium text-slate-700">
                          {row.inspector_name || '-'}
                        </td>
                        <td className="max-w-xs px-4 py-3">
                          <span
                            className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                              isLaik ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-700'
                            }`}
                          >
                            {row.status_hasil}
                          </span>
                          {temuan.length > 0 && (
                            <p className="mt-1.5 line-clamp-2 text-xs text-red-700">
                              Temuan: {temuan.join(', ')}
                            </p>
                          )}
                          {isianTambahan.length > 0 && (
                            <div className="mt-1 space-y-0.5 text-xs text-slate-600">
                              {isianTambahan.map((extra) => (
                                <p key={extra.key} className="line-clamp-2">
                                  <span className="font-semibold text-slate-700">
                                    {extra.label}:
                                  </span>{' '}
                                  {extra.value}
                                </p>
                              ))}
                            </div>
                          )}
                          {row.catatan && (
                            <p className="mt-1 line-clamp-2 text-xs text-slate-500">
                              {row.catatan}
                            </p>
                          )}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            {row.foto_url && (
                              <button
                                type="button"
                                onClick={() =>
                                  setLightboxMedia({
                                    url: row.foto_url,
                                    title: `Foto Bukti — ${kode}`,
                                    subtitle: `${row.inspector_name || '-'} • ${
                                      row.effectiveDate ? formatTanggalID(row.effectiveDate) : '-'
                                    }`,
                                    filename: `foto-${kode}-${row.effectiveDate || 'cek'}.jpg`,
                                    isSignature: false,
                                  })
                                }
                                className="inline-flex items-center gap-1 rounded-lg border border-green-200 bg-green-50 px-2.5 py-1.5 text-xs font-semibold text-green-800 transition hover:bg-green-100"
                              >
                                <ImageIcon className="h-3.5 w-3.5" />
                                Foto
                              </button>
                            )}
                            {ttdUrl && (
                              <button
                                type="button"
                                onClick={() =>
                                  setLightboxMedia({
                                    url: ttdUrl,
                                    title: `Tanda Tangan — ${row.inspector_name || kode}`,
                                    subtitle: `${kode} • ${
                                      row.effectiveDate ? formatTanggalID(row.effectiveDate) : '-'
                                    }`,
                                    filename: `ttd-${kode}-${row.effectiveDate || 'cek'}.png`,
                                    isSignature: true,
                                  })
                                }
                                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100"
                              >
                                <PenTool className="h-3.5 w-3.5" />
                                TTD
                              </button>
                            )}
                            {!row.foto_url && !ttdUrl && (
                              <span className="text-xs text-slate-400">-</span>
                            )}
                          </div>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile Card List */}
            <div className="divide-y divide-slate-100 md:hidden">
              {tableRows.slice(0, visibleRows).map((row) => {
                const kode = row.assets?.kode_alat || '-'
                const kat = row.assets?.kategori
                const isSemester = getKatConfig(kat)?.frekuensi === 'semester'
                const ttdUrl = row.hasil_cek?.tanda_tangan_url || null
                const temuan = ringkasTemuan(row, todayStr, categoryLookup.configMap)
                const isianTambahan = extractIsianTambahan(row)
                const isLaik = row.status_hasil === 'Laik'

                return (
                  <div key={row.id} className="space-y-2.5 p-4">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-[11px] font-medium text-slate-400">
                          {row.effectiveDate ? formatTanggalID(row.effectiveDate) : '-'}
                        </p>
                        <Link
                          to={`/alat/${kode}`}
                          className="inline-flex items-center gap-1 text-sm font-bold text-green-800 hover:underline"
                        >
                          {kode}
                          <ExternalLink className="h-3 w-3 opacity-60" />
                        </Link>
                        <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-600">
                          <span>
                            {getKatLabel(kat)}
                            {row.hasil_cek?.tipe_kotak ? ` Tipe ${row.hasil_cek.tipe_kotak}` : ''} •{' '}
                            {row.assets?.lokasi || '-'}
                          </span>
                          {isSemester && (
                            <span className="rounded-full bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800 ring-1 ring-inset ring-amber-200">
                              {getKatFrekuensi(kat)}
                            </span>
                          )}
                        </div>
                      </div>
                      <span
                        className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                          isLaik ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-700'
                        }`}
                      >
                        {row.status_hasil}
                      </span>
                    </div>

                    <p className="text-xs text-slate-600">
                      Inspektor:{' '}
                      <strong className="text-slate-800">{row.inspector_name || '-'}</strong>
                    </p>

                    {temuan.length > 0 && (
                      <div className="rounded-lg border border-red-100 bg-red-50/80 px-3 py-2 text-xs text-red-700">
                        <span className="font-semibold">Temuan:</span> {temuan.join(', ')}
                      </div>
                    )}

                    {isianTambahan.length > 0 && (
                      <div className="space-y-0.5 rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-600">
                        {isianTambahan.map((extra) => (
                          <p key={extra.key}>
                            <span className="font-semibold text-slate-700">{extra.label}:</span>{' '}
                            {extra.value}
                          </p>
                        ))}
                      </div>
                    )}

                    {row.catatan && (
                      <p className="line-clamp-2 rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-600">
                        {row.catatan}
                      </p>
                    )}

                    <div className="flex flex-wrap gap-2 pt-0.5">
                      {row.foto_url && (
                        <button
                          type="button"
                          onClick={() =>
                            setLightboxMedia({
                              url: row.foto_url,
                              title: `Foto Bukti — ${kode}`,
                              subtitle: `${row.inspector_name || '-'} • ${
                                row.effectiveDate ? formatTanggalID(row.effectiveDate) : '-'
                              }`,
                              filename: `foto-${kode}-${row.effectiveDate || 'cek'}.jpg`,
                              isSignature: false,
                            })
                          }
                          className="inline-flex min-h-10 flex-1 items-center justify-center gap-1.5 rounded-xl border border-green-200 bg-green-50 px-3 text-xs font-semibold text-green-800 active:scale-95"
                        >
                          <ImageIcon className="h-4 w-4" />
                          Lihat Foto
                        </button>
                      )}
                      {ttdUrl && (
                        <button
                          type="button"
                          onClick={() =>
                            setLightboxMedia({
                              url: ttdUrl,
                              title: `Tanda Tangan — ${row.inspector_name || kode}`,
                              subtitle: `${kode} • ${
                                row.effectiveDate ? formatTanggalID(row.effectiveDate) : '-'
                              }`,
                              filename: `ttd-${kode}-${row.effectiveDate || 'cek'}.png`,
                              isSignature: true,
                            })
                          }
                          className="inline-flex min-h-10 flex-1 items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-semibold text-slate-700 active:scale-95"
                        >
                          <PenTool className="h-4 w-4" />
                          Lihat TTD
                        </button>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>

            {tableRows.length > visibleRows && (
              <div className="border-t border-slate-100 bg-slate-50/50 p-3 text-center">
                <button
                  type="button"
                  onClick={() => setVisibleRows((prev) => prev + 15)}
                  className="inline-flex min-h-10 items-center justify-center rounded-xl border border-green-200 bg-white px-4 py-2 text-xs font-semibold text-green-800 transition hover:bg-green-50"
                >
                  Tampilkan lebih banyak (sisa {tableRows.length - visibleRows})
                </button>
              </div>
            )}
          </>
        )}
      </section>

      <MediaLightbox media={lightboxMedia} onClose={() => setLightboxMedia(null)} />
    </main>
  )
}