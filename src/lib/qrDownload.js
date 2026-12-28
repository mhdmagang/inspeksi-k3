import QRCode from 'qrcode'
import { zipSync } from 'fflate'
import { KATEGORI_LABEL, getEquipmentConfig, getFrekuensiLabel } from './helpers'

const DEFAULT_LOGO_URL = `${import.meta.env.BASE_URL}logo-clariant.jpeg`

function getTodayStr() {
  const now = new Date()
  const y = now.getFullYear()
  const m = String(now.getMonth() + 1).padStart(2, '0')
  const d = String(now.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

export function sanitizeFilename(raw) {
  return String(raw || 'alat')
    .trim()
    .replace(/[\\/:*?"<>|]+/g, '-')
    .replace(/\s+/g, '_')
    .replace(/-+/g, '-')
    .replace(/^[-_.]+|[-_.]+$/g, '') || 'alat'
}

export function defaultBuildQrUrl(asset) {
  const kode = asset?.kode_alat || ''
  return `${window.location.origin}/alat/${encodeURIComponent(kode)}`
}

async function loadLogoImage(logoUrl) {
  if (!logoUrl) return null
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
      return img
    } finally {
      // Catatan: biarkan caller menunggu sampai drawImage selesai lewat bitmap di canvas
    }
  } catch {
    return null
  }
}

async function loadLogoBitmap(logoUrl) {
  if (!logoUrl) return null
  try {
    const res = await fetch(logoUrl)
    if (!res.ok) return null
    const ct = res.headers.get('content-type') || ''
    if (!ct.startsWith('image/')) return null
    const blob = await res.blob()
    if (typeof createImageBitmap === 'function') {
      return await createImageBitmap(blob)
    }
    const objUrl = URL.createObjectURL(blob)
    try {
      const img = await new Promise((resolve, reject) => {
        const el = new Image()
        el.onload = () => resolve(el)
        el.onerror = reject
        el.src = objUrl
      })
      const tmp = document.createElement('canvas')
      tmp.width = img.naturalWidth || img.width
      tmp.height = img.naturalHeight || img.height
      tmp.getContext('2d')?.drawImage(img, 0, 0)
      return tmp
    } finally {
      URL.revokeObjectURL(objUrl)
    }
  } catch {
    return null
  }
}

function drawRoundedRect(ctx, x, y, w, h, r) {
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.lineTo(x + w - r, y)
  ctx.quadraticCurveTo(x + w, y, x + w, y + r)
  ctx.lineTo(x + w, y + h - r)
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h)
  ctx.lineTo(x + r, y + h)
  ctx.quadraticCurveTo(x, y + h, x, y + h - r)
  ctx.lineTo(x, y + r)
  ctx.quadraticCurveTo(x, y, x + r, y)
  ctx.closePath()
}

function wrapTextLines(ctx, text, maxWidth, maxLines = 2) {
  const words = String(text || '-').trim().split(/\s+/)
  const lines = []
  let current = ''

  for (let i = 0; i < words.length; i++) {
    const word = words[i]
    const test = current ? `${current} ${word}` : word
    if (ctx.measureText(test).width <= maxWidth) {
      current = test
    } else {
      if (current) lines.push(current)
      current = word
      if (lines.length === maxLines - 1) {
        // Gabung sisa kata di baris terakhir lalu potong dengan elipsis bila kepanjangan
        const rest = [current, ...words.slice(i + 1)].join(' ')
        let truncated = rest
        while (truncated.length > 1 && ctx.measureText(`${truncated}…`).width > maxWidth) {
          truncated = truncated.slice(0, -1)
        }
        lines.push(truncated === rest ? rest : `${truncated.trim()}…`)
        return lines
      }
    }
  }

  if (current) lines.push(current)
  return lines.slice(0, maxLines)
}

async function renderStickerBlob(asset, { url, logoSource }) {
  const W = 600
  const H = 800
  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Canvas 2D tidak didukung browser ini.')

  // Latar putih & border hijau
  ctx.fillStyle = '#FFFFFF'
  ctx.fillRect(0, 0, W, H)

  ctx.strokeStyle = '#047857'
  ctx.lineWidth = 6
  drawRoundedRect(ctx, 12, 12, W - 24, H - 24, 24)
  ctx.stroke()

  // Header strip atas
  ctx.save()
  drawRoundedRect(ctx, 12, 12, W - 24, 98, 22)
  ctx.clip()
  ctx.fillStyle = '#047857'
  ctx.fillRect(12, 12, W - 24, 98)
  ctx.fillRect(12, 76, W - 24, 34)
  ctx.restore()

  // Logo Clariant (kiri) di dalam kotak putih membulat
  if (logoSource) {
    const pillX = 32
    const pillY = 26
    const pillW = 148
    const pillH = 68
    ctx.fillStyle = '#FFFFFF'
    drawRoundedRect(ctx, pillX, pillY, pillW, pillH, 12)
    ctx.fill()

    const natW = logoSource.width || 1
    const natH = logoSource.height || 1
    const scale = Math.min((pillW - 16) / natW, (pillH - 12) / natH)
    const drawW = natW * scale
    const drawH = natH * scale
    ctx.drawImage(
      logoSource,
      pillX + (pillW - drawW) / 2,
      pillY + (pillH - drawH) / 2,
      drawW,
      drawH
    )

    ctx.fillStyle = '#FFFFFF'
    ctx.font = 'bold 24px system-ui, -apple-system, sans-serif'
    ctx.textAlign = 'right'
    ctx.textBaseline = 'middle'
    ctx.fillText('INSPEKSI ALAT K3', W - 36, 52)
    ctx.fillStyle = '#D1FAE5'
    ctx.font = '600 15px system-ui, -apple-system, sans-serif'
    ctx.fillText('Scan QR untuk cek & riwayat', W - 36, 80)
  } else {
    ctx.fillStyle = '#FFFFFF'
    ctx.font = 'bold 28px system-ui, -apple-system, sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText('INSPEKSI ALAT K3', W / 2, 52)
    ctx.fillStyle = '#D1FAE5'
    ctx.font = '600 15px system-ui, -apple-system, sans-serif'
    ctx.fillText('Scan QR untuk cek & riwayat', W / 2, 82)
  }

  // Kode Alat besar
  ctx.fillStyle = '#065F46'
  ctx.font = 'bold 38px system-ui, -apple-system, sans-serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(String(asset?.kode_alat || '-'), W / 2, 152)

  // Gambar QR resolusi tinggi (level H tahan goresan/debu area pabrik)
  const qrSize = 390
  const qrCanvas = document.createElement('canvas')
  await QRCode.toCanvas(qrCanvas, url, {
    width: qrSize,
    margin: 2,
    errorCorrectionLevel: 'H',
    color: {
      dark: '#0F172A',
      light: '#FFFFFF',
    },
  })

  const qrBoxX = (W - (qrSize + 24)) / 2
  const qrBoxY = 186
  ctx.fillStyle = '#FFFFFF'
  ctx.strokeStyle = '#CBD5E1'
  ctx.lineWidth = 2
  drawRoundedRect(ctx, qrBoxX, qrBoxY, qrSize + 24, qrSize + 24, 16)
  ctx.fill()
  ctx.stroke()

  ctx.drawImage(qrCanvas, qrBoxX + 12, qrBoxY + 12, qrSize, qrSize)

  // Blok detail alat di bagian bawah
  const kat = asset?.kategori
  const katLabel = KATEGORI_LABEL[kat] || kat || '-'
  const isSemester = getEquipmentConfig(kat)?.frekuensi === 'semester'
  const katFull = isSemester ? `${katLabel} • ${getFrekuensiLabel(kat)}` : katLabel

  ctx.textAlign = 'center'
  ctx.textBaseline = 'top'

  let cursorY = 622
  ctx.fillStyle = '#0F172A'
  ctx.font = 'bold 23px system-ui, -apple-system, sans-serif'
  const nameLines = wrapTextLines(ctx, asset?.nama_alat || katLabel, W - 76, 2)
  nameLines.forEach((line) => {
    ctx.fillText(line, W / 2, cursorY)
    cursorY += 28
  })

  cursorY += 6
  ctx.fillStyle = '#047857'
  ctx.font = '600 18px system-ui, -apple-system, sans-serif'
  const katLines = wrapTextLines(ctx, katFull, W - 76, 1)
  katLines.forEach((line) => {
    ctx.fillText(line, W / 2, cursorY)
    cursorY += 24
  })

  cursorY += 4
  ctx.fillStyle = '#475569'
  ctx.font = '500 18px system-ui, -apple-system, sans-serif'
  const locLines = wrapTextLines(ctx, `Lokasi: ${asset?.lokasi || '-'}`, W - 76, 2)
  locLines.forEach((line) => {
    ctx.fillText(line, W / 2, cursorY)
    cursorY += 24
  })

  // Footer kecil
  ctx.fillStyle = '#94A3B8'
  ctx.font = '500 13px system-ui, -apple-system, sans-serif'
  ctx.textBaseline = 'bottom'
  ctx.fillText('Sticker QR Resmi • Monitoring Inspeksi K3', W / 2, H - 28)

  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'))
  if (!blob) throw new Error('Gagal membuat file PNG QR.')
  return blob
}

function triggerBlobDownload(blob, filename) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export async function downloadSingleQrPng(
  asset,
  { getQrUrl = defaultBuildQrUrl, logoUrl = DEFAULT_LOGO_URL } = {}
) {
  const logoSource = await loadLogoBitmap(logoUrl)
  try {
    const url = getQrUrl(asset)
    const blob = await renderStickerBlob(asset, { url, logoSource })
    const filename = `QR-${sanitizeFilename(asset?.kode_alat)}.png`
    triggerBlobDownload(blob, filename)
  } finally {
    if (logoSource && typeof logoSource.close === 'function') logoSource.close()
  }
}

export async function downloadMultipleQrZip(
  assets = [],
  {
    getQrUrl = defaultBuildQrUrl,
    logoUrl = DEFAULT_LOGO_URL,
    onProgress,
  } = {}
) {
  if (!assets.length) return
  const logoSource = await loadLogoBitmap(logoUrl)
  const files = {}
  const usedNames = new Set()

  try {
    for (let i = 0; i < assets.length; i++) {
      const asset = assets[i]
      const url = getQrUrl(asset)
      const blob = await renderStickerBlob(asset, { url, logoSource })
      const bytes = new Uint8Array(await blob.arrayBuffer())

      const base = `QR-${sanitizeFilename(asset?.kode_alat)}`
      let fileName = `${base}.png`
      let dup = 2
      while (usedNames.has(fileName)) {
        fileName = `${base}_${dup}.png`
        dup += 1
      }
      usedNames.add(fileName)
      files[fileName] = bytes

      if (typeof onProgress === 'function') {
        onProgress(i + 1, assets.length)
      }
      // Beri jeda singkat agar UI/spinner tetap responsif saat generate puluhan QR
      if ((i + 1) % 3 === 0) {
        await new Promise((r) => setTimeout(r, 0))
      }
    }
  } finally {
    if (logoSource && typeof logoSource.close === 'function') logoSource.close()
  }

  // level: 0 (STORE) karena PNG sudah terkompresi — jauh lebih cepat dan ringan CPU
  const zipped = zipSync(files, { level: 0 })
  const zipBlob = new Blob([zipped], { type: 'application/zip' })
  triggerBlobDownload(zipBlob, `qr-alat-k3-${assets.length}-unit-${getTodayStr()}.zip`)
}

export async function downloadQrSelection(assets = [], options = {}) {
  if (!assets.length) return
  if (assets.length === 1) {
    await downloadSingleQrPng(assets[0], options)
    return
  }
  await downloadMultipleQrZip(assets, options)
}