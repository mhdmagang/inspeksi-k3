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
}

// Daftar aspek sementara (bisa kamu ubah/tambah kapan saja tanpa ubah database)
export const DEFAULT_ASPEK = {
  apar: [
    'Tekanan jarum di zona hijau',
    'Pin pengaman & segel utuh',
    'Selang & nozzle tidak retak/tersumbat',
    'Tabung tidak penyok/berkarat',
    'Akses mudah & rambu terlihat',
  ],
  hydrant: [
    'Box hydrant utuh & mudah dibuka',
    'Selang tidak bocor/berjamur',
    'Nozzle & coupling lengkap',
    'Kran/valve tidak macet',
    'Area depan bebas halangan',
  ],
  p3k: [
    'Kotak bersih & tidak rusak',
    'Isi sesuai standar & lengkap',
    'Obat/antiseptik belum kedaluwarsa',
    'Daftar isi & kontak darurat tersedia',
  ],
}