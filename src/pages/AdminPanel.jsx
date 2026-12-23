import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { QRCodeSVG } from 'qrcode.react'
import { Plus, QrCode, Trash2, Download, Printer } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { KATEGORI_LABEL } from '../lib/helpers'

export default function AdminPanel() {
  const [assets, setAssets] = useState([])
  const [qrAsset, setQrAsset] = useState(null)
  const [msg, setMsg] = useState('')
  const [form, setForm] = useState({
    kode_alat: '',
    kategori: 'apar',
    nama_alat: '',
    lokasi: '',
    spesifikasi: '',
    tgl_kedaluwarsa: '',
  })

  async function loadAssets() {
    const { data } = await supabase
      .from('assets')
      .select('*')
      .order('created_at', { ascending: false })
    setAssets(data || [])
  }

  useEffect(() => {
    loadAssets()
  }, [])

  async function handleTambah(e) {
    e.preventDefault()
    setMsg('')
    const payload = {
      ...form,
      kode_alat: form.kode_alat.trim().toUpperCase(),
      spesifikasi: form.spesifikasi.trim() || null,
      tgl_kedaluwarsa: form.tgl_kedaluwarsa || null,
    }
    const { error } = await supabase.from('assets').insert([payload])
    if (error) {
      setMsg(`Gagal menambah alat: ${error.message}`)
      return
    }
    setForm({ kode_alat: '', kategori: 'apar', nama_alat: '', lokasi: '', spesifikasi: '', tgl_kedaluwarsa: '' })
    setMsg('Alat berhasil ditambahkan.')
    loadAssets()
  }

  async function handleHapus(asset) {
    if (!window.confirm(`Hapus alat ${asset.kode_alat} beserta riwayat inspeksinya?`)) return
    await supabase.from('assets').delete().eq('id', asset.id)
    if (qrAsset?.id === asset.id) setQrAsset(null)
    loadAssets()
  }

  function unduhSvg(kodeAlat) {
    const svgEl = document.getElementById('qr-print-svg')
    if (!svgEl) return
    const serialized = new XMLSerializer().serializeToString(svgEl)
    const blob = new Blob([serialized], { type: 'image/svg+xml;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `QR-${kodeAlat}.svg`
    a.click()
    URL.revokeObjectURL(url)
  }

  async function eksporCsv() {
    const { data } = await supabase
      .from('inspections')
      .select('tanggal_inspeksi, inspector_name, status_hasil, catatan, assets(kode_alat, kategori, nama_alat, lokasi)')
      .order('tanggal_inspeksi', { ascending: false })

    const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`
    const header = ['Tanggal', 'Kode Alat', 'Kategori', 'Nama Alat', 'Lokasi', 'Inspektor', 'Status', 'Catatan']
    const rows = (data || []).map((r) =>
      [
        new Date(r.tanggal_inspeksi).toLocaleDateString('id-ID'),
        r.assets?.kode_alat,
        KATEGORI_LABEL[r.assets?.kategori] || r.assets?.kategori,
        r.assets?.nama_alat,
        r.assets?.lokasi,
        r.inspector_name,
        r.status_hasil,
        r.catatan,
      ]
        .map(esc)
        .join(',')
    )

    const blob = new Blob([[header.join(','), ...rows].join('\n')], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `laporan-inspeksi-k3-${new Date().toISOString().slice(0, 10)}.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  return (
    <main className="mx-auto max-w-5xl space-y-6 px-4 py-8">
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <h1 className="text-2xl font-bold text-slate-900">Panel Admin</h1>
        <button
          onClick={eksporCsv}
          className="inline-flex items-center gap-2 rounded-lg bg-slate-800 px-4 py-2 text-sm font-medium text-white hover:bg-slate-900"
        >
          <Download className="h-4 w-4" /> Ekspor CSV Riwayat
        </button>
      </div>

      {/* Form Tambah Alat */}
      <form
        onSubmit={handleTambah}
        className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:grid-cols-3 print:hidden"
      >
        <input
          required
          placeholder="Kode Alat (mis. APAR-001)"
          value={form.kode_alat}
          onChange={(e) => setForm({ ...form, kode_alat: e.target.value })}
          className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
        />
        <select
          value={form.kategori}
          onChange={(e) => setForm({ ...form, kategori: e.target.value })}
          className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
        >
          <option value="apar">APAR</option>
          <option value="hydrant">Hydrant</option>
          <option value="p3k">Kotak P3K</option>
        </select>
        <input
          required
          placeholder="Nama Alat (mis. APAR CO2 5kg)"
          value={form.nama_alat}
          onChange={(e) => setForm({ ...form, nama_alat: e.target.value })}
          className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
        />
        <input
          required
          placeholder="Lokasi penempatan"
          value={form.lokasi}
          onChange={(e) => setForm({ ...form, lokasi: e.target.value })}
          className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
        />
        <input
          placeholder="Spesifikasi (opsional)"
          value={form.spesifikasi}
          onChange={(e) => setForm({ ...form, spesifikasi: e.target.value })}
          className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
        />
        <input
          type="date"
          title="Tanggal kedaluwarsa (opsional)"
          value={form.tgl_kedaluwarsa}
          onChange={(e) => setForm({ ...form, tgl_kedaluwarsa: e.target.value })}
          className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
        />
        <div className="flex items-center justify-between gap-3 sm:col-span-3">
          <span className="text-sm text-emerald-700">{msg}</span>
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700"
          >
            <Plus className="h-4 w-4" /> Tambah Alat
          </button>
        </div>
      </form>

      {/* Kartu Cetak QR Code */}
      {qrAsset && (
        <section className="mx-auto max-w-sm rounded-2xl border border-slate-300 bg-white p-6 text-center shadow-sm">
          <p className="text-xs font-semibold uppercase text-emerald-700">
            {KATEGORI_LABEL[qrAsset.kategori]}
          </p>
          <h2 className="text-lg font-bold text-slate-900">{qrAsset.kode_alat}</h2>
          <p className="mb-4 text-xs text-slate-500">{qrAsset.lokasi}</p>
          <div className="inline-block rounded-xl border border-slate-200 bg-white p-2">
            <QRCodeSVG
              id="qr-print-svg"
              value={`${window.location.origin}/alat/${qrAsset.kode_alat}`}
              size={220}
              level="M"
              marginSize={4}
            />
          </div>
          <p className="mt-2 break-all text-[11px] text-slate-500">
            {`${window.location.origin}/alat/${qrAsset.kode_alat}`}
          </p>
          <div className="mt-4 flex justify-center gap-2 print:hidden">
            <button
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
            >
              <Printer className="h-4 w-4" /> Cetak
            </button>
            <button
              onClick={() => unduhSvg(qrAsset.kode_alat)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <Download className="h-4 w-4" /> Unduh SVG
            </button>
            <button
              onClick={() => setQrAsset(null)}
              className="rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-500 hover:bg-slate-50"
            >
              Tutup
            </button>
          </div>
        </section>
      )}

      {/* Tabel Master Alat */}
      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm print:hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Kode</th>
                <th className="px-4 py-3">Kategori</th>
                <th className="px-4 py-3">Nama Alat</th>
                <th className="px-4 py-3">Lokasi</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {assets.map((a) => (
                <tr key={a.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3 font-semibold">
                    <Link to={`/alat/${a.kode_alat}`} className="text-emerald-700 hover:underline">
                      {a.kode_alat}
                    </Link>
                  </td>
                  <td className="px-4 py-3">{KATEGORI_LABEL[a.kategori]}</td>
                  <td className="px-4 py-3">{a.nama_alat}</td>
                  <td className="px-4 py-3">{a.lokasi}</td>
                  <td className="px-4 py-3">{a.status}</td>
                  <td className="px-4 py-3 text-right whitespace-nowrap">
                    <button
                      onClick={() => setQrAsset(a)}
                      className="mr-2 inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-2.5 py-1.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-100"
                    >
                      <QrCode className="h-3.5 w-3.5" /> QR
                    </button>
                    <button
                      onClick={() => handleHapus(a)}
                      className="inline-flex items-center rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </main>
  )
}