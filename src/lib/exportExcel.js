import { KATEGORI_LABEL } from './helpers'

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

function headerCell(label, align = 'left') {
  return {
    value: label,
    type: String,
    fontWeight: 'bold',
    backgroundColor: '#047857',
    textColor: '#FFFFFF',
    align,
    height: 26,
  }
}

function textCell(val, rowBg, opts = {}) {
  const str = val == null || val === '' ? '-' : String(val)
  return {
    value: str,
    type: String,
    backgroundColor: rowBg,
    textColor: opts.textColor || '#1E293B',
    align: opts.align || 'left',
    wrap: Boolean(opts.wrap),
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
    }
  }
  return {
    value: dateObj,
    type: Date,
    format: 'dd/mm/yyyy',
    backgroundColor: rowBg,
    textColor: '#1E293B',
    align: 'center',
  }
}

function statusStyle(statusText) {
  const lower = String(statusText || '').toLowerCase()
  if (lower === 'laik') {
    return { textColor: '#047857', bold: true, align: 'center' }
  }
  if (lower.includes('perbaikan') || lower.includes('tidak laik')) {
    return { textColor: '#B91C1C', bold: true, align: 'center' }
  }
  return { textColor: '#334155', align: 'center' }
}

export async function exportLaporanExcel({ inspections = [], assets = [] }) {
  const { default: writeExcelFile } = await import('write-excel-file/browser')

  const riwayatHeader = [
    headerCell('Tanggal', 'center'),
    headerCell('Kode Alat'),
    headerCell('Kategori'),
    headerCell('Nama Alat'),
    headerCell('Lokasi'),
    headerCell('Inspektor'),
    headerCell('Status', 'center'),
    headerCell('Catatan'),
  ]

  const riwayatBody = inspections.map((r, idx) => {
    const rowBg = idx % 2 === 1 ? '#F8FAFC' : '#FFFFFF'
    const kategori = r.assets?.kategori
    return [
      dateCell(r.tanggal_inspeksi, rowBg),
      textCell(r.assets?.kode_alat, rowBg, { bold: true }),
      textCell(KATEGORI_LABEL[kategori] || kategori, rowBg),
      textCell(r.assets?.nama_alat, rowBg, { wrap: true }),
      textCell(r.assets?.lokasi, rowBg, { wrap: true }),
      textCell(r.inspector_name, rowBg, { wrap: true }),
      textCell(r.status_hasil, rowBg, statusStyle(r.status_hasil)),
      textCell(r.catatan, rowBg, { wrap: true }),
    ]
  })

  const riwayatColumns = [
    { width: 14 },
    { width: 16 },
    { width: 14 },
    { width: 24 },
    { width: 22 },
    { width: 20 },
    { width: 18 },
    { width: 42 },
  ]

  const alatHeader = [
    headerCell('Kode Alat'),
    headerCell('Kategori'),
    headerCell('Nama Alat'),
    headerCell('Lokasi'),
    headerCell('Status', 'center'),
    headerCell('Tgl Kedaluwarsa', 'center'),
  ]

  const alatBody = assets.map((a, idx) => {
    const rowBg = idx % 2 === 1 ? '#F8FAFC' : '#FFFFFF'
    return [
      textCell(a.kode_alat, rowBg, { bold: true }),
      textCell(KATEGORI_LABEL[a.kategori] || a.kategori, rowBg),
      textCell(a.nama_alat, rowBg, { wrap: true }),
      textCell(a.lokasi, rowBg, { wrap: true }),
      textCell(a.status, rowBg, statusStyle(a.status)),
      dateCell(a.tgl_kedaluwarsa, rowBg),
    ]
  })

  const alatColumns = [
    { width: 16 },
    { width: 14 },
    { width: 26 },
    { width: 24 },
    { width: 18 },
    { width: 18 },
  ]

  const now = new Date()
  const fileDate = [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, '0'),
    String(now.getDate()).padStart(2, '0'),
  ].join('-')

  await writeExcelFile([
    {
      sheet: 'Riwayat Inspeksi',
      data: [riwayatHeader, ...riwayatBody],
      columns: riwayatColumns,
      stickyRowsCount: 1,
      orientation: 'landscape',
      dateFormat: 'dd/mm/yyyy',
    },
    {
      sheet: 'Daftar Alat',
      data: [alatHeader, ...alatBody],
      columns: alatColumns,
      stickyRowsCount: 1,
      orientation: 'landscape',
      dateFormat: 'dd/mm/yyyy',
    },
  ]).toFile(`laporan-inspeksi-k3-${fileDate}.xlsx`)
}