import { KATEGORI_LABEL, getEquipmentConfig, getFrekuensiLabel } from './helpers'

export const BULAN_OPTIONS_TRACKING = [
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

const DEFAULT_LOGO_URL = `${import.meta.env.BASE_URL}logo-clariant.jpeg`

export function toLocalDateStr(dateObj) {
  const y = dateObj.getFullYear()
  const m = String(dateObj.getMonth() + 1).padStart(2, '0')
  const d = String(dateObj.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

export function getTodayLocalStr() {
  return toLocalDateStr(new Date())
}

export function getCurrentYearMonth() {
  const now = new Date()
  return {
    year: String(now.getFullYear()),
    month: String(now.getMonth() + 1).padStart(2, '0'),
  }
}

export function getMonthNameID(monthStr) {
  const m = String(monthStr).padStart(2, '0')
  return BULAN_OPTIONS_TRACKING.find((b) => b.value === m)?.label || m
}

export function getEffectiveInspectionDate(row) {
  if (typeof row?.effectiveDate === 'string' && /^\d{4}-\d{2}-\d{2}/.test(row.effectiveDate)) {
    return row.effectiveDate.slice(0, 10)
  }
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

export function getPeriodInfo(year, monthStr, kategori) {
  const y = String(year)
  const m = String(monthStr).padStart(2, '0')
  const monthNum = Number(m)
  const isSemester = getEquipmentConfig(kategori)?.frekuensi === 'semester'

  if (isSemester) {
    const isS1 = monthNum <= 6
    return {
      isSemester: true,
      semester: isS1 ? 1 : 2,
      startYm: isS1 ? `${y}-01` : `${y}-07`,
      endYm: isS1 ? `${y}-06` : `${y}-12`,
      periodLabel: isS1 ? `S1 ${y} (Jan–Jun)` : `S2 ${y} (Jul–Des)`,
    }
  }

  return {
    isSemester: false,
    semester: null,
    startYm: `${y}-${m}`,
    endYm: `${y}-${m}`,
    periodLabel: `${getMonthNameID(m)} ${y}`,
  }
}

function isInactiveAsset(asset) {
  const s = String(asset?.status || '').trim().toLowerCase()
  return (
    s === 'nonaktif' ||
    s === 'tidak aktif' ||
    s === 'inactive' ||
    s === 'retired' ||
    s === 'dihapus'
  )
}

function getDaysDiffFromToday(dateStr, todayStr) {
  if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return null
  const tTarget = new Date(`${dateStr}T00:00:00`).getTime()
  const tToday = new Date(`${todayStr}T00:00:00`).getTime()
  return Math.round((tToday - tTarget) / 86400000)
}

export function buildComplianceReport({
  assets = [],
  inspections = [],
  year,
  month,
}) {
  const y = String(year)
  const m = String(month).padStart(2, '0')
  const todayStr = getTodayLocalStr()

  // Urutkan inspeksi dari terbaru ke terlama berdasarkan tanggal efektif
  const sortedInspections = inspections
    .map((row) => ({
      ...row,
      _effDate: getEffectiveInspectionDate(row),
    }))
    .filter((row) => row.asset_id && row._effDate)
    .sort((a, b) => {
      if (b._effDate !== a._effDate) return b._effDate.localeCompare(a._effDate)
      return String(b.tanggal_inspeksi || '').localeCompare(String(a.tanggal_inspeksi || ''))
    })

  // Kelompokkan per asset_id agar pencarian O(1)
  const inspectionsByAsset = new Map()
  sortedInspections.forEach((row) => {
    if (!inspectionsByAsset.has(row.asset_id)) {
      inspectionsByAsset.set(row.asset_id, [])
    }
    inspectionsByAsset.get(row.asset_id).push(row)
  })

  const activeAssets = assets.filter((a) => !isInactiveAsset(a))
  const excludedCount = assets.length - activeAssets.length

  const items = activeAssets.map((asset) => {
    const kategori = asset.kategori || ''
    const period = getPeriodInfo(y, m, kategori)
    const history = inspectionsByAsset.get(asset.id) || []
    const latestEver = history[0] || null
    const latestInPeriod =
      history.find((r) => {
        const ym = r._effDate.slice(0, 7)
        return ym >= period.startYm && ym <= period.endYm
      }) || null

    const checked = Boolean(latestInPeriod)
    const statusInPeriod = latestInPeriod
      ? latestInPeriod.status_hasil || 'Laik'
      : 'Belum Diinspeksi'

    return {
      asset,
      assetId: asset.id,
      kode: asset.kode_alat || '-',
      nama: asset.nama_alat || '-',
      lokasi: asset.lokasi || '-',
      kategori,
      kategoriLabel: KATEGORI_LABEL[kategori] || kategori || '-',
      isSemester: period.isSemester,
      frekuensiLabel: getFrekuensiLabel(kategori),
      periodLabel: period.periodLabel,
      checked,
      statusInPeriod,
      checkedDate: latestInPeriod?._effDate || null,
      inspectorName: latestInPeriod?.inspector_name || null,
      lastCheckedEver: latestEver?._effDate || null,
      daysSinceLastCheck: latestEver ? getDaysDiffFromToday(latestEver._effDate, todayStr) : null,
    }
  })

  // Urutkan: Belum Dicek -> Perlu Perbaikan -> Laik, lalu berdasarkan kategori & kode
  const rank = (item) => {
    if (!item.checked) return 0
    if (String(item.statusInPeriod).toLowerCase() !== 'laik') return 1
    return 2
  }
  items.sort((a, b) => {
    const rDiff = rank(a) - rank(b)
    if (rDiff !== 0) return rDiff
    const katDiff = a.kategoriLabel.localeCompare(b.kategoriLabel, 'id')
    if (katDiff !== 0) return katDiff
    return a.kode.localeCompare(b.kode, 'id')
  })

  let checked = 0
  let unchecked = 0
  let laik = 0
  let perlu = 0
  let monthlyTotal = 0
  let monthlyUnchecked = 0
  let semesterTotal = 0
  let semesterUnchecked = 0

  items.forEach((it) => {
    if (it.isSemester) {
      semesterTotal += 1
      if (!it.checked) semesterUnchecked += 1
    } else {
      monthlyTotal += 1
      if (!it.checked) monthlyUnchecked += 1
    }

    if (it.checked) {
      checked += 1
      if (String(it.statusInPeriod).toLowerCase() === 'laik') laik += 1
      else perlu += 1
    } else {
      unchecked += 1
    }
  })

  const total = items.length
  const compliancePct = total > 0 ? Math.round((checked / total) * 100) : 0

  return {
    items,
    summary: {
      total,
      checked,
      unchecked,
      laik,
      perlu,
      compliancePct,
      monthlyTotal,
      monthlyUnchecked,
      semesterTotal,
      semesterUnchecked,
      excludedCount,
    },
    monthLabel: `${getMonthNameID(m)} ${y}`,
    semesterLabel: Number(m) <= 6 ? `S1 ${y} (Jan–Jun)` : `S2 ${y} (Jul–Des)`,
  }
}

// ---------- Ekspor Excel Daftar Tracking / Belum Diinspeksi ----------

function colIndexToLetter(num) {
  let n = num
  let letters = ''
  while (n > 0) {
    const rem = (n - 1) % 26
    letters = String.fromCharCode(65 + rem) + letters
    n = Math.floor((n - 1) / 26)
  }
  return letters
}

function createAutoFilterFeature(headerRow, lastRow, colCount) {
  return {
    files: {
      transform: {
        'xl/worksheets/sheet{id}.xml': {
          transform: (xml) => {
            if (xml.includes('<autoFilter')) return xml
            const ref = `A${headerRow}:${colIndexToLetter(colCount)}${lastRow}`
            const tag = `<autoFilter ref="${ref}"/>`
            if (xml.includes('</sheetData>')) {
              return xml.replace('</sheetData>', `</sheetData>${tag}`)
            }
            return xml
          },
        },
      },
    },
  }
}

async function fetchLogoPng(logoUrl) {
  try {
    const res = await fetch(logoUrl)
    if (!res.ok) return null
    const ct = res.headers.get('content-type') || ''
    if (!ct.startsWith('image/')) return null
    const blob = await res.blob()
    const objUrl = URL.createObjectURL(blob)
    try {
      const img = await new Promise((resolve, reject) => {
        const el = new Image()
        el.onload = () => resolve(el)
        el.onerror = reject
        el.src = objUrl
      })
      const w = img.naturalWidth || img.width
      const h = img.naturalHeight || img.height
      if (!w || !h) return null
      const scale = Math.min(1, 500 / Math.max(w, h))
      const canvas = document.createElement('canvas')
      canvas.width = Math.max(1, Math.round(w * scale))
      canvas.height = Math.max(1, Math.round(h * scale))
      const ctx = canvas.getContext('2d')
      if (!ctx) return null
      ctx.fillStyle = '#FFFFFF'
      ctx.fillRect(0, 0, canvas.width, canvas.height)
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
      const pngBlob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'))
      return pngBlob ? { blob: pngBlob, w, h } : null
    } finally {
      URL.revokeObjectURL(objUrl)
    }
  } catch {
    return null
  }
}

function toUtcDate(ymd) {
  if (!ymd || !/^\d{4}-\d{2}-\d{2}$/.test(ymd)) return null
  const [y, m, d] = ymd.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d))
}

export async function exportComplianceExcel({
  items = [],
  monthLabel = '',
  filterLabel = '',
  logoUrl = DEFAULT_LOGO_URL,
}) {
  const [{ default: writeExcelFile }, logo] = await Promise.all([
    import('write-excel-file/browser'),
    fetchLogoPng(logoUrl),
  ])

  const now = new Date()
  const unduhLong = `${now.getDate()} ${getMonthNameID(now.getMonth() + 1)} ${now.getFullYear()}`
  const fileDate = toLocalDateStr(now)
  const border = { borderColor: '#D1E7DD', borderStyle: 'thin' }

  const columns = [
    { width: 7 },  // No
    { width: 17 }, // Kode Alat
    { width: 26 }, // Kategori
    { width: 24 }, // Nama Alat
    { width: 22 }, // Lokasi
    { width: 14 }, // Frekuensi
    { width: 20 }, // Periode Target
    { width: 20 }, // Status Periode
    { width: 15 }, // Tgl Cek Periode
    { width: 18 }, // Inspektor
    { width: 17 }, // Terakhir Dicek
  ]

  const banner = [
    [
      { value: '', type: String, rowSpan: 2, columnSpan: 2, backgroundColor: '#FFFFFF', height: 34 },
      null,
      {
        value: `TRACKING INSPEKSI ALAT K3 — ${String(monthLabel).toUpperCase()}`,
        type: String,
        columnSpan: columns.length - 2,
        fontWeight: 'bold',
        fontSize: 15,
        textColor: '#065F46',
        backgroundColor: '#FFFFFF',
        align: 'left',
        alignVertical: 'bottom',
        indent: 1,
        leftBorderColor: '#CBD5E1',
        leftBorderStyle: 'thin',
        height: 34,
      },
      ...Array(columns.length - 3).fill(null),
    ],
    [
      null,
      null,
      {
        value: `Jumlah data: ${items.length} alat${filterLabel ? ` (${filterLabel})` : ''} | Tanggal unduh: ${unduhLong}`,
        type: String,
        columnSpan: columns.length - 2,
        fontSize: 10,
        textColor: '#047857',
        backgroundColor: '#FFFFFF',
        align: 'left',
        alignVertical: 'top',
        indent: 1,
        leftBorderColor: '#CBD5E1',
        leftBorderStyle: 'thin',
        height: 24,
      },
      ...Array(columns.length - 3).fill(null),
    ],
    Array.from({ length: columns.length }, () => ({
      value: '',
      type: String,
      backgroundColor: '#FFFFFF',
      height: 8,
    })),
  ]

  const headerRow = [
    'No',
    'Kode Alat',
    'Kategori',
    'Nama Alat',
    'Lokasi',
    'Frekuensi',
    'Periode Target',
    'Status Periode',
    'Tgl Cek',
    'Inspektor',
    'Terakhir Dicek',
  ].map((label, idx) => ({
    value: label,
    type: String,
    fontWeight: 'bold',
    backgroundColor: '#047857',
    textColor: '#FFFFFF',
    align: [0, 5, 6, 7, 8, 10].includes(idx) ? 'center' : 'left',
    alignVertical: 'center',
    borderColor: '#065F46',
    borderStyle: 'thin',
    height: 28,
  }))

  const body = items.map((it, idx) => {
    const bg = idx % 2 === 1 ? '#ECFDF5' : '#FFFFFF'
    const lowerStatus = String(it.statusInPeriod).toLowerCase()
    const statusStyle = !it.checked
      ? { backgroundColor: '#FEF3C7', textColor: '#B45309', fontWeight: 'bold' }
      : lowerStatus === 'laik'
        ? { backgroundColor: '#DCFCE7', textColor: '#15803D', fontWeight: 'bold' }
        : { backgroundColor: '#FEE2E2', textColor: '#B91C1C', fontWeight: 'bold' }

    const cekDate = toUtcDate(it.checkedDate)
    const lastDate = toUtcDate(it.lastCheckedEver)

    return [
      { value: idx + 1, type: Number, backgroundColor: bg, textColor: '#334155', align: 'center', ...border },
      { value: it.kode, type: String, fontWeight: 'bold', backgroundColor: bg, textColor: '#1E293B', ...border },
      { value: it.kategoriLabel, type: String, backgroundColor: bg, textColor: '#1E293B', wrap: true, ...border },
      { value: it.nama, type: String, backgroundColor: bg, textColor: '#1E293B', wrap: true, ...border },
      { value: it.lokasi, type: String, backgroundColor: bg, textColor: '#1E293B', wrap: true, ...border },
      { value: it.frekuensiLabel, type: String, backgroundColor: bg, textColor: '#334155', align: 'center', ...border },
      { value: it.periodLabel, type: String, backgroundColor: bg, textColor: '#334155', align: 'center', ...border },
      { value: it.statusInPeriod, type: String, align: 'center', ...statusStyle, ...border },
      cekDate
        ? { value: cekDate, type: Date, format: 'dd/mm/yyyy', backgroundColor: bg, textColor: '#1E293B', align: 'center', ...border }
        : { value: '-', type: String, backgroundColor: bg, textColor: '#94A3B8', align: 'center', ...border },
      { value: it.inspectorName || '-', type: String, backgroundColor: bg, textColor: '#1E293B', wrap: true, ...border },
      lastDate
        ? { value: lastDate, type: Date, format: 'dd/mm/yyyy', backgroundColor: bg, textColor: '#1E293B', align: 'center', ...border }
        : { value: 'Belum pernah', type: String, backgroundColor: bg, textColor: '#94A3B8', align: 'center', ...border },
    ]
  })

  const headerIndex = 4
  const boxW = Math.round(columns[0].width * 7 + 5) + Math.round(columns[1].width * 7 + 5)
  const boxH = Math.round((34 + 24) * (96 / 72))
  const logoImage = logo
    ? {
        content: logo.blob,
        contentType: 'image/png',
        width: Math.max(1, Math.round(logo.w * Math.min((boxW - 14) / logo.w, (boxH - 12) / logo.h))),
        height: Math.max(1, Math.round(logo.h * Math.min((boxW - 14) / logo.w, (boxH - 12) / logo.h))),
        dpi: 96,
        anchor: { row: 1, column: 1 },
        offsetX: Math.max(
          4,
          Math.round((boxW - Math.round(logo.w * Math.min((boxW - 14) / logo.w, (boxH - 12) / logo.h))) / 2)
        ),
        offsetY: Math.max(
          4,
          Math.round((boxH - Math.round(logo.h * Math.min((boxW - 14) / logo.w, (boxH - 12) / logo.h))) / 2)
        ),
        title: 'Logo Clariant',
      }
    : null

  await writeExcelFile(
    [
      {
        sheet: 'Tracking Inspeksi',
        data: [...banner, headerRow, ...body],
        columns,
        ...(logoImage ? { images: [logoImage] } : {}),
        stickyRowsCount: headerIndex,
        orientation: 'landscape',
        dateFormat: 'dd/mm/yyyy',
      },
    ],
    {
      features: [
        createAutoFilterFeature(
          headerIndex,
          Math.max(headerIndex, headerIndex + body.length),
          columns.length
        ),
      ],
    }
  ).toFile(`tracking-inspeksi-k3-${fileDate}.xlsx`)
}