import { supabase } from './supabase'

function safeDecode(value) {
  try {
    return decodeURIComponent(value)
  } catch {
    return String(value || '')
  }
}

function escapeIlikePattern(value) {
  return String(value).replace(/[\\%_]/g, '\\$&')
}

/**
 * Mengekstrak kode alat dari hasil scan QR:
 * - URL penuh: https://domain/alat/APAR-001 atau ?kode=APAR-001
 * - Path relatif: /alat/APAR-001
 * - Teks mentah: APAR-001
 */
export function extractAssetCodeFromQr(rawText) {
  const trimmed = String(rawText || '').trim()
  if (!trimmed) return { code: '', isExternalUrl: false }

  if (/^https?:\/\//i.test(trimmed)) {
    try {
      const parsed = new URL(trimmed)
      const segments = parsed.pathname.split('/').filter(Boolean)

      const routeIdx = segments.findIndex((seg) => {
        const lower = seg.toLowerCase()
        return lower === 'alat' || lower === 'form' || lower === 'inspeksi'
      })
      if (routeIdx !== -1 && segments[routeIdx + 1]) {
        return {
          code: safeDecode(segments[routeIdx + 1]).trim(),
          isExternalUrl: false,
        }
      }

      const paramKey = ['kode', 'kode_alat', 'code', 'asset'].find((k) =>
        parsed.searchParams.get(k)
      )
      if (paramKey) {
        return {
          code: parsed.searchParams.get(paramKey).trim(),
          isExternalUrl: false,
        }
      }

      return { code: '', isExternalUrl: true }
    } catch {
      return { code: '', isExternalUrl: true }
    }
  }

  const relMatch = trimmed.match(/\/(?:alat|form|inspeksi)\/([^/?#]+)/i)
  if (relMatch?.[1]) {
    return {
      code: safeDecode(relMatch[1]).trim(),
      isExternalUrl: false,
    }
  }

  return { code: trimmed, isExternalUrl: false }
}

/**
 * Mencari alat secara case-insensitive:
 * cek daftar lokal dulu (instan), jika tidak ketemu lanjut query ke Supabase.
 */
export async function findAssetByCode(rawCode, localAssets = []) {
  const cleanCode = String(rawCode || '').trim()
  if (!cleanCode) return null

  const lower = cleanCode.toLowerCase()
  const localMatch = localAssets.find(
    (a) => String(a?.kode_alat || '').trim().toLowerCase() === lower
  )
  if (localMatch) return localMatch

  const { data, error } = await supabase
    .from('assets')
    .select('*')
    .ilike('kode_alat', escapeIlikePattern(cleanCode))
    .limit(1)
    .maybeSingle()

  if (error) {
    throw new Error(`Gagal mencari alat di database: ${error.message}`)
  }

  return data || null
}