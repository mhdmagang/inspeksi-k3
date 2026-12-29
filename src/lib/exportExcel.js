import { buildCategoryLookup, fetchEquipmentCategories } from './categoryStore'
import {
  KATEGORI_LABEL,
  getEquipmentConfig,
  getFrekuensiLabel,
  isNegativeAnswer,
} from './helpers'

// File public/logo-clariant.jpeg dilayani Vite di <BASE_URL>logo-clariant.jpeg
const DEFAULT_LOGO_URL = `${import.meta.env.BASE_URL}logo-clariant.jpeg`

const BULAN_ID = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
]

const BORDER_COLOR = '#D1E7DD'
const HEADER_BG = '#047857'
const ZEBRA_BG = '#ECFDF5'

function getTodayLocal() {
  const now = new Date()
  const year = now.getFullYear()
  const month = String(now.getMonth() + 1).padStart(2, '0')
  const day = String(now.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function formatTanggalIDLong(dateObj) {
  return `${dateObj.getDate()} ${BULAN_ID[dateObj.getMonth()]} ${dateObj.getFullYear()}`
}

function formatYmdToDmy(raw) {
  const m = String(raw ?? '').match(/^(\d{4})-(\d{2})-(\d{2})/)
  if (!m) return String(raw ?? '').trim()
  return `${m[3]}/${m[2]}/${m[1]}`
}

function toExcelDate(raw) {
  if (!raw) return null
  const str = String(raw)
  const ymd = str.match(/^(\d{4})-(\d{2})-(\d{2})$/)
  if (ymd) {
    return new Date(Date.UTC(Number(ymd[1]), Number(ymd[2]) - 1, Number(ymd[3])))
  }
  const d = new Date(str)
  if (Number.isNaN(d.getTime())) return null
  return new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()))
}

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

function resolveKategoriLabel(slug, labelMap = {}) {
  if (!slug) return '-'
  return labelMap[slug] || KATEGORI_LABEL[slug] || slug
}

function resolveFrekuensiLabel(slug, configMap = {}) {
  const cfg = configMap[slug]
  if (cfg?.frekuensiLabel) return cfg.frekuensiLabel
  if (cfg?.frekuensi === 'semester') return '1×/Semester'
  return getFrekuensiLabel(slug)
}

function isTemuanNegatif(nilai, catConfig = null) {
  if (typeof nilai !== 'string') return false
  if (catConfig?.positiveValue && nilai === catConfig.positiveValue) return false
  if (catConfig?.negativeValue && nilai === catConfig.negativeValue) return true
  return isNegativeAnswer(nilai)
}

// Custom OOXML feature untuk menjamin dropdown AutoFilter muncul di Excel
function createAutoFilterFeature(sheetRanges) {
  return {
    files: {
      transform: {
        'xl/worksheets/sheet{id}.xml': {
          transform: (xml, _sheetOptions, { sheetIndex }) => {
            const cfg = sheetRanges[sheetIndex]
            if (!cfg || xml.includes('<autoFilter')) return xml
            const endCol = colIndexToLetter(cfg.colCount)
            const ref = `A${cfg.headerRow}:${endCol}${cfg.lastRow}`
            const tag = `<autoFilter ref="${ref}"/>`
            if (xml.includes('</sheetData>')) {
              return xml.replace('</sheetData>', `</sheetData>${tag}`)
            }
            if (xml.includes('<sheetData/>')) {
              return xml.replace('<sheetData/>', `<sheetData/>${tag}`)
            }
            return xml
          },
        },
      },
    },
  }
}

// Estimasi lebar piksel kolom Excel (96 DPI) untuk memusatkan logo di kotak A1:B2
function approxColWidthPx(charWidth) {
  return Math.round(charWidth * 7 + 5)
}

function loadImageElement(objectUrl) {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = reject
    img.src = objectUrl
  })
}

async function fetchLogoAsset(logoUrl) {
  if (!logoUrl) return null
  try {
    const res = await fetch(logoUrl)
    if (!res.ok) {
      console.warn(`[exportExcel] Logo tidak ditemukan (${res.status}): ${logoUrl}`)
      return null
    }
    const contentType = res.headers.get('content-type') || ''
    if (!contentType.startsWith('image/')) {
      console.warn(`[exportExcel] File logo bukan gambar (${contentType}): ${logoUrl}`)
      return null
    }

    const blob = await res.blob()
    const objectUrl = URL.createObjectURL(blob)
    try {
      const img = await loadImageElement(objectUrl)
      const naturalW = img.naturalWidth || img.width
      const naturalH = img.naturalHeight || img.height
      if (!naturalW || !naturalH) return null

      // Konversi JPEG ke PNG berlatar putih agar tajam dan kompatibel di semua versi Excel
      const scaleMax = Math.min(1, 600 / Math.max(naturalW, naturalH))
      const canvas = document.createElement('canvas')
      canvas.width = Math.max(1, Math.round(naturalW * scaleMax))
      canvas.height = Math.max(1, Math.round(naturalH * scaleMax))
      const ctx = canvas.getContext('2d')
      if (!ctx) return null
      ctx.fillStyle = '#FFFFFF'
      ctx.fillRect(0, 0, canvas.width, canvas.height)
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height)

      const pngBlob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'))
      if (!pngBlob) return null

      return { blob: pngBlob, naturalW, naturalH }
    } finally {
      URL.revokeObjectURL(objectUrl)
    }
  } catch (err) {
    console.warn('[exportExcel] Gagal memuat logo perusahaan:', err)
    return null
  }
}

function buildLogoPlacement(logoAsset, boxWidthPx, boxHeightPx) {
  if (!logoAsset) return null
  const maxW = Math.max(24, boxWidthPx - 14)
  const maxH = Math.max(20, boxHeightPx - 12)
  const scale = Math.min(maxW / logoAsset.naturalW, maxH / logoAsset.naturalH)
  const drawW = Math.max(1, Math.round(logoAsset.naturalW * scale))
  const drawH = Math.max(1, Math.round(logoAsset.naturalH * scale))

  return {
    content: logoAsset.blob,
    contentType: 'image/png',
    width: drawW,
    height: drawH,
    dpi: 96,
    anchor: { row: 1, column: 1 },
    offsetX: Math.max(4, Math.round((boxWidthPx - drawW) / 2)),
    offsetY: Math.max(4, Math.round((boxHeightPx - drawH) / 2)),
    title: 'Logo Clariant',
  }
}

function buildBannerRows(colCount, titleText, subtitleText) {
  const row1 = [
    {
      value: '',
      type: String,
      rowSpan: 2,
      columnSpan: 2,
      backgroundColor: '#FFFFFF',
      height: 34,
    },
    null,
    {
      value: titleText,
      type: String,
      columnSpan: colCount - 2,
      fontWeight: 'bold',
      fontSize: 16,
      textColor: '#065F46',
      backgroundColor: '#FFFFFF',
      align: 'left',
      alignVertical: 'bottom',
      indent: 1,
      leftBorderColor: '#CBD5E1',
      leftBorderStyle: 'thin',
      height: 34,
    },
    ...Array(Math.max(0, colCount - 3)).fill(null),
  ]

  const row2 = [
    null,
    null,
    {
      value: subtitleText,
      type: String,
      columnSpan: colCount - 2,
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
    ...Array(Math.max(0, colCount - 3)).fill(null),
  ]

  const spacerRow = Array.from({ length: colCount }, () => ({
    value: '',
    type: String,
    backgroundColor: '#FFFFFF',
    height: 8,
  }))

  return [row1, row2, spacerRow]
}

function headerCell(label, align = 'left') {
  return {
    value: label,
    type: String,
    fontWeight: 'bold',
    backgroundColor: HEADER_BG,
    textColor: '#FFFFFF',
    align,
    alignVertical: 'center',
    borderColor: '#065F46',
    borderStyle: 'thin',
    height: 28,
  }
}

function numberCell(val, rowBg) {
  return {
    value: val,
    type: Number,
    backgroundColor: rowBg,
    textColor: '#334155',
    align: 'center',
    alignVertical: 'top',
    borderColor: BORDER_COLOR,
    borderStyle: 'thin',
  }
}

function textCell(val, rowBg, opts = {}) {
  const str = val == null || val === '' ? '-' : String(val)
  return {
    value: str,
    type: String,
    backgroundColor: opts.backgroundColor || rowBg,
    textColor: opts.textColor || '#1E293B',
    align: opts.align || 'left',
    alignVertical: opts.alignVertical || 'top',
    wrap: Boolean(opts.wrap),
    borderColor: BORDER_COLOR,
    borderStyle: 'thin',
    ...(opts.bold ? { fontWeight: 'bold' } : {}),
  }
}

function dateCell(raw, rowBg) {
  const dateObj = toExcelDate(raw)
  if (!dateObj) {
    return {
      value: '-',
      type: String,
      backgroundColor: rowBg,
      textColor: '#94A3B8',
      align: 'center',
      alignVertical: 'top',
      borderColor: BORDER_COLOR,
      borderStyle: 'thin',
    }
  }
  return {
    value: dateObj,
    type: Date,
    format: 'dd/mm/yyyy',
    backgroundColor: rowBg,
    textColor: '#1E293B',
    align: 'center',
    alignVertical: 'top',
    borderColor: BORDER_COLOR,
    borderStyle: 'thin',
  }
}

function statusStyle(statusText) {
  const lower = String(statusText || '').toLowerCase()
  if (lower === 'laik' || lower === 'aktif') {
    return {
      backgroundColor: '#DCFCE7',
      textColor: '#15803D',
      bold: true,
      align: 'center',
    }
  }
  if (
    lower.includes('perbaikan') ||
    lower.includes('tidak laik') ||
    lower.includes('rusak')
  ) {
    return {
      backgroundColor: '#FEE2E2',
      textColor: '#B91C1C',
      bold: true,
      align: 'center',
    }
  }
  if (
    lower.includes('proses') ||
    lower.includes('progress') ||
    lower.includes('maintenance')
  ) {
    return {
      backgroundColor: '#FEF3C7',
      textColor: '#B45309',
      bold: true,
      align: 'center',
    }
  }
  return { textColor: '#334155', align: 'center' }
}

function buildTemuanSummary(hasilCek, catConfig = null) {
  if (!hasilCek || typeof hasilCek !== 'object') return '-'
  const jenis = hasilCek._jenis
  const temuan = []
  const refDate =
    typeof hasilCek.tanggal_pengecekan === 'string' &&
    /^\d{4}-\d{2}-\d{2}/.test(hasilCek.tanggal_pengecekan)
      ? hasilCek.tanggal_pengecekan.slice(0, 10)
      : getTodayLocal()

  if (jenis === 'p3k') {
    const items = hasilCek.items || {}
    Object.entries(items).forEach(([nama, detail]) => {
      const aktual = Number(detail?.aktual ?? 0)
      const standar = Number(detail?.standar ?? 0)
      if (aktual < standar) {
        temuan.push(`${nama} (${aktual}/${standar})`)
      }
    })

    const kadaluarsa = hasilCek.kadaluarsa || {}
    Object.entries(kadaluarsa).forEach(([nama, expDate]) => {
      if (expDate && String(expDate).slice(0, 10) < refDate) {
        temuan.push(`${nama} kedaluwarsa (${expDate})`)
      }
    })
  } else if (jenis && hasilCek.items && typeof hasilCek.items === 'object') {
    Object.entries(hasilCek.items).forEach(([label, nilai]) => {
      if (isTemuanNegatif(nilai, catConfig)) {
        temuan.push(`${label} (${nilai})`)
      }
    })
  } else if (!jenis) {
    Object.entries(hasilCek).forEach(([label, nilai]) => {
      if (isTemuanNegatif(nilai, catConfig)) {
        temuan.push(`${label} (${nilai})`)
      }
    })
  }

  // Temuan dari isian tambahan (angka kurang dari standar & tanggal kedaluwarsa)
  const tambahan = hasilCek.isian_tambahan
  if (tambahan && typeof tambahan === 'object') {
    Object.entries(tambahan).forEach(([key, info]) => {
      if (!info || typeof info !== 'object') return
      const rawVal = info.value
      if (rawVal === null || rawVal === undefined || String(rawVal).trim() === '') return

      const label = String(info.label || key).replace(/:\s*$/, '').trim()
      const type = String(info.type || 'text').toLowerCase()

      if (
        type === 'number' &&
        info.standar !== null &&
        info.standar !== undefined &&
        info.standar !== ''
      ) {
        const aktual = Number(rawVal)
        const std = Number(info.standar)
        if (Number.isFinite(aktual) && Number.isFinite(std) && aktual < std) {
          const unit = info.unit ? ` ${String(info.unit).trim()}` : ''
          temuan.push(`${label} (${aktual}/${std}${unit})`)
        }
      } else if (type === 'date' && info.isExpiry) {
        const dateOnly = String(rawVal).slice(0, 10)
        if (/^\d{4}-\d{2}-\d{2}$/.test(dateOnly) && dateOnly < refDate) {
          temuan.push(`${label} kedaluwarsa (${formatYmdToDmy(dateOnly)})`)
        }
      }
    })
  }

  return temuan.length > 0 ? temuan.join('; ') : '-'
}

function buildIsianTambahanText(hasilCek) {
  const tambahan = hasilCek?.isian_tambahan
  if (!tambahan || typeof tambahan !== 'object') return '-'

  const parts = Object.entries(tambahan)
    .map(([key, info]) => {
      if (info && typeof info === 'object') {
        const rawVal = info.value
        if (rawVal === null || rawVal === undefined || String(rawVal).trim() === '') return ''

        const label = String(info.label || key).replace(/:\s*$/, '').trim()
        const type = String(info.type || 'text').toLowerCase()

        if (type === 'date') {
          return `${label}: ${formatYmdToDmy(rawVal)}`
        }

        if (type === 'number') {
          const unit = info.unit ? ` ${String(info.unit).trim()}` : ''
          const hasStandar =
            info.standar !== null &&
            info.standar !== undefined &&
            info.standar !== '' &&
            Number.isFinite(Number(info.standar))
          const numVal = Number(rawVal)
          if (hasStandar && Number.isFinite(numVal)) {
            return `${label}: ${numVal} / ${Number(info.standar)}${unit}`
          }
          return `${label}: ${Number.isFinite(numVal) ? numVal : String(rawVal).trim()}${unit}`
        }

        return `${label}: ${String(rawVal).trim()}`
      }
      const val = String(info ?? '').trim()
      return val ? `${key}: ${val}` : ''
    })
    .filter(Boolean)

  return parts.length > 0 ? parts.join('; ') : '-'
}

export async function exportLaporanExcel({
  inspections = [],
  assets = [],
  logoUrl = DEFAULT_LOGO_URL,
  filterKategori = 'semua',
  mode = 'all', // 'all' | 'filtered' | 'selected'
  filterLabel = '',
  labelMap = null,
  configMap = null,
}) {
  const needCategories = labelMap == null || configMap == null

  const [{ default: writeExcelFile }, logoAsset, catRes] = await Promise.all([
    import('write-excel-file/browser'),
    fetchLogoAsset(logoUrl),
    needCategories
      ? fetchEquipmentCategories().catch((err) => {
          console.warn('[exportExcel] Gagal memuat kategori dinamis:', err)
          return { rows: [], error: err }
        })
      : Promise.resolve({ rows: [], error: null }),
  ])

  const fetchedLookup =
    needCategories && !catRes?.error && Array.isArray(catRes?.rows)
      ? buildCategoryLookup(catRes.rows)
      : { labelMap: {}, configMap: {} }

  const resolvedLabelMap = labelMap || fetchedLookup.labelMap || {}
  const resolvedConfigMap = configMap || fetchedLookup.configMap || {}

  const hasKatFilter =
    mode !== 'selected' && Boolean(filterKategori && filterKategori !== 'semua')

  const scopedInspections = hasKatFilter
    ? inspections.filter((r) => r.assets?.kategori === filterKategori)
    : inspections

  let scopedAssets = assets
  if (mode === 'selected') {
    const selectedIds = new Set(scopedInspections.map((r) => r.asset_id).filter(Boolean))
    const selectedKodes = new Set(
      scopedInspections.map((r) => r.assets?.kode_alat).filter(Boolean)
    )
    scopedAssets = assets.filter(
      (a) => selectedIds.has(a.id) || selectedKodes.has(a.kode_alat)
    )
  } else if (hasKatFilter) {
    scopedAssets = assets.filter((a) => a.kategori === filterKategori)
  }

  const now = new Date()
  const tanggalUnduh = formatTanggalIDLong(now)
  const fileDate = [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, '0'),
    String(now.getDate()).padStart(2, '0'),
  ].join('-')

  let contextLabel = ''
  let fileSlug = ''
  if (mode === 'selected') {
    contextLabel = ' (Terpilih)'
    fileSlug = '-terpilih'
  } else if (filterLabel) {
    contextLabel = ` (${filterLabel})`
    fileSlug = `-${filterLabel.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}`
  } else if (hasKatFilter) {
    contextLabel = ` (${resolveKategoriLabel(filterKategori, resolvedLabelMap)})`
    fileSlug = `-${filterKategori}`
  }

  // ====== Sheet 1: Riwayat Inspeksi ======
  const riwayatColumns = [
    { width: 7 },  // No
    { width: 17 }, // Tanggal (sekalian beri ruang logo di A1:B2)
    { width: 16 }, // Kode Alat
    { width: 26 }, // Kategori
    { width: 14 }, // Frekuensi
    { width: 24 }, // Nama Alat
    { width: 22 }, // Lokasi
    { width: 20 }, // Inspektor
    { width: 18 }, // Status
    { width: 38 }, // Temuan
    { width: 30 }, // Isian Tambahan
    { width: 36 }, // Catatan
  ]

  const riwayatBanner = buildBannerRows(
    riwayatColumns.length,
    'REKAPITULASI INSPEKSI ALAT K3',
    `Jumlah data: ${scopedInspections.length} inspeksi${contextLabel} | Tanggal unduh: ${tanggalUnduh}`
  )

  const riwayatHeader = [
    headerCell('No', 'center'),
    headerCell('Tanggal', 'center'),
    headerCell('Kode Alat'),
    headerCell('Kategori'),
    headerCell('Frekuensi', 'center'),
    headerCell('Nama Alat'),
    headerCell('Lokasi'),
    headerCell('Inspektor'),
    headerCell('Status', 'center'),
    headerCell('Temuan'),
    headerCell('Isian Tambahan'),
    headerCell('Catatan / Finding/Remark'),
  ]

  const riwayatBody = scopedInspections.map((r, idx) => {
    const rowBg = idx % 2 === 1 ? ZEBRA_BG : '#FFFFFF'
    const hasilCek = r.hasil_cek || {}
    const kategori = r.assets?.kategori || hasilCek._jenis
    const catConfig = resolvedConfigMap[kategori] ?? getEquipmentConfig(kategori)
    const tglTampil = hasilCek.tanggal_pengecekan || r.tanggal_inspeksi
    const temuanText = buildTemuanSummary(hasilCek, catConfig)
    const tambahanText = buildIsianTambahanText(hasilCek)

    return [
      numberCell(idx + 1, rowBg),
      dateCell(tglTampil, rowBg),
      textCell(r.assets?.kode_alat, rowBg, { bold: true }),
      textCell(resolveKategoriLabel(kategori, resolvedLabelMap), rowBg, { wrap: true }),
      textCell(resolveFrekuensiLabel(kategori, resolvedConfigMap), rowBg, { align: 'center' }),
      textCell(r.assets?.nama_alat, rowBg, { wrap: true }),
      textCell(r.assets?.lokasi, rowBg, { wrap: true }),
      textCell(r.inspector_name, rowBg, { wrap: true }),
      textCell(r.status_hasil, rowBg, statusStyle(r.status_hasil)),
      textCell(temuanText, rowBg, {
        wrap: true,
        textColor: temuanText !== '-' ? '#B91C1C' : '#94A3B8',
      }),
      textCell(tambahanText, rowBg, { wrap: true }),
      textCell(r.catatan, rowBg, { wrap: true }),
    ]
  })

  const headerRowIndex = riwayatBanner.length + 1 // Baris 4 (1-indexed)
  const logoBoxHeightPx = Math.round((34 + 24) * (96 / 72))

  const riwayatLogo = buildLogoPlacement(
    logoAsset,
    approxColWidthPx(riwayatColumns[0].width) + approxColWidthPx(riwayatColumns[1].width),
    logoBoxHeightPx
  )

  // ====== Sheet 2: Daftar Alat ======
  const alatColumns = [
    { width: 7 },  // No
    { width: 17 }, // Kode Alat
    { width: 26 }, // Kategori
    { width: 14 }, // Frekuensi
    { width: 26 }, // Nama Alat
    { width: 24 }, // Lokasi
    { width: 18 }, // Status
    { width: 18 }, // Tgl Kedaluwarsa
  ]

  const alatBanner = buildBannerRows(
    alatColumns.length,
    'REKAPITULASI DAFTAR ALAT K3',
    `Jumlah data: ${scopedAssets.length} alat${contextLabel} | Tanggal unduh: ${tanggalUnduh}`
  )

  const alatHeader = [
    headerCell('No', 'center'),
    headerCell('Kode Alat'),
    headerCell('Kategori'),
    headerCell('Frekuensi', 'center'),
    headerCell('Nama Alat'),
    headerCell('Lokasi'),
    headerCell('Status', 'center'),
    headerCell('Tgl Kedaluwarsa', 'center'),
  ]

  const alatBody = scopedAssets.map((a, idx) => {
    const rowBg = idx % 2 === 1 ? ZEBRA_BG : '#FFFFFF'
    return [
      numberCell(idx + 1, rowBg),
      textCell(a.kode_alat, rowBg, { bold: true }),
      textCell(resolveKategoriLabel(a.kategori, resolvedLabelMap), rowBg, { wrap: true }),
      textCell(resolveFrekuensiLabel(a.kategori, resolvedConfigMap), rowBg, { align: 'center' }),
      textCell(a.nama_alat, rowBg, { wrap: true }),
      textCell(a.lokasi, rowBg, { wrap: true }),
      textCell(a.status, rowBg, statusStyle(a.status)),
      dateCell(a.tgl_kedaluwarsa, rowBg),
    ]
  })

  const alatLogo = buildLogoPlacement(
    logoAsset,
    approxColWidthPx(alatColumns[0].width) + approxColWidthPx(alatColumns[1].width),
    logoBoxHeightPx
  )

  const autoFilterFeature = createAutoFilterFeature([
    {
      headerRow: headerRowIndex,
      lastRow: Math.max(headerRowIndex, headerRowIndex + riwayatBody.length),
      colCount: riwayatColumns.length,
    },
    {
      headerRow: headerRowIndex,
      lastRow: Math.max(headerRowIndex, headerRowIndex + alatBody.length),
      colCount: alatColumns.length,
    },
  ])

  await writeExcelFile(
    [
      {
        sheet: 'Riwayat Inspeksi',
        data: [...riwayatBanner, riwayatHeader, ...riwayatBody],
        columns: riwayatColumns,
        ...(riwayatLogo ? { images: [riwayatLogo] } : {}),
        stickyRowsCount: headerRowIndex,
        orientation: 'landscape',
        dateFormat: 'dd/mm/yyyy',
      },
      {
        sheet: 'Daftar Alat',
        data: [...alatBanner, alatHeader, ...alatBody],
        columns: alatColumns,
        ...(alatLogo ? { images: [alatLogo] } : {}),
        stickyRowsCount: headerRowIndex,
        orientation: 'landscape',
        dateFormat: 'dd/mm/yyyy',
      },
    ],
    {
      features: [autoFilterFeature],
    }
  ).toFile(`laporan-inspeksi-k3${fileSlug}-${fileDate}.xlsx`)
}