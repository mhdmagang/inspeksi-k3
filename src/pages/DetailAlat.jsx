import { useEffect, useState } from 'react'
import { useParams, Link } from 'react-router-dom'
import { ChevronDown, ChevronUp, ClipboardList } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { KATEGORI_LABEL } from '../lib/helpers'

export default function DetailAlat() {
  const { kode } = useParams()
  const [asset, setAsset] = useState(null)
  const [inspections, setInspections] = useState([])
  const [loading, setLoading] = useState(true)
  const [openId, setOpenId] = useState(null)

  useEffect(() => {
    async function load() {
      setLoading(true)
      const { data: assetData } = await supabase
        .from('assets')
        .select('*')
        .eq('kode_alat', (kode || '').toUpperCase())
        .maybeSingle()

      setAsset(assetData)

      if (assetData) {
        const { data: insData } = await supabase
          .from('inspections')
          .select('*')
          .eq('asset_id', assetData.id)
          .order('tanggal_inspeksi', { ascending: false })

        setInspections(insData || [])
        if (insData && insData.length > 0) setOpenId(insData[0].id)
      }
      setLoading(false)
    }
    load()
  }, [kode])

  if (loading) {
    return <p className="p-8 text-center text-sm text-slate-500">Memuat riwayat alat...</p>
  }

  if (!asset) {
    return (
      <main className="mx-auto max-w-xl px-4 py-12 text-center">
        <h1 className="text-xl font-bold text-slate-900">Alat tidak ditemukan</h1>
        <p className="mt-2 text-sm text-slate-600">Kode "{kode}" belum terdaftar di sistem.</p>
        <Link to="/form" className="mt-4 inline-block rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white">
          Kembali ke Form
        </Link>
      </main>
    )
  }

  const badgeStatus = (s) =>
    s === 'Laik'
      ? 'bg-emerald-100 text-emerald-800'
      : 'bg-amber-100 text-amber-800'

  return (
    <main className="mx-auto max-w-3xl space-y-6 px-4 py-8">
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-emerald-700">
              {KATEGORI_LABEL[asset.kategori]} • {asset.kode_alat}
            </p>
            <h1 className="mt-1 text-2xl font-bold text-slate-900">{asset.nama_alat}</h1>
            <p className="mt-1 text-sm text-slate-600">Lokasi: {asset.lokasi}</p>
            {asset.spesifikasi && (
              <p className="text-sm text-slate-500">Spesifikasi: {asset.spesifikasi}</p>
            )}
            {asset.tgl_kedaluwarsa && (
              <p className="text-sm text-slate-500">
                Kedaluwarsa: {new Date(asset.tgl_kedaluwarsa).toLocaleDateString('id-ID')}
              </p>
            )}
          </div>
          <span className={`rounded-full px-3 py-1 text-xs font-semibold ${badgeStatus(asset.status)}`}>
            {asset.status}
          </span>
        </div>

        <Link
          to="/form"
          className="mt-5 inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700"
        >
          <ClipboardList className="h-4 w-4" /> Isi Inspeksi Baru
        </Link>
      </div>

      <section className="space-y-3">
        <h2 className="text-lg font-bold text-slate-900">
          Riwayat Inspeksi ({inspections.length})
        </h2>

        {inspections.length === 0 ? (
          <p className="rounded-xl border border-dashed border-slate-300 bg-white p-6 text-center text-sm text-slate-500">
            Belum ada riwayat inspeksi untuk alat ini.
          </p>
        ) : (
          inspections.map((item) => {
            const isOpen = openId === item.id
            const aspekEntries = Object.entries(item.hasil_cek || {})
            return (
              <div key={item.id} className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
                <button
                  onClick={() => setOpenId(isOpen ? null : item.id)}
                  className="flex w-full items-center justify-between px-4 py-3.5 text-left hover:bg-slate-50"
                >
                  <div>
                    <p className="text-sm font-semibold text-slate-900">
                      {new Date(item.tanggal_inspeksi).toLocaleDateString('id-ID', {
                        day: 'numeric',
                        month: 'long',
                        year: 'numeric',
                      })}
                      <span className={`ml-2 rounded-full px-2 py-0.5 text-xs ${badgeStatus(item.status_hasil)}`}>
                        {item.status_hasil}
                      </span>
                    </p>
                    <p className="mt-0.5 text-xs text-slate-500">
                      Inspektor: {item.inspector_name}
                    </p>
                  </div>
                  {isOpen ? (
                    <ChevronUp className="h-5 w-5 text-slate-400" />
                  ) : (
                    <ChevronDown className="h-5 w-5 text-slate-400" />
                  )}
                </button>

                {isOpen && (
                  <div className="space-y-3 border-t border-slate-100 bg-slate-50/60 px-4 py-4">
                    {aspekEntries.length > 0 && (
                      <div className="space-y-1.5">
                        {aspekEntries.map(([label, nilai]) => (
                          <div key={label} className="flex items-center justify-between rounded-lg bg-white px-3 py-2 text-sm">
                            <span className="text-slate-700">{label}</span>
                            <span
                              className={`rounded px-2 py-0.5 text-xs font-semibold ${
                                nilai === 'OK'
                                  ? 'bg-emerald-100 text-emerald-700'
                                  : nilai === 'Tidak OK'
                                    ? 'bg-red-100 text-red-700'
                                    : 'bg-slate-200 text-slate-700'
                              }`}
                            >
                              {nilai}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}

                    {item.catatan && (
                      <p className="text-sm text-slate-700">
                        <span className="font-semibold">Catatan:</span> {item.catatan}
                      </p>
                    )}

                    {item.foto_url && (
                      <img
                        src={item.foto_url}
                        alt="Bukti inspeksi"
                        className="max-h-72 rounded-xl border border-slate-200 object-cover"
                      />
                    )}
                  </div>
                )}
              </div>
            )
          })
        )}
      </section>
    </main>
  )
}