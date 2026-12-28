import { useState } from 'react'
import { History, QrCode, ScanLine } from 'lucide-react'
import QrScannerModal from './QrScannerModal'
import QrHistoryModal from './QrHistoryModal'

export default function FormQrBar({
  assets = [],
  currentAsset = null,
  onSelectAsset,
}) {
  const [scannerOpen, setScannerOpen] = useState(false)
  const [scannerTab, setScannerTab] = useState('camera')
  const [historyAsset, setHistoryAsset] = useState(null)

  function handleOpenScanner() {
    setScannerTab('camera')
    setScannerOpen(true)
  }

  function handleOpenHistory() {
    if (currentAsset?.id) {
      setHistoryAsset(currentAsset)
    } else {
      setScannerTab('manual')
      setScannerOpen(true)
    }
  }

  return (
    <>
      <section className="rounded-2xl border border-emerald-200/80 bg-gradient-to-r from-emerald-50/90 via-white to-green-50/70 p-3.5 shadow-sm sm:p-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-2.5">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-700 text-white shadow-sm">
              <QrCode className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <h2 className="text-sm font-bold text-slate-900">
                Akses Cepat Inspektor
              </h2>
              <p className="text-[11px] text-slate-600 sm:text-xs">
                {currentAsset?.kode_alat
                  ? `Alat aktif: ${currentAsset.kode_alat} (${currentAsset.lokasi || '-'})`
                  : 'Scan stiker QR alat langsung dari aplikasi atau cek riwayat inspeksinya'}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2 sm:flex sm:shrink-0">
            <button
              type="button"
              onClick={handleOpenScanner}
              className="inline-flex min-h-10 items-center justify-center gap-1.5 rounded-xl bg-emerald-700 px-3.5 py-2 text-xs font-semibold text-white shadow-sm shadow-emerald-900/15 transition hover:bg-emerald-800 active:scale-95 sm:text-sm"
            >
              <ScanLine className="h-4 w-4 shrink-0" />
              <span>Scan QR</span>
            </button>

            <button
              type="button"
              onClick={handleOpenHistory}
              className="inline-flex min-h-10 items-center justify-center gap-1.5 rounded-xl border border-emerald-300 bg-white px-3.5 py-2 text-xs font-semibold text-emerald-800 transition hover:bg-emerald-50 active:scale-95 sm:text-sm"
            >
              <History className="h-4 w-4 shrink-0" />
              <span className="whitespace-nowrap">
                {currentAsset?.kode_alat ? 'Riwayat Alat' : 'Lihat Riwayat'}
              </span>
            </button>
          </div>
        </div>
      </section>

      <QrScannerModal
        isOpen={scannerOpen}
        initialTab={scannerTab}
        assets={assets}
        onClose={() => setScannerOpen(false)}
        onInspectAsset={onSelectAsset}
        onViewHistory={(asset) => setHistoryAsset(asset)}
      />

      <QrHistoryModal
        isOpen={Boolean(historyAsset)}
        asset={historyAsset}
        onClose={() => setHistoryAsset(null)}
        onInspectAsset={onSelectAsset}
      />
    </>
  )
}