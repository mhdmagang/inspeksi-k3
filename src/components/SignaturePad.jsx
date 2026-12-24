import { useEffect, useRef } from 'react'
import { Eraser } from 'lucide-react'

// Ukuran logis kanvas (skala CSS akan mengikuti lebar container)
const LOGICAL_WIDTH = 900
const LOGICAL_HEIGHT = 300

export default function SignaturePad({ onChange, error }) {
  const canvasRef = useRef(null)
  const isDrawingRef = useRef(false)
  const hasDrawnRef = useRef(false)
  const lastPointRef = useRef(null)

  // Inisialisasi kanvas: skala mengikuti devicePixelRatio agar garis tajam
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const dpr = window.devicePixelRatio || 1
    canvas.width = LOGICAL_WIDTH * dpr
    canvas.height = LOGICAL_HEIGHT * dpr
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)

    // Background putih agar hasil ekspor tidak transparan
    ctx.fillStyle = '#FFFFFF'
    ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT)
  }, [])

  function getPoint(event) {
    const canvas = canvasRef.current
    const rect = canvas.getBoundingClientRect()
    return {
      x: ((event.clientX - rect.left) / rect.width) * LOGICAL_WIDTH,
      y: ((event.clientY - rect.top) / rect.height) * LOGICAL_HEIGHT,
    }
  }

  function startStroke(event) {
    if (event.pointerType === 'mouse' && event.button !== 0) return
    const canvas = canvasRef.current
    const ctx = canvas?.getContext('2d')
    if (!ctx) return
    event.preventDefault()

    const point = getPoint(event)
    isDrawingRef.current = true
    lastPointRef.current = point

    ctx.strokeStyle = '#0F172A'
    ctx.fillStyle = '#0F172A'
    ctx.lineWidth = 2.5
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    ctx.beginPath()
    ctx.arc(point.x, point.y, 1.25, 0, Math.PI * 2)
    ctx.fill()
    hasDrawnRef.current = true
  }

  function moveStroke(event) {
    if (!isDrawingRef.current) return
    const canvas = canvasRef.current
    const ctx = canvas?.getContext('2d')
    if (!ctx) return
    event.preventDefault()

    const point = getPoint(event)
    const last = lastPointRef.current || point
    ctx.beginPath()
    ctx.moveTo(last.x, last.y)
    ctx.lineTo(point.x, point.y)
    ctx.stroke()
    lastPointRef.current = point
    hasDrawnRef.current = true
  }

  function endStroke(event) {
    if (!isDrawingRef.current) return
    isDrawingRef.current = false
    lastPointRef.current = null

    if (event) event.preventDefault()
    if (!hasDrawnRef.current) return

    const canvas = canvasRef.current
    if (!canvas) return

    canvas.toBlob((blob) => {
      if (blob && onChange) onChange(blob)
    }, 'image/png')
  }

  function clearPad() {
    const canvas = canvasRef.current
    const ctx = canvas?.getContext('2d')
    if (ctx) {
      ctx.fillStyle = '#FFFFFF'
      ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT)
    }
    isDrawingRef.current = false
    hasDrawnRef.current = false
    lastPointRef.current = null
    if (onChange) onChange(null)
  }

  return (
    <div className="space-y-2">
      <canvas
        ref={canvasRef}
        className="touch-none h-40 w-full cursor-crosshair rounded-lg border border-slate-300 bg-white"
        onPointerDown={startStroke}
        onPointerMove={moveStroke}
        onPointerUp={endStroke}
        onPointerLeave={endStroke}
      />

      <div className="flex items-center justify-between gap-2">
        <p className="text-xs text-slate-500">
          Tanda tangan di area putih menggunakan jari atau mouse.
        </p>
        <button
          type="button"
          onClick={clearPad}
          className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
        >
          <Eraser className="h-4 w-4" />
          Hapus Tanda Tangan
        </button>
      </div>

      {error && <p className="text-sm text-red-600">{error}</p>}
    </div>
  )
}