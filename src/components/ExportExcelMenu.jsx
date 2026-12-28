import { useEffect, useRef, useState } from 'react'
import { ChevronDown, ChevronUp, Download, FileSpreadsheet, Loader2 } from 'lucide-react'

export default function ExportExcelMenu({
  selectedCount = 0,
  filteredCount = 0,
  totalCount = 0,
  filterTag = 'ALL',
  loading = false,
  disabled = false,
  onDownloadSelected,
  onDownloadFiltered,
  onDownloadAll,
}) {
  const [open, setOpen] = useState(false)
  const containerRef = useRef(null)

  useEffect(() => {
    if (!open) return undefined

    function handleClickOutside(e) {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false)
      }
    }

    function handleEscape(e) {
      if (e.key === 'Escape') setOpen(false)
    }

    document.addEventListener('mousedown', handleClickOutside)
    document.addEventListener('keydown', handleEscape)
    return () => {
      document.removeEventListener('mousedown', handleClickOutside)
      document.removeEventListener('keydown', handleEscape)
    }
  }, [open])

  function runAction(fn) {
    setOpen(false)
    if (typeof fn === 'function') fn()
  }

  return (
    <div ref={containerRef} className="relative inline-block">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        disabled={disabled || loading}
        className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-gradient-to-r from-green-700 to-emerald-700 px-4 py-2 text-xs font-semibold text-white shadow-sm shadow-green-900/15 transition hover:from-green-800 hover:to-emerald-800 active:scale-95 disabled:cursor-not-allowed disabled:opacity-60 sm:text-sm"
      >
        {loading ? (
          <Loader2 className="h-4 w-4 animate-spin" />
        ) : (
          <FileSpreadsheet className="h-4 w-4" />
        )}
        <span>{loading ? 'Menyiapkan...' : 'Export Excel'}</span>
        {open ? (
          <ChevronUp className="h-4 w-4 opacity-90" />
        ) : (
          <ChevronDown className="h-4 w-4 opacity-90" />
        )}
      </button>

      {open && (
        <div
          role="menu"
          className="absolute right-0 z-50 mt-2 w-72 overflow-hidden rounded-2xl border border-green-100 bg-white p-1.5 shadow-xl shadow-slate-900/10"
        >
          <button
            type="button"
            role="menuitem"
            disabled={selectedCount === 0}
            onClick={() => runAction(onDownloadSelected)}
            className="flex w-full items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-left text-xs font-semibold text-slate-800 transition hover:bg-green-50 hover:text-green-900 disabled:cursor-not-allowed disabled:text-slate-400 disabled:hover:bg-transparent sm:text-sm"
          >
            <Download className="h-4 w-4 shrink-0 text-emerald-700 opacity-90" />
            <span className="truncate">Download Terpilih ({selectedCount})</span>
          </button>

          <button
            type="button"
            role="menuitem"
            disabled={filteredCount === 0}
            onClick={() => runAction(onDownloadFiltered)}
            className="flex w-full items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-left text-xs font-semibold text-slate-800 transition hover:bg-green-50 hover:text-green-900 disabled:cursor-not-allowed disabled:text-slate-400 disabled:hover:bg-transparent sm:text-sm"
          >
            <Download className="h-4 w-4 shrink-0 text-emerald-700 opacity-90" />
            <span className="truncate">
              Download Sesuai Filter ({filterTag} — {filteredCount})
            </span>
          </button>

          <button
            type="button"
            role="menuitem"
            disabled={totalCount === 0}
            onClick={() => runAction(onDownloadAll)}
            className="flex w-full items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-left text-xs font-semibold text-slate-800 transition hover:bg-green-50 hover:text-green-900 disabled:cursor-not-allowed disabled:text-slate-400 disabled:hover:bg-transparent sm:text-sm"
          >
            <Download className="h-4 w-4 shrink-0 text-emerald-700 opacity-90" />
            <span className="truncate">Download Semua Laporan ({totalCount})</span>
          </button>
        </div>
      )}
    </div>
  )
}