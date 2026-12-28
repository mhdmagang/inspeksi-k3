import {
  ALL_KATEGORI_KEYS,
  CHECKLIST_EQUIPMENT_CONFIG,
  NEGATIVE_VALUES,
  isNegativeAnswer,
} from './equipmentConfig'

export {
  ALL_KATEGORI_KEYS,
  CHECKLIST_EQUIPMENT_CONFIG,
  NEGATIVE_VALUES,
  isNegativeAnswer,
}

export function extractKodeAlat(rawValue) {
  const text = (rawValue || '').trim()
  if (!text) return ''
  try {
    const url = new URL(text)
    const parts = url.pathname.split('/').filter(Boolean)
    const alatIndex = parts.indexOf('alat')
    if (alatIndex !== -1 && parts[alatIndex + 1]) {
      return decodeURIComponent(parts[alatIndex + 1]).toUpperCase()
    }
    return decodeURIComponent(parts[parts.length - 1] || '').toUpperCase()
  } catch {
    return text.toUpperCase()
  }
}

export const KATEGORI_LABEL = {
  apar: 'APAR',
  hydrant: 'Hydrant',
  p3k: 'Kotak P3K',
  emergency_exit: 'Emergency Exit Doors',
  fire_monitor: 'Fire Monitor',
  pump_hydrant: 'Pump Hydrant',
  secondary_containment: 'Secondary Containment',
  spill_kit: 'Spill Kit',
  evacuation_stretcher: 'Portable Evacuation Stretcher',
  emergency_shower: 'Emergency Shower',
  emergency_lighting: 'Emergency Lighting',
  emergency_eyewash: 'Emergency Eyewash',
}

export const KATEGORI_OPTIONS = ALL_KATEGORI_KEYS.map((key) => ({
  value: key,
  label: KATEGORI_LABEL[key] || key,
}))

// Standar isi kotak P3K sesuai Permenakertrans No. 15 Tahun 2008
export const P3K_STANDAR = [
  { nama: 'Kasa steril terbungkus', a: 20, b: 40, c: 40 },
  { nama: 'Perban (lebar 5 cm)', a: 2, b: 4, c: 6 },
  { nama: 'Perban (lebar 10 cm)', a: 2, b: 4, c: 6 },
  { nama: 'Plester (lebar 1,25 cm)', a: 2, b: 4, c: 6 },
  { nama: 'Plester cepat', a: 10, b: 15, c: 20 },
  { nama: 'Kapas (25 gram)', a: 1, b: 2, c: 3 },
  { nama: 'Kain segitiga/mittela', a: 2, b: 4, c: 6 },
  { nama: 'Gunting', a: 1, b: 1, c: 1 },
  { nama: 'Peniti', a: 12, b: 12, c: 12 },
  { nama: 'Sarung tangan sekali pakai (pasangan)', a: 2, b: 3, c: 4 },
  { nama: 'Masker', a: 2, b: 4, c: 6 },
  { nama: 'Pinset', a: 1, b: 1, c: 1 },
  { nama: 'Lampu senter', a: 1, b: 1, c: 1 },
  { nama: 'Gelas untuk cuci mata', a: 1, b: 1, c: 1 },
  { nama: 'Kantong plastik bersih', a: 1, b: 2, c: 3 },
  { nama: 'Aquades (100 ml lar. saline)', a: 1, b: 1, c: 1, hasExpiry: true },
  { nama: 'Povidon iodin (60 ml)', a: 1, b: 1, c: 1, hasExpiry: true },
  { nama: 'Alkohol 70%', a: 1, b: 1, c: 1, hasExpiry: true },
  { nama: 'Buku panduan P3K di tempat kerja', a: 1, b: 1, c: 1 },
  { nama: 'Buku catatan', a: 1, b: 1, c: 1 },
  { nama: 'Daftar isi kotak', a: 1, b: 1, c: 1 },
]

// Daftar aspek untuk seluruh kategori (Hydrant & 9 alat baru sinkron dari equipmentConfig.js)
export const DEFAULT_ASPEK = {
  apar: [
    'Kondisi selang baik dan tidak robek',
    'Tekanan normal',
    'Tabung tidak karatan',
    'Pin terpasang',
    'Tidak terhalang barang',
    'Safety sign terpasang',
    'Belum kadaluarsa (masih berlaku)',
  ],
  hydrant: CHECKLIST_EQUIPMENT_CONFIG.hydrant.items,
  p3k: [
    'Kotak bersih & tidak rusak',
    'Isi sesuai standar & lengkap',
    'Obat/antiseptik belum kedaluwarsa',
    'Daftar isi & kontak darurat tersedia',
  ],
  ...Object.fromEntries(
    Object.entries(CHECKLIST_EQUIPMENT_CONFIG)
      .filter(([key]) => key !== 'hydrant')
      .map(([key, cfg]) => [key, cfg.items])
  ),
}

// Konfigurasi form checklist untuk APAR, Hydrant, dan 9 alat baru (selain Kotak P3K)
export function getEquipmentConfig(kategori) {
  if (kategori === 'apar') {
    return {
      kategori: 'apar',
      label: 'APAR',
      shortLabel: 'APAR',
      kodePrefix: 'APAR',
      defaultName: 'APAR',
      frekuensi: 'bulanan',
      frekuensiLabel: 'Bulanan',
      options: ['Sesuai', 'Tidak Sesuai'],
      positiveValue: 'Sesuai',
      negativeValue: 'Tidak Sesuai',
      noteLabel: 'Keterangan (opsional)',
      notePlaceholder: 'Tambahkan keterangan bila diperlukan...',
      items: DEFAULT_ASPEK.apar,
      textFields: [],
    }
  }
  return CHECKLIST_EQUIPMENT_CONFIG[kategori] || null
}

export function isChecklistKategori(kategori) {
  return Boolean(getEquipmentConfig(kategori))
}

export function getFrekuensiLabel(kategori) {
  return getEquipmentConfig(kategori)?.frekuensiLabel || 'Bulanan'
}

// Deteksi tipe P3K dari teks spesifikasi/nama alat: 'a', 'b', 'c', atau default 'a'
export function deteksiTipeP3K(asset) {
  const text = `${asset?.spesifikasi || ''} ${asset?.nama_alat || ''}`.toLowerCase()
  if (text.includes('tipe a')) return 'a'
  if (text.includes('tipe b')) return 'b'
  if (text.includes('tipe c')) return 'c'
  return 'a'
}

// Format tanggal YYYY-MM-DD ke format Indonesia (Contoh: 24 Desember 2026)
export function formatTanggalID(dateStr) {
  if (!dateStr) return ''
  const [tahun, bulan, tanggal] = String(dateStr).split('-').map(Number)
  if (!tahun || !bulan || !tanggal) return String(dateStr)
  const namaBulan = [
    'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
    'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
  ]
  const index = bulan - 1
  return `${tanggal} ${namaBulan[index] || ''} ${tahun}`
}