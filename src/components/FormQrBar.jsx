import { useState } from 'react'
import { History, ScanLine } from 'lucide-react'
import QrScannerModal from './QrScannerModal'
import QrHistoryModal from './QrHistoryModal'

export default function FormQrBar({ assets = [] }) {
  const [scannerOpen, setScannerOpen] = useState(false)
  const [historyAsset, setHistoryAsset] = useState(null)

  return (
    <>
      <button
        type="button"
        onClick={() => setScannerOpen(true)}
        className="group flex w-full flex-col gap-3 rounded-2xl border border-emerald-200/90 bg-gradient-to-r from-emerald-50/90 via-white to-green-50/70 p-4 text-left shadow-sm transition hover:border-emerald-600 hover:shadow-md active:scale-[0.99] sm:flex-row sm:items-center sm:justify-between"
      >
        <div className="flex items-start gap-3 sm:items-center">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-700 text-white shadow-sm transition group-hover:bg-emerald-800">
            <History className="h-5 w-5" />
          </span>
          <div className="min-w-0">
            <h2 className="text-sm font-bold text-slate-900 sm:text-base">
              Riwayat Inspeksi Alat
            </h2>
            <p className="mt-0.5 text-xs text-slate-600">
              Scan stiker QR alat mana saja (APAR, Hydrant, P3K, dll.) untuk langsung melihat riwayat inspeksinya.
            </p>
          </div>
        </div>

        <span className="inline-flex min-h-9 shrink-0 items-center justify-center gap-1.5 self-start rounded-xl bg-emerald-700 px-3.5 py-2 text-xs font-semibold text-white shadow-sm shadow-emerald-900/15 transition group-hover:bg-emerald-800 sm:self-center">
          <ScanLine className="h-4 w-4 shrink-0" />
          <span>Scan QR</span>
        </span>
      </button>

      <QrScannerModal
        isOpen={scannerOpen}
        assets={assets}
        onClose={() => setScannerOpen(false)}
        onViewHistory={(asset) => setHistoryAsset(asset)}
      />

      <QrHistoryModal
        isOpen={Boolean(historyAsset)}
        asset={historyAsset}
        onClose={() => setHistoryAsset(null)}
      />
    </>
  )
}