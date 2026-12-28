import { useState } from 'react'
import { History } from 'lucide-react'
import QrScannerModal from './QrScannerModal'
import QrHistoryModal from './QrHistoryModal'

export default function FormQrBar({ assets = [], labelMap, configMap }) {
  const [scannerOpen, setScannerOpen] = useState(false)
  const [historyAsset, setHistoryAsset] = useState(null)

  return (
    <>
      <button
        type="button"
        onClick={() => setScannerOpen(true)}
        className="group flex w-full items-center gap-3.5 rounded-2xl border border-emerald-200/90 bg-gradient-to-r from-emerald-50/90 via-white to-green-50/70 p-4 text-left shadow-sm transition hover:border-emerald-600 hover:shadow-md active:scale-[0.99]"
      >
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-700 text-white shadow-sm transition group-hover:bg-emerald-800">
          <History className="h-5 w-5" />
        </span>

        <div className="min-w-0">
          <h2 className="text-sm font-bold text-slate-900 sm:text-base">
            Riwayat Inspeksi Alat
          </h2>
          <p className="mt-0.5 text-xs leading-relaxed text-slate-600">
            Scan stiker QR alat mana saja (APAR, Hydrant, P3K, dll.) untuk langsung melihat riwayat inspeksinya.
          </p>
        </div>
      </button>

      <QrScannerModal
        isOpen={scannerOpen}
        assets={assets}
        labelMap={labelMap}
        onClose={() => setScannerOpen(false)}
        onViewHistory={(asset) => setHistoryAsset(asset)}
      />

      <QrHistoryModal
        isOpen={Boolean(historyAsset)}
        asset={historyAsset}
        labelMap={labelMap}
        configMap={configMap}
        onClose={() => setHistoryAsset(null)}
      />
    </>
  )
}