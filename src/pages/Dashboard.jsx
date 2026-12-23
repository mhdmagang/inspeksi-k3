import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { KATEGORI_LABEL } from '../lib/helpers'

export default function Dashboard() {
  const [assets, setAssets] = useState([])
  const [inspections, setInspections] = useState([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    async function load() {
      setLoading(true)
      const [assetRes, insRes] = await Promise.all([
        supabase.from('assets').select('*'),
        supabase
          .from('inspections')
          .select('id, inspector_name, tanggal_inspeksi, status_hasil, assets(kode_alat, kategori, lokasi)')
          .order('tanggal_inspeksi', { ascending: false })
          .limit(30),
      ])
      setAssets(assetRes.data || [])
      setInspections(insRes.data || [])
      setLoading(false)
    }
    load()
  }, [])

  if (loading) {
    return <p className="p-8 text-center text-sm text-slate-500">Memuat dashboard...</p>
  }

  const totalLaik = assets.filter((a) => a.status === 'Laik').length
  const perluTindakan = assets.filter((a) => a.status !== 'Laik').length

  return (
    <main className="mx-auto max-w-5xl space-y-6 px-4 py-8">
      <h1 className="text-2xl font-bold text-slate-900">Dashboard K3</h1>

      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-xs text-slate-500">Total Alat</p>
          <p className="mt-1 text-2xl font-bold text-slate-900">{assets.length}</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-xs text-slate-500">Status Laik</p>
          <p className="mt-1 text-2xl font-bold text-emerald-600">{totalLaik}</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-xs text-slate-500">Perlu Tindak Lanjut</p>
          <p className="mt-1 text-2xl font-bold text-amber-600">{perluTindakan}</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-xs text-slate-500">Inspeksi Terbaru</p>
          <p className="mt-1 text-2xl font-bold text-slate-900">{inspections.length}</p>
        </div>
      </div>

      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="border-b border-slate-200 px-5 py-3">
          <h2 className="font-semibold text-slate-900">Riwayat Inspeksi Terbaru</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Tanggal</th>
                <th className="px-4 py-3">Kode Alat</th>
                <th className="px-4 py-3">Kategori</th>
                <th className="px-4 py-3">Lokasi</th>
                <th className="px-4 py-3">Inspektor</th>
                <th className="px-4 py-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {inspections.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-6 text-center text-slate-500">
                    Belum ada data inspeksi.
                  </td>
                </tr>
              ) : (
                inspections.map((row) => (
                  <tr key={row.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 whitespace-nowrap">
                      {new Date(row.tanggal_inspeksi).toLocaleDateString('id-ID')}
                    </td>
                    <td className="px-4 py-3 font-medium">
                      <Link
                        to={`/alat/${row.assets?.kode_alat}`}
                        className="text-emerald-700 hover:underline"
                      >
                        {row.assets?.kode_alat}
                      </Link>
                    </td>
                    <td className="px-4 py-3">{KATEGORI_LABEL[row.assets?.kategori] || '-'}</td>
                    <td className="px-4 py-3">{row.assets?.lokasi || '-'}</td>
                    <td className="px-4 py-3">{row.inspector_name}</td>
                    <td className="px-4 py-3">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                          row.status_hasil === 'Laik'
                            ? 'bg-emerald-100 text-emerald-700'
                            : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {row.status_hasil}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </main>
  )
}