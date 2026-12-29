import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Download, Loader2 } from 'lucide-react'
import AnimatedNumber from './AnimatedNumber'

const COLORS = {
  laik: '#15803d', // green-700
  laikSoft: '#bbf7d0', // green-200
  perlu: '#dc2626', // red-600
  perluSoft: '#fecaca', // red-200
  belum: '#cbd5e1', // slate-300
  grid: '#e2e8f0',
  axis: '#64748b',
  text: '#0f172a',
  muted: '#475569',
  bgPill: '#f0fdf4',
  pillBorder: '#bbf7d0',
  pillText: '#166534',
}

function niceAxisMax(maxVal) {
  if (maxVal <= 0) return 4
  if (maxVal <= 4) return 4
  const step = Math.ceil(maxVal / 4)
  if (step <= 2) return Math.ceil(maxVal / 2) * 2
  if (step <= 5) return Math.ceil(maxVal / 5) * 5
  const mag = 10 ** Math.floor(Math.log10(step))
  const niceStep = Math.ceil(step / mag) * mag
  return niceStep * 4
}

function truncateText(text, maxChars) {
  const s = String(text || '')
  return s.length > maxChars ? `${s.slice(0, maxChars - 1)}…` : s
}

function roundRectPath(ctx, x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h / 2)
  ctx.beginPath()
  ctx.moveTo(x + radius, y)
  ctx.arcTo(x + w, y, x + w, y + h, radius)
  ctx.arcTo(x + w, y + h, x, y + h, radius)
  ctx.arcTo(x, y + h, x, y, radius)
  ctx.arcTo(x, y, x + w, y, radius)
  ctx.closePath()
}

function computeTooltipStyle(pos, tipW = 208, tipH = 132) {
  const pad = 12
  const gap = 16
  const maxW = Math.max(120, pos.w - pad * 2)
  const w = Math.min(tipW, maxW)
  const h = tipH

  const spaceRight = pos.w - pad - (pos.x + gap)
  const spaceLeft = pos.x - gap - pad

  // Kursor di wilayah kanan -> tooltip di kiri kursor; di kiri -> di kanan kursor
  let placeLeft = pos.x >= pos.w / 2
  if (placeLeft && spaceLeft < w && spaceRight > spaceLeft) {
    placeLeft = false
  } else if (!placeLeft && spaceRight < w && spaceLeft > spaceRight) {
    placeLeft = true
  }

  const rawLeft = placeLeft ? pos.x - gap - w : pos.x + gap
  const maxLeft = Math.max(pad, pos.w - pad - w)
  const left = Math.min(Math.max(pad, rawLeft), maxLeft)

  const spaceBottom = pos.h - pad - (pos.y + gap)
  const spaceTop = pos.y - gap - pad

  // Kursor di wilayah bawah -> tooltip di atas kursor; di atas -> di bawah kursor
  let placeAbove = pos.y >= pos.h / 2
  if (placeAbove && spaceTop < h && spaceBottom > spaceTop) {
    placeAbove = false
  } else if (!placeAbove && spaceBottom < h && spaceTop > spaceBottom) {
    placeAbove = true
  }

  const rawTop = placeAbove ? pos.y - gap - h : pos.y + gap
  const maxTop = Math.max(pad, pos.h - pad - h)
  const top = Math.min(Math.max(pad, rawTop), maxTop)

  return {
    left: `${Math.round(left)}px`,
    top: `${Math.round(top)}px`,
  }
}

/* Wrapper posisi terpisah dari .tooltip-enter agar animasi transform tidak merusak koordinat */
function FloatingTooltip({
  pos,
  contentKey,
  fallbackWidth = 208,
  fallbackHeight = 132,
  className = '',
  children,
}) {
  const tipRef = useRef(null)
  const [size, setSize] = useState({ w: fallbackWidth, h: fallbackHeight })

  useLayoutEffect(() => {
    const el = tipRef.current
    if (!el) return
    const nextW = el.offsetWidth
    const nextH = el.offsetHeight
    if (nextW > 0 && nextH > 0) {
      setSize((prev) =>
        prev.w === nextW && prev.h === nextH ? prev : { w: nextW, h: nextH }
      )
    }
  }, [contentKey, pos.w])

  return (
    <div
      style={computeTooltipStyle(pos, size.w, size.h)}
      className="pointer-events-none absolute z-30 hidden sm:block"
    >
      <div
        ref={tipRef}
        style={{ maxWidth: `${Math.max(120, Math.round(pos.w - 24))}px` }}
        className={`tooltip-enter rounded-xl border border-slate-200 bg-white/95 text-left shadow-lg backdrop-blur-[2px] ${className}`}
      >
        {children}
      </div>
    </div>
  )
}

function downloadCanvas(canvas, filename) {
  return new Promise((resolve) => {
    if (canvas.toBlob) {
      canvas.toBlob((blob) => {
        if (!blob) {
          window.open(canvas.toDataURL('image/png'), '_blank', 'noopener,noreferrer')
          resolve()
          return
        }
        const url = URL.createObjectURL(blob)
        const a = document.createElement('a')
        a.href = url
        a.download = filename
        document.body.appendChild(a)
        a.click()
        document.body.removeChild(a)
        setTimeout(() => URL.revokeObjectURL(url), 1500)
        resolve()
      }, 'image/png')
    } else {
      window.open(canvas.toDataURL('image/png'), '_blank', 'noopener,noreferrer')
      resolve()
    }
  })
}

function drawCardFrame(ctx, x, y, w, h, title, badgeText) {
  ctx.save()
  ctx.fillStyle = '#ffffff'
  roundRectPath(ctx, x, y, w, h, 16)
  ctx.fill()
  ctx.strokeStyle = '#dcfce7'
  ctx.lineWidth = 1.5
  ctx.stroke()

  ctx.fillStyle = COLORS.laik
  roundRectPath(ctx, x + 22, y + 20, 4, 22, 2)
  ctx.fill()

  ctx.fillStyle = COLORS.text
  ctx.font = '700 17px system-ui, -apple-system, Segoe UI, sans-serif'
  ctx.textBaseline = 'middle'
  ctx.textAlign = 'left'
  ctx.fillText(title, x + 36, y + 31)

  if (badgeText) {
    ctx.font = '600 11px system-ui, -apple-system, Segoe UI, sans-serif'
    const padX = 12
    const maxBadgeW = w * 0.48
    let displayBadge = badgeText
    while (ctx.measureText(displayBadge).width + padX * 2 > maxBadgeW && displayBadge.length > 8) {
      displayBadge = `${displayBadge.slice(0, -2)}…`
    }
    const bw = ctx.measureText(displayBadge).width + padX * 2
    const bx = x + w - 22 - bw
    const by = y + 18
    ctx.fillStyle = COLORS.bgPill
    roundRectPath(ctx, bx, by, bw, 26, 13)
    ctx.fill()
    ctx.strokeStyle = COLORS.pillBorder
    ctx.lineWidth = 1
    ctx.stroke()

    ctx.fillStyle = COLORS.pillText
    ctx.textAlign = 'center'
    ctx.fillText(displayBadge, bx + bw / 2, by + 13)
  }
  ctx.restore()
}

function drawLegendRow(ctx, x, y, items) {
  let cursorX = x
  ctx.font = '500 12px system-ui, -apple-system, Segoe UI, sans-serif'
  ctx.textAlign = 'left'
  ctx.textBaseline = 'middle'
  items.forEach((item) => {
    ctx.fillStyle = item.color
    ctx.beginPath()
    ctx.arc(cursorX + 5, y, 5, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = COLORS.muted
    ctx.fillText(item.label, cursorX + 16, y)
    cursorX += 28 + ctx.measureText(item.label).width
  })
}

function drawDonutOnCtx(ctx, x, y, w, h, spec) {
  drawCardFrame(ctx, x, y, w, h, spec.title, spec.badgeText)
  const total = spec.laik + spec.perlu + spec.belum
  const cx = x + 110
  const cy = y + h / 2 + 16
  const r = 64
  const strokeW = 24

  ctx.save()
  ctx.lineWidth = strokeW
  ctx.lineCap = 'butt'

  if (total === 0) {
    ctx.strokeStyle = '#e2e8f0'
    ctx.beginPath()
    ctx.arc(cx, cy, r, 0, Math.PI * 2)
    ctx.stroke()
  } else {
    const segs = [
      { key: 'Laik', val: spec.laik, color: COLORS.laik },
      { key: 'Perlu Perbaikan', val: spec.perlu, color: COLORS.perlu },
      { key: 'Belum Diinspeksi', val: spec.belum, color: COLORS.belum },
    ]
    let start = -Math.PI / 2
    segs.forEach((seg) => {
      if (seg.val <= 0) return
      const angle = (seg.val / total) * Math.PI * 2
      const dimmed =
        spec.statusFilter !== 'semua' && seg.key !== spec.statusFilter
      ctx.globalAlpha = dimmed ? 0.25 : 1
      ctx.strokeStyle = seg.color
      ctx.beginPath()
      ctx.arc(cx, cy, r, start, start + angle)
      ctx.stroke()
      start += angle
    })
  }
  ctx.restore()

  const sudah = spec.laik + spec.perlu
  const centerTop =
    spec.statusFilter === 'Laik'
      ? String(spec.laik)
      : spec.statusFilter === 'Perlu Perbaikan'
        ? String(spec.perlu)
        : `${sudah}/${total}`
  const centerSub =
    spec.statusFilter === 'Laik'
      ? 'Laik'
      : spec.statusFilter === 'Perlu Perbaikan'
        ? 'Perlu'
        : total > 0
          ? `${Math.round((sudah / total) * 100)}% dicek`
          : 'Kosong'

  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillStyle = COLORS.text
  ctx.font = '700 22px system-ui, -apple-system, Segoe UI, sans-serif'
  ctx.fillText(centerTop, cx, cy - 6)
  ctx.fillStyle = COLORS.axis
  ctx.font = '500 11px system-ui, -apple-system, Segoe UI, sans-serif'
  ctx.fillText(centerSub, cx, cy + 16)

  const rx = x + 215
  const rowY = y + 84
  const rows = [
    { label: 'Laik', val: spec.laik, color: COLORS.laik },
    { label: 'Perlu Perbaikan', val: spec.perlu, color: COLORS.perlu },
    { label: 'Belum Diinspeksi', val: spec.belum, color: COLORS.belum },
  ]
  rows.forEach((row, idx) => {
    const ry = rowY + idx * 38
    const pct = total > 0 ? Math.round((row.val / total) * 100) : 0
    ctx.fillStyle = row.color
    ctx.beginPath()
    ctx.arc(rx, ry, 5, 0, Math.PI * 2)
    ctx.fill()
    ctx.textAlign = 'left'
    ctx.fillStyle = COLORS.muted
    ctx.font = '500 13px system-ui, -apple-system, Segoe UI, sans-serif'
    ctx.fillText(row.label, rx + 14, ry)
    ctx.textAlign = 'right'
    ctx.fillStyle = COLORS.text
    ctx.font = '700 13px system-ui, -apple-system, Segoe UI, sans-serif'
    ctx.fillText(`${row.val} (${pct}%)`, x + w - 26, ry)
  })
}

function drawStackedColumnOnCtx(ctx, x, y, w, h, spec) {
  drawCardFrame(ctx, x, y, w, h, spec.title, spec.badgeText)
  drawLegendRow(ctx, x + 26, y + 60, [
    { label: 'Laik', color: COLORS.laik },
    { label: 'Perlu Perbaikan', color: COLORS.perlu },
  ])

  const padL = 50
  const padR = 24
  const padT = 88
  const padB = 46
  const plotX = x + padL
  const plotY = y + padT
  const plotW = w - padL - padR
  const plotH = h - padT - padB

  const data = spec.data || []
  const maxVal = Math.max(0, ...data.map((d) => d.laik + d.perlu))
  const axisMax = niceAxisMax(maxVal)

  ctx.font = '500 11px system-ui, -apple-system, Segoe UI, sans-serif'
  ctx.textBaseline = 'middle'
  for (let i = 0; i <= 4; i++) {
    const gy = plotY + plotH - (i / 4) * plotH
    const gv = Math.round((i / 4) * axisMax)
    ctx.strokeStyle = i === 0 ? '#94a3b8' : COLORS.grid
    ctx.lineWidth = i === 0 ? 1.2 : 1
    ctx.setLineDash(i === 0 ? [] : [4, 4])
    ctx.beginPath()
    ctx.moveTo(plotX, gy)
    ctx.lineTo(plotX + plotW, gy)
    ctx.stroke()
    ctx.setLineDash([])

    ctx.fillStyle = COLORS.axis
    ctx.textAlign = 'right'
    ctx.fillText(String(gv), plotX - 8, gy)
  }

  if (data.length === 0) {
    ctx.fillStyle = COLORS.axis
    ctx.textAlign = 'center'
    ctx.font = '500 13px system-ui, -apple-system, Segoe UI, sans-serif'
    ctx.fillText('Belum ada data pada filter ini', plotX + plotW / 2, plotY + plotH / 2)
    return
  }

  const slotW = plotW / data.length
  const barW = Math.min(48, Math.max(14, slotW * 0.56))

  data.forEach((d, idx) => {
    const bx = plotX + idx * slotW + (slotW - barW) / 2
    const laikH = (d.laik / axisMax) * plotH
    const perluH = (d.perlu / axisMax) * plotH
    const total = d.laik + d.perlu

    if (laikH > 0) {
      ctx.fillStyle = COLORS.laik
      if (perluH === 0) {
        roundRectPath(ctx, bx, plotY + plotH - laikH, barW, laikH, 5)
        ctx.fill()
      } else {
        ctx.fillRect(bx, plotY + plotH - laikH, barW, laikH)
      }
    }
    if (perluH > 0) {
      ctx.fillStyle = COLORS.perlu
      roundRectPath(ctx, bx, plotY + plotH - laikH - perluH, barW, perluH, 5)
      ctx.fill()
    }
    if (total > 0) {
      ctx.fillStyle = COLORS.text
      ctx.textAlign = 'center'
      ctx.textBaseline = 'bottom'
      ctx.font = '700 11px system-ui, -apple-system, Segoe UI, sans-serif'
      ctx.fillText(String(total), bx + barW / 2, plotY + plotH - laikH - perluH - 4)
    }

    ctx.fillStyle = COLORS.axis
    ctx.textAlign = 'center'
    ctx.textBaseline = 'top'
    ctx.font = '500 11px system-ui, -apple-system, Segoe UI, sans-serif'
    ctx.fillText(truncateText(d.shortLabel || d.label, 12), bx + barW / 2, plotY + plotH + 10)
  })
}

function drawHorizontalStackedOnCtx(ctx, x, y, w, h, spec) {
  drawCardFrame(ctx, x, y, w, h, spec.title, spec.badgeText)
  drawLegendRow(ctx, x + 26, y + 60, [
    { label: 'Laik', color: COLORS.laik },
    { label: 'Perlu Perbaikan', color: COLORS.perlu },
  ])

  const data = (spec.data || []).slice(0, 12)
  const padL = 175
  const padR = 48
  const padT = 82
  const padB = 34
  const plotX = x + padL
  const plotY = y + padT
  const plotW = w - padL - padR
  const plotH = h - padT - padB

  if (data.length === 0) {
    ctx.fillStyle = COLORS.axis
    ctx.textAlign = 'center'
    ctx.font = '500 13px system-ui, -apple-system, Segoe UI, sans-serif'
    ctx.fillText('Belum ada data pada filter ini', x + w / 2, plotY + plotH / 2)
    return
  }

  const maxVal = Math.max(0, ...data.map((d) => d.laik + d.perlu))
  const axisMax = niceAxisMax(maxVal)

  for (let i = 0; i <= 4; i++) {
    const gx = plotX + (i / 4) * plotW
    const gv = Math.round((i / 4) * axisMax)
    ctx.strokeStyle = i === 0 ? '#94a3b8' : COLORS.grid
    ctx.lineWidth = i === 0 ? 1.2 : 1
    ctx.setLineDash(i === 0 ? [] : [4, 4])
    ctx.beginPath()
    ctx.moveTo(gx, plotY)
    ctx.lineTo(gx, plotY + plotH)
    ctx.stroke()
    ctx.setLineDash([])

    ctx.fillStyle = COLORS.axis
    ctx.textAlign = 'center'
    ctx.textBaseline = 'top'
    ctx.font = '500 10px system-ui, -apple-system, Segoe UI, sans-serif'
    ctx.fillText(String(gv), gx, plotY + plotH + 6)
  }

  const rowH = plotH / data.length
  const barH = Math.min(24, Math.max(12, rowH * 0.62))

  data.forEach((d, idx) => {
    const cy = plotY + idx * rowH + rowH / 2
    const by = cy - barH / 2
    const laikW = (d.laik / axisMax) * plotW
    const perluW = (d.perlu / axisMax) * plotW
    const total = d.laik + d.perlu

    ctx.fillStyle = COLORS.muted
    ctx.textAlign = 'right'
    ctx.textBaseline = 'middle'
    ctx.font = '500 12px system-ui, -apple-system, Segoe UI, sans-serif'
    ctx.fillText(truncateText(d.label, 24), plotX - 10, cy)

    if (laikW > 0) {
      ctx.fillStyle = COLORS.laik
      ctx.fillRect(plotX, by, laikW, barH)
    }
    if (perluW > 0) {
      ctx.fillStyle = COLORS.perlu
      ctx.fillRect(plotX + laikW, by, perluW, barH)
    }
    ctx.fillStyle = COLORS.text
    ctx.textAlign = 'left'
    ctx.font = '700 11px system-ui, -apple-system, Segoe UI, sans-serif'
    ctx.fillText(String(total), plotX + laikW + perluW + 7, cy)
  })
}

export async function exportSingleChartPng(spec, filename) {
  const scale = 2
  const width = spec.type === 'donut' ? 520 : 880
  const height =
    spec.type === 'donut'
      ? 240
      : spec.type === 'horizontal'
        ? Math.max(260, 128 + Math.min(12, (spec.data || []).length) * 34)
        : 340

  const canvas = document.createElement('canvas')
  canvas.width = width * scale
  canvas.height = (height + 34) * scale
  const ctx = canvas.getContext('2d')
  ctx.scale(scale, scale)

  ctx.fillStyle = '#f8fafc'
  ctx.fillRect(0, 0, width, height + 34)

  if (spec.type === 'donut') {
    drawDonutOnCtx(ctx, 0, 0, width, height, spec)
  } else if (spec.type === 'horizontal') {
    drawHorizontalStackedOnCtx(ctx, 0, 0, width, height, spec)
  } else {
    drawStackedColumnOnCtx(ctx, 0, 0, width, height, spec)
  }

  ctx.fillStyle = '#64748b'
  ctx.font = '500 11px system-ui, -apple-system, Segoe UI, sans-serif'
  ctx.textAlign = 'left'
  ctx.textBaseline = 'middle'
  ctx.fillText(
    `Inspeksi K3 Clariant Site Cileungsi • Diunduh ${new Date().toLocaleDateString('id-ID')}`,
    16,
    height + 17
  )

  await downloadCanvas(canvas, filename)
}

export async function exportAllChartsPng(specs, filterLabel, fileDate) {
  const scale = 2
  const width = 960
  const pad = 24
  const gap = 20
  const cardW = width - pad * 2
  const headerH = 68
  const footerH = 34

  const layout = []
  let yCursor = headerH + 14

  const donutSpecs = specs.filter((s) => s.type === 'donut')
  const nonDonutSpecs = specs.filter((s) => s.type !== 'donut')

  if (donutSpecs.length > 0) {
    if (donutSpecs.length === 1) {
      layout.push({ spec: donutSpecs[0], x: pad, y: yCursor, w: cardW, h: 230 })
      yCursor += 230 + gap
    } else {
      const colW = (cardW - gap) / 2
      donutSpecs.forEach((s, idx) => {
        const col = idx % 2
        const row = Math.floor(idx / 2)
        const isLastOdd = donutSpecs.length % 2 === 1 && idx === donutSpecs.length - 1
        layout.push({
          spec: s,
          x: pad + (isLastOdd ? 0 : col * (colW + gap)),
          y: yCursor + row * (230 + gap),
          w: isLastOdd ? cardW : colW,
          h: 230,
        })
      })
      const totalRows = Math.ceil(donutSpecs.length / 2)
      yCursor += totalRows * (230 + gap)
    }
  }

  nonDonutSpecs.forEach((s) => {
    const ch =
      s.type === 'horizontal'
        ? Math.max(250, 124 + Math.min(12, (s.data || []).length) * 32)
        : 330
    layout.push({ spec: s, x: pad, y: yCursor, w: cardW, h: ch })
    yCursor += ch + gap
  })

  const totalH = yCursor + footerH
  const canvas = document.createElement('canvas')
  canvas.width = width * scale
  canvas.height = totalH * scale
  const ctx = canvas.getContext('2d')
  ctx.scale(scale, scale)

  ctx.fillStyle = '#f0fdf4'
  ctx.fillRect(0, 0, width, totalH)

  ctx.fillStyle = COLORS.laik
  ctx.fillRect(0, 0, width, headerH)
  ctx.fillStyle = '#ffffff'
  ctx.textAlign = 'left'
  ctx.textBaseline = 'middle'
  ctx.font = '700 20px system-ui, -apple-system, Segoe UI, sans-serif'
  ctx.fillText('Laporan Grafik Monitoring Inspeksi K3', pad, 26)
  ctx.fillStyle = '#dcfce7'
  ctx.font = '500 12px system-ui, -apple-system, Segoe UI, sans-serif'
  ctx.fillText(`Filter: ${filterLabel}`, pad, 49)

  layout.forEach(({ spec, x, y, w, h }) => {
    if (spec.type === 'donut') {
      drawDonutOnCtx(ctx, x, y, w, h, spec)
    } else if (spec.type === 'horizontal') {
      drawHorizontalStackedOnCtx(ctx, x, y, w, h, spec)
    } else {
      drawStackedColumnOnCtx(ctx, x, y, w, h, spec)
    }
  })

  ctx.fillStyle = '#475569'
  ctx.font = '500 11px system-ui, -apple-system, Segoe UI, sans-serif'
  ctx.textAlign = 'left'
  ctx.textBaseline = 'middle'
  ctx.fillText(
    `PT Clariant Adsorbents Indonesia — Site Cileungsi • Dicetak ${new Date().toLocaleString('id-ID')}`,
    pad,
    totalH - 18
  )

  await downloadCanvas(canvas, `dashboard-inspeksi-k3-${fileDate}.png`)
}

function ChartCardHeader({ title, subtitle, badgeText, onDownload, downloading }) {
  return (
    <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
      <div className="flex min-w-0 items-start gap-2.5">
        <span className="mt-0.5 h-5 w-1 shrink-0 rounded-full bg-green-700" />
        <div className="min-w-0">
          <h3 className="truncate text-sm font-bold text-slate-900 sm:text-base">{title}</h3>
          {subtitle && <p className="text-xs text-slate-500">{subtitle}</p>}
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-1.5">
        {badgeText && (
          <span className="hidden rounded-full border border-green-200 bg-green-50 px-2.5 py-0.5 text-[11px] font-semibold text-green-800 sm:inline-block">
            {badgeText}
          </span>
        )}
        {onDownload && (
          <button
            type="button"
            onClick={onDownload}
            disabled={downloading}
            title="Unduh grafik sebagai PNG"
            aria-label={`Unduh grafik ${title}`}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition hover:border-green-300 hover:bg-green-50 hover:text-green-700 active:scale-95 disabled:opacity-50"
          >
            {downloading ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Download className="h-3.5 w-3.5" />
            )}
          </button>
        )}
      </div>
    </div>
  )
}

/* Komponen SVG donat terpisah supaya remount cleanly saat filter/data berubah dan menggambar lingkaran dari 0° */
function DonutRingSvg({
  segments,
  total,
  r,
  circumference,
  activeKey,
  onEnter,
  onLeave,
  onPointerDown,
  onToggle,
}) {
  const [revealed, setRevealed] = useState(false)

  useEffect(() => {
    let raf2 = 0
    const raf1 = requestAnimationFrame(() => {
      raf2 = requestAnimationFrame(() => setRevealed(true))
    })
    return () => {
      cancelAnimationFrame(raf1)
      cancelAnimationFrame(raf2)
    }
  }, [])

  return (
    <svg
      viewBox="0 0 120 120"
      className="h-full w-full -rotate-90"
      onPointerLeave={onLeave}
    >
      <circle
        cx="60"
        cy="60"
        r={r}
        fill="none"
        stroke="#f1f5f9"
        strokeWidth="16"
      />
      {total > 0 &&
        segments.map((seg, idx) => {
          if (seg.value <= 0) return null
          const isActive = activeKey === seg.key
          const opacity =
            activeKey && !isActive
              ? 0.28
              : seg.dimmedByFilter
                ? 0.22
                : 1
          return (
            <circle
              key={seg.key}
              cx="60"
              cy="60"
              r={r}
              fill="none"
              stroke={seg.color}
              strokeWidth={isActive ? 19 : 16}
              strokeDasharray={`${revealed ? seg.length : 0} ${circumference}`}
              strokeDashoffset={revealed ? seg.offset : 0}
              className="cursor-pointer"
              style={{
                opacity,
                transition: `stroke-dasharray 720ms cubic-bezier(0.22, 1, 0.36, 1) ${idx * 45}ms, stroke-dashoffset 720ms cubic-bezier(0.22, 1, 0.36, 1) ${idx * 45}ms, stroke-width 150ms ease, opacity 180ms ease`,
              }}
              onPointerEnter={(e) => onEnter(seg.key, e)}
              onPointerDown={onPointerDown}
              onClick={(e) => {
                e.stopPropagation()
                onToggle(seg.key)
              }}
            />
          )
        })}
    </svg>
  )
}

export function DonutChartCard({
  title,
  subtitle,
  laik,
  perlu,
  belum,
  statusFilter,
  badgeText,
  expanded = false,
  onDownload,
  downloading = false,
  animationKey,
}) {
  const [activeKey, setActiveKey] = useState(null)
  const [tooltipPos, setTooltipPos] = useState(null)
  const cardRef = useRef(null)
  const pointerTypeRef = useRef('mouse')

  const total = laik + perlu + belum
  const sudah = laik + perlu
  const r = 44
  const circumference = 2 * Math.PI * r

  const rawSegments = [
    { key: 'Laik', label: 'Laik', value: laik, color: COLORS.laik },
    { key: 'Perlu Perbaikan', label: 'Perlu Perbaikan', value: perlu, color: COLORS.perlu },
    { key: 'Belum Diinspeksi', label: 'Belum Diinspeksi', value: belum, color: COLORS.belum },
  ]

  let cumulative = 0
  const segments = rawSegments.map((seg) => {
    const length = total > 0 ? (seg.value / total) * circumference : 0
    const offset = -cumulative
    cumulative += length
    const pct = total > 0 ? Math.round((seg.value / total) * 100) : 0
    const dimmedByFilter = statusFilter !== 'semua' && seg.key !== statusFilter
    return { ...seg, length, offset, pct, dimmedByFilter }
  })

  const activeSeg = segments.find((s) => s.key === activeKey) || null

  function updateCursor(e) {
    if (!cardRef.current || (e.pointerType || 'mouse') === 'touch') return
    const rect = cardRef.current.getBoundingClientRect()
    setTooltipPos({
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
      w: rect.width,
      h: rect.height,
    })
  }

  function handlePointerEnter(key, e) {
    pointerTypeRef.current = e.pointerType || 'mouse'
    if (pointerTypeRef.current !== 'touch') {
      setActiveKey(key)
      updateCursor(e)
    }
  }

  function handlePointerLeave(e) {
    if ((e.pointerType || 'mouse') !== 'touch') {
      setActiveKey(null)
      setTooltipPos(null)
    }
  }

  function handleToggle(key) {
    if (pointerTypeRef.current === 'touch') {
      setActiveKey((prev) => (prev === key ? null : key))
    } else {
      setActiveKey(key)
    }
  }

  return (
    <div
      ref={cardRef}
      onClick={() => {
        if (pointerTypeRef.current === 'touch') setActiveKey(null)
      }}
      className="card-enter relative flex h-full flex-col rounded-2xl border border-green-100 bg-white p-4 shadow-sm transition-shadow duration-200 hover:shadow-md sm:p-5"
    >
      <ChartCardHeader
        title={title}
        subtitle={subtitle}
        badgeText={expanded ? badgeText : undefined}
        onDownload={onDownload}
        downloading={downloading}
      />

      <div
        className={`flex flex-1 flex-col items-center justify-center gap-4 ${
          expanded ? 'sm:flex-row sm:gap-8' : ''
        }`}
      >
        <div
          className={`donut-enter relative shrink-0 ${expanded ? 'h-44 w-44' : 'h-36 w-36'}`}
          onPointerMove={updateCursor}
        >
          <DonutRingSvg
            key={`${animationKey || 'donut'}-${total}-${laik}-${perlu}-${belum}`}
            segments={segments}
            total={total}
            r={r}
            circumference={circumference}
            activeKey={activeKey}
            onEnter={handlePointerEnter}
            onLeave={handlePointerLeave}
            onPointerDown={(e) => {
              pointerTypeRef.current = e.pointerType || 'mouse'
            }}
            onToggle={handleToggle}
          />

          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
            <span className={`font-bold tabular-nums text-slate-900 ${expanded ? 'text-2xl' : 'text-xl'}`}>
              {activeSeg ? (
                activeSeg.value
              ) : statusFilter === 'Laik' ? (
                <AnimatedNumber value={laik} />
              ) : statusFilter === 'Perlu Perbaikan' ? (
                <AnimatedNumber value={perlu} />
              ) : (
                <>
                  <AnimatedNumber value={sudah} />/<AnimatedNumber value={total} />
                </>
              )}
            </span>
            <span className="max-w-[78px] truncate text-[11px] font-medium text-slate-500">
              {activeSeg
                ? `${activeSeg.pct}% • ${
                    activeSeg.key === 'Perlu Perbaikan'
                      ? 'Perlu'
                      : activeSeg.key === 'Belum Diinspeksi'
                        ? 'Belum'
                        : 'Laik'
                  }`
                : statusFilter === 'Laik'
                  ? 'Laik'
                  : statusFilter === 'Perlu Perbaikan'
                    ? 'Perlu'
                    : total > 0
                      ? `${Math.round((sudah / total) * 100)}% dicek`
                      : 'Kosong'}
            </span>
          </div>
        </div>

        <div className={`w-full space-y-2 ${expanded ? 'max-w-sm' : ''}`}>
          {segments.map((seg) => {
            const isActive = activeKey === seg.key
            return (
              <button
                key={seg.key}
                type="button"
                onPointerEnter={(e) => handlePointerEnter(seg.key, e)}
                onPointerMove={updateCursor}
                onPointerLeave={handlePointerLeave}
                onPointerDown={(e) => {
                  pointerTypeRef.current = e.pointerType || 'mouse'
                }}
                onClick={(e) => {
                  e.stopPropagation()
                  handleToggle(seg.key)
                }}
                className={`w-full rounded-xl border px-3 py-2 text-left transition-all duration-150 ${
                  isActive
                    ? 'border-green-300 bg-green-50 shadow-xs'
                    : seg.dimmedByFilter
                      ? 'border-slate-100 bg-slate-50/50 opacity-50 hover:opacity-100'
                      : 'border-slate-100 bg-slate-50/70 hover:border-green-200 hover:bg-green-50/40'
                }`}
              >
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="flex items-center gap-2 font-medium text-slate-700">
                    <span
                      className="h-2.5 w-2.5 shrink-0 rounded-full"
                      style={{ backgroundColor: seg.color }}
                    />
                    {seg.label}
                  </span>
                  <span className="font-bold tabular-nums text-slate-900">
                    <AnimatedNumber value={seg.value} />{' '}
                    <span className="font-normal text-slate-500">
                      (<AnimatedNumber value={seg.pct} suffix="%" />)
                    </span>
                  </span>
                </div>
                {expanded && (
                  <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-200/70">
                    <div
                      key={`${animationKey || 'donut-bar'}-${seg.pct}`}
                      className="bar-grow-x h-full rounded-full"
                      style={{ width: `${seg.pct}%`, backgroundColor: seg.color }}
                    />
                  </div>
                )}
              </button>
            )
          })}
        </div>
      </div>

      {/* Floating Tooltip Mengikuti Kursor (Desktop / Tablet) */}
      {activeSeg && tooltipPos && (
        <FloatingTooltip
          pos={tooltipPos}
          contentKey={`${activeSeg.key}-${activeSeg.value}-${activeSeg.pct}`}
          fallbackWidth={176}
          fallbackHeight={72}
          className="w-44 p-2.5"
        >
          <div className="flex items-center gap-1.5">
            <span
              className="h-2.5 w-2.5 shrink-0 rounded-full"
              style={{ backgroundColor: activeSeg.color }}
            />
            <span className="text-xs font-bold text-slate-900">{activeSeg.label}</span>
          </div>
          <p className="mt-1 text-xs font-semibold tabular-nums text-slate-700">
            {activeSeg.value} unit{' '}
            <span className="font-normal text-slate-500">({activeSeg.pct}%)</span>
          </p>
        </FloatingTooltip>
      )}
    </div>
  )
}

export function StackedColumnChart({
  title,
  subtitle,
  badgeText,
  data,
  onDownload,
  downloading = false,
  animationKey,
  minScrollWidth = 460,
}) {
  const [activeIdx, setActiveIdx] = useState(null)
  const [tooltipPos, setTooltipPos] = useState(null)
  const cardRef = useRef(null)
  const pointerTypeRef = useRef('mouse')

  const maxVal = Math.max(0, ...data.map((d) => d.laik + d.perlu))
  const axisMax = niceAxisMax(maxVal)
  const ticks = [4, 3, 2, 1, 0].map((i) => Math.round((i / 4) * axisMax))
  const activeItem = activeIdx !== null ? data[activeIdx] || null : null

  function updateCursor(e) {
    if (!cardRef.current || (e.pointerType || 'mouse') === 'touch') return
    const rect = cardRef.current.getBoundingClientRect()
    setTooltipPos({
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
      w: rect.width,
      h: rect.height,
    })
  }

  function handleEnter(idx, e) {
    pointerTypeRef.current = e.pointerType || 'mouse'
    if (pointerTypeRef.current !== 'touch') {
      setActiveIdx(idx)
      updateCursor(e)
    }
  }

  function handleLeave(e) {
    if ((e.pointerType || 'mouse') !== 'touch') {
      setActiveIdx(null)
      setTooltipPos(null)
    }
  }

  function handleTap(idx) {
    if (pointerTypeRef.current === 'touch') {
      setActiveIdx((prev) => (prev === idx ? null : idx))
    } else {
      setActiveIdx(idx)
    }
  }

  return (
    <div
      ref={cardRef}
      onClick={() => {
        if (pointerTypeRef.current === 'touch') setActiveIdx(null)
      }}
      className="card-enter relative rounded-2xl border border-green-100 bg-white p-4 shadow-sm transition-shadow duration-200 hover:shadow-md sm:p-5"
    >
      <ChartCardHeader
        title={title}
        subtitle={subtitle}
        badgeText={badgeText}
        onDownload={onDownload}
        downloading={downloading}
      />

      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-green-700" />
            Laik
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-red-600" />
            Perlu Perbaikan
          </span>
        </div>

        {badgeText && (
          <span className="rounded-full border border-green-200 bg-green-50 px-2 py-0.5 text-[10px] font-semibold text-green-800 sm:hidden">
            {badgeText}
          </span>
        )}
      </div>

      {/* Tooltip khusus mobile agar tidak terpotong di tepi layar */}
      <div className="mb-2 min-h-[2.75rem] sm:hidden">
        {activeItem ? (
          <div className="tooltip-enter flex flex-wrap items-center justify-between gap-2 rounded-xl border border-green-200 bg-green-50/80 px-3 py-2 text-xs">
            <span className="font-bold text-slate-900">{activeItem.label}</span>
            <div className="flex items-center gap-3 tabular-nums">
              <span className="inline-flex items-center gap-1 text-green-800">
                <span className="h-2 w-2 rounded-full bg-green-700" />
                <strong>{activeItem.laik}</strong>
              </span>
              <span className="inline-flex items-center gap-1 text-red-700">
                <span className="h-2 w-2 rounded-full bg-red-600" />
                <strong>{activeItem.perlu}</strong>
              </span>
              <span className="font-bold text-slate-800">
                Total: {activeItem.laik + activeItem.perlu}
              </span>
            </div>
          </div>
        ) : (
          <p className="py-2 text-[11px] text-slate-400">
            Ketuk batang atau kolom untuk melihat detail jumlah inspeksi.
          </p>
        )}
      </div>

      <div className="overflow-x-auto pb-1">
        <div
          style={{ minWidth: data.length > 6 ? `${minScrollWidth}px` : '100%' }}
          className="relative"
          onPointerMove={updateCursor}
          onPointerLeave={handleLeave}
        >
          <div className="flex h-56 items-stretch sm:h-64">
            {/* Y Axis */}
            <div className="flex w-8 shrink-0 flex-col justify-between pb-8 pr-1.5 text-right text-[11px] font-medium tabular-nums text-slate-400 sm:w-10">
              {ticks.map((t, i) => (
                <span key={`${t}-${i}`} className="leading-none">
                  {t}
                </span>
              ))}
            </div>

            {/* Plot Area */}
            <div className="relative flex-1 pb-8">
              {/* Gridlines */}
              <div className="pointer-events-none absolute inset-x-0 bottom-8 top-0 flex flex-col justify-between">
                {ticks.map((t, i) => (
                  <div
                    key={`g-${t}-${i}`}
                    className={`w-full ${
                      i === ticks.length - 1
                        ? 'border-b border-slate-400/70'
                        : 'border-b border-dashed border-slate-200'
                    }`}
                  />
                ))}
              </div>

              {/* Columns */}
              <div
                key={animationKey}
                className="relative flex h-full items-end"
              >
                {data.map((d, idx) => {
                  const total = d.laik + d.perlu
                  const laikPct = axisMax > 0 ? (d.laik / axisMax) * 100 : 0
                  const perluPct = axisMax > 0 ? (d.perlu / axisMax) * 100 : 0
                  const isActive = activeIdx === idx

                  return (
                    <div
                      key={d.key || d.label}
                      onPointerEnter={(e) => handleEnter(idx, e)}
                      onPointerDown={(e) => {
                        pointerTypeRef.current = e.pointerType || 'mouse'
                      }}
                      onClick={(e) => {
                        e.stopPropagation()
                        handleTap(idx)
                      }}
                      className={`group relative flex h-full flex-1 cursor-pointer flex-col items-center justify-end transition-colors duration-150 ${
                        isActive ? 'bg-green-50/90' : 'hover:bg-green-50/60'
                      }`}
                    >
                      <span
                        className={`mb-1 text-[11px] font-bold tabular-nums transition-opacity ${
                          total > 0 ? 'text-slate-700 opacity-100' : 'text-transparent opacity-0'
                        }`}
                      >
                        {total}
                      </span>

                      <div
                        className="bar-grow-y flex w-6 flex-col justify-end overflow-hidden rounded-t-md sm:w-8 md:w-10"
                        style={{
                          height: `${Math.min(100, laikPct + perluPct)}%`,
                          animationDelay: `${Math.min(idx * 30, 320)}ms`,
                        }}
                      >
                        {d.perlu > 0 && (
                          <div
                            className="w-full bg-gradient-to-t from-red-600 to-red-500 transition-opacity"
                            style={{
                              height: `${total > 0 ? (d.perlu / total) * 100 : 0}%`,
                            }}
                          />
                        )}
                        {d.laik > 0 && (
                          <div
                            className="w-full bg-gradient-to-t from-green-700 to-green-500 transition-opacity"
                            style={{
                              height: `${total > 0 ? (d.laik / total) * 100 : 0}%`,
                            }}
                          />
                        )}
                      </div>

                      <span
                        className={`pointer-events-none absolute -bottom-6 w-full truncate px-0.5 text-center text-[10px] font-medium sm:text-[11px] ${
                          isActive ? 'font-bold text-green-800' : 'text-slate-500'
                        }`}
                      >
                        {d.shortLabel || d.label}
                      </span>
                    </div>
                  )
                })}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Floating Tooltip Mengikuti Kursor (Desktop / Tablet, tetap di dalam kartu) */}
      {activeItem && tooltipPos && (
        <FloatingTooltip
          pos={tooltipPos}
          contentKey={`${activeItem.key || activeItem.label}-${activeItem.laik}-${activeItem.perlu}`}
          fallbackWidth={208}
          fallbackHeight={132}
          className="w-52 p-3"
        >
          <p className="text-[10px] font-bold uppercase tracking-wider text-green-700">
            Detail Inspeksi
          </p>
          <p className="mt-0.5 text-xs font-bold text-slate-900">{activeItem.label}</p>
          <div className="mt-2 space-y-1 text-xs tabular-nums">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-slate-600">
                <span className="h-2 w-2 rounded-full bg-green-700" />
                Laik
              </span>
              <span className="font-bold text-slate-900">{activeItem.laik}</span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-slate-600">
                <span className="h-2 w-2 rounded-full bg-red-600" />
                Perlu Perbaikan
              </span>
              <span className="font-bold text-slate-900">{activeItem.perlu}</span>
            </div>
            <div className="flex items-center justify-between gap-2 border-t border-slate-100 pt-1">
              <span className="font-medium text-slate-600">Total</span>
              <span className="font-bold text-green-800">
                {activeItem.laik + activeItem.perlu} inspeksi
              </span>
            </div>
          </div>
        </FloatingTooltip>
      )}

      {data.length > 6 && (
        <p className="mt-1 text-center text-[10px] text-slate-400 sm:hidden">
          Geser grafik ke kiri/kanan untuk melihat semua periode.
        </p>
      )}
    </div>
  )
}

export function HorizontalStackedBarChart({
  title,
  subtitle,
  badgeText,
  data,
  onDownload,
  downloading = false,
  animationKey,
  tooltipTitle = 'Detail Inspeksi',
  emptyText = 'Belum ada data pada filter ini.',
  collapseLabel = 'Ringkas ke 8 Teratas',
  expandLabel,
}) {
  const [activeIdx, setActiveIdx] = useState(null)
  const [tooltipPos, setTooltipPos] = useState(null)
  const [showAll, setShowAll] = useState(false)
  const cardRef = useRef(null)
  const pointerTypeRef = useRef('mouse')

  const displayed = showAll ? data : data.slice(0, 8)
  const maxVal = Math.max(0, ...data.map((d) => d.laik + d.perlu))
  const axisMax = niceAxisMax(maxVal)
  const ticks = [0, 1, 2, 3, 4].map((i) => Math.round((i / 4) * axisMax))
  const activeItem = activeIdx !== null ? displayed[activeIdx] || null : null

  function updateCursor(e) {
    if (!cardRef.current || (e.pointerType || 'mouse') === 'touch') return
    const rect = cardRef.current.getBoundingClientRect()
    setTooltipPos({
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
      w: rect.width,
      h: rect.height,
    })
  }

  function handleEnter(idx, e) {
    pointerTypeRef.current = e.pointerType || 'mouse'
    if (pointerTypeRef.current !== 'touch') {
      setActiveIdx(idx)
      updateCursor(e)
    }
  }

  function handleLeave(e) {
    if ((e.pointerType || 'mouse') !== 'touch') {
      setActiveIdx(null)
      setTooltipPos(null)
    }
  }

  function handleTap(idx) {
    if (pointerTypeRef.current === 'touch') {
      setActiveIdx((prev) => (prev === idx ? null : idx))
    } else {
      setActiveIdx(idx)
    }
  }

  return (
    <div
      ref={cardRef}
      onClick={() => {
        if (pointerTypeRef.current === 'touch') setActiveIdx(null)
      }}
      className="card-enter relative flex h-full flex-col rounded-2xl border border-green-100 bg-white p-4 shadow-sm transition-shadow duration-200 hover:shadow-md sm:p-5"
    >
      <ChartCardHeader
        title={title}
        subtitle={subtitle}
        badgeText={badgeText}
        onDownload={onDownload}
        downloading={downloading}
      />

      <div className="mb-3 flex flex-wrap items-center gap-3 text-xs text-slate-600">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-green-700" />
          Laik
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-red-600" />
          Perlu Perbaikan
        </span>
      </div>

      {/* Tooltip detail mobile */}
      {activeItem && (
        <div className="tooltip-enter mb-2 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-green-200 bg-green-50/80 px-3 py-2 text-xs sm:hidden">
          <span className="font-bold text-slate-900">{activeItem.label}</span>
          <div className="flex items-center gap-3 tabular-nums">
            <span className="text-green-800">
              Laik: <strong>{activeItem.laik}</strong>
            </span>
            <span className="text-red-700">
              Perlu: <strong>{activeItem.perlu}</strong>
            </span>
          </div>
        </div>
      )}

      {displayed.length === 0 ? (
        <div className="flex flex-1 items-center justify-center rounded-xl border border-dashed border-slate-200 py-12 text-sm text-slate-400">
          {emptyText}
        </div>
      ) : (
        <div
          key={animationKey}
          className="flex-1 space-y-1.5"
          onPointerMove={updateCursor}
          onPointerLeave={handleLeave}
        >
          {displayed.map((d, idx) => {
            const total = d.laik + d.perlu
            const laikW = axisMax > 0 ? (d.laik / axisMax) * 100 : 0
            const perluW = axisMax > 0 ? (d.perlu / axisMax) * 100 : 0
            const isActive = activeIdx === idx

            return (
              <div
                key={d.key || d.label}
                onPointerEnter={(e) => handleEnter(idx, e)}
                onPointerDown={(e) => {
                  pointerTypeRef.current = e.pointerType || 'mouse'
                }}
                onClick={(e) => {
                  e.stopPropagation()
                  handleTap(idx)
                }}
                className={`relative grid cursor-pointer grid-cols-[minmax(95px,36%)_1fr] items-center gap-2 rounded-lg px-1.5 py-1.5 transition-colors duration-150 ${
                  isActive ? 'bg-green-50' : 'hover:bg-green-50/60'
                }`}
              >
                <span
                  title={d.label}
                  className={`line-clamp-2 text-right text-[11px] leading-tight sm:text-xs ${
                    isActive ? 'font-bold text-green-900' : 'font-medium text-slate-600'
                  }`}
                >
                  {d.label}
                </span>

                <div className="relative flex items-center gap-2">
                  <div className="relative h-6 flex-1 overflow-hidden rounded-md bg-slate-100/80">
                    <div
                      className="bar-grow-x flex h-full overflow-hidden rounded-md"
                      style={{
                        width: `${Math.min(100, laikW + perluW)}%`,
                        animationDelay: `${Math.min(idx * 35, 320)}ms`,
                      }}
                    >
                      {d.laik > 0 && (
                        <div
                          className="h-full bg-gradient-to-r from-green-700 to-green-600"
                          style={{ width: `${total > 0 ? (d.laik / total) * 100 : 0}%` }}
                        />
                      )}
                      {d.perlu > 0 && (
                        <div
                          className="h-full bg-gradient-to-r from-red-600 to-red-500"
                          style={{ width: `${total > 0 ? (d.perlu / total) * 100 : 0}%` }}
                        />
                      )}
                    </div>
                  </div>
                  <span className="w-6 shrink-0 text-right text-xs font-bold tabular-nums text-slate-800">
                    {total}
                  </span>
                </div>
              </div>
            )
          })}

          {/* X Axis Ticks */}
          <div className="grid grid-cols-[minmax(95px,36%)_1fr] gap-2 px-1.5 pt-1">
            <span />
            <div className="flex justify-between pr-8 text-[10px] font-medium tabular-nums text-slate-400">
              {ticks.map((t, i) => (
                <span key={`${t}-${i}`}>{t}</span>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Floating Tooltip Mengikuti Kursor (Desktop / Tablet, tetap di dalam kartu) */}
      {activeItem && tooltipPos && (
        <FloatingTooltip
          pos={tooltipPos}
          contentKey={`${activeItem.key || activeItem.label}-${activeItem.laik}-${activeItem.perlu}`}
          fallbackWidth={224}
          fallbackHeight={132}
          className="w-56 p-3"
        >
          <p className="text-[10px] font-bold uppercase tracking-wider text-green-700">
            {tooltipTitle}
          </p>
          <p className="mt-0.5 text-xs font-bold text-slate-900">{activeItem.label}</p>
          <div className="mt-1.5 space-y-1 text-xs tabular-nums">
            <div className="flex justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-slate-600">
                <span className="h-2 w-2 rounded-full bg-green-700" />
                Laik
              </span>
              <span className="font-bold text-slate-900">{activeItem.laik}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-slate-600">
                <span className="h-2 w-2 rounded-full bg-red-600" />
                Perlu Perbaikan
              </span>
              <span className="font-bold text-slate-900">{activeItem.perlu}</span>
            </div>
            <div className="flex justify-between gap-2 border-t border-slate-100 pt-1">
              <span className="font-medium text-slate-600">Total</span>
              <span className="font-bold text-green-800">
                {activeItem.laik + activeItem.perlu} inspeksi
              </span>
            </div>
          </div>
        </FloatingTooltip>
      )}

      {data.length > 8 && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation()
            setShowAll((prev) => !prev)
          }}
          className="mt-3 self-center rounded-lg border border-green-200 bg-green-50/70 px-3 py-1.5 text-xs font-semibold text-green-800 transition hover:bg-green-100"
        >
          {showAll
            ? collapseLabel
            : expandLabel
              ? expandLabel(data.length)
              : `Tampilkan Semua (${data.length})`}
        </button>
      )}
    </div>
  )
}