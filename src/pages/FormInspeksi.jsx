import { useState, useRef } from 'react'
import { Link } from 'react-router-dom'
import { Scanner } from '@yudiel/react-qr-scanner'
import imageCompression from 'browser-image-compression'
import {
  Flame,
  Droplets,
  HeartPulse,
  ArrowLeft,
  Camera,
  CheckCircle2,
  AlertTriangle,
} from 'lucide-react'
import { supabase } from '../lib/supabase'
import { extractKodeAlat, KATEGORI_LABEL, DEFAULT_ASPEK } from '../lib/helpers'

const KATEGORI_OPTIONS = [
  { id: 'apar', title: 'APAR', desc: 'Alat Pemadam Api Ringan', icon: Flame, color: 'text-red-600 bg-red-50' },
  { id: 'hydrant', title: 'Hydrant', desc: 'Box & Jaringan Hydrant', icon: Droplets, color: 'text-blue-600 bg-blue-50' },
  { id: 'p3k', title: 'Kotak P3K', desc: 'Pertolongan Pertama', icon: HeartPulse, color: 'text-emerald-600 bg-emerald-50' },
]

export default function FormInspeksi({ session }) {
  const [step, setStep] = useState('pilih') // 'pilih' | 'scan' | 'form' | 'sukses'
  const [kategori, setKategori] = useState('')
  const [manualKode, setManualKode] = useState('')
  const [asset, setAsset] = useState(null)
  const [errorMsg, setErrorMsg] = useState('')
  const [busy, setBusy] = useState(false)
  const scanLock = useRef(false)

  // State form inspeksi
  const [inspectorName, setInspectorName] = useState('')
  const [hasilCek, setHasilCek] = useState({})
  const [catatan, setCatatan] = useState('')
  const [fotoFile, setFotoFile] = useState(null)
  const [lastKode, setLastKode] = useState('')

  function pilihKategori(kat) {
    setKategori(kat)
    setErrorMsg('')
    setManualKode('')
    scanLock.current = false
    setStep('scan')
  }

  async function cariAlat(rawValue) {
    if (scanLock.current) return
    const kode = extractKodeAlat(rawValue)
    if (!kode) return

    scanLock.current = true
    setBusy(true)
    setErrorMsg('')

    const { data, error } = await supabase
      .from('assets')
      .select('*')
      .eq('kode_alat', kode)
      .maybeSingle()

    setBusy(false)

    if (error) {
      setErrorMsg(`Gagal mengambil data: ${error.message}`)
      scanLock.current = false
      return
    }
    if (!data) {
      setErrorMsg(`Kode alat "${kode}" tidak ditemukan di database.`)
      scanLock.current = false
      return
    }
    if (data.kategori !== kategori) {
      setErrorMsg(
        `QR ini milik ${KATEGORI_LABEL[data.kategori] || data.kategori} (${data.kode_alat}), bukan ${KATEGORI_LABEL[kategori]}.`
      )
      scanLock.current = false
      return
    }

    const awalCek = {}
    ;(DEFAULT_ASPEK[data.kategori] || []).forEach((label) => {
      awalCek[label] = 'OK'
    })

    setAsset(data)
    setHasilCek(awalCek)
    setInspectorName('')
    setCatatan('')
    setFotoFile(null)
    setStep('form')
  }

  async function handleSubmit(e) {
    e.preventDefault()
    if (!asset || !inspectorName.trim()) return

    setBusy(true)
    setErrorMsg('')

    try {
      let fotoUrl = null
      if (fotoFile) {
        const compressed = await imageCompression(fotoFile, {
          maxSizeMB: 0.2,
          maxWidthOrHeight: 1280,
          useWebWorker: true,
        })
        const ext = compressed.type === 'image/png' ? 'png' : 'jpg'
        const filePath = `${asset.kode_alat}/${Date.now()}.${ext}`

        const { error: uploadError } = await supabase.storage
          .from('foto-inspeksi')
          .upload(filePath, compressed, { contentType: compressed.type || 'image/jpeg' })

        if (uploadError) throw new Error(`Gagal unggah foto: ${uploadError.message}`)

        const { data: pubData } = supabase.storage.from('foto-inspeksi').getPublicUrl(filePath)
        fotoUrl = pubData.publicUrl
      }

      const adaTemuan = Object.values(hasilCek).includes('Tidak OK')
      const statusHasil = adaTemuan ? 'Perlu Perbaikan' : 'Laik'

      const { error: insertError } = await supabase.from('inspections').insert([
        {
          asset_id: asset.id,
          inspector_name: inspectorName.trim(),
          status_hasil: statusHasil,
          hasil_cek: hasilCek,
          catatan: catatan.trim() || null,
          foto_url: fotoUrl,
        },
      ])
      if (insertError) throw new Error(`Gagal simpan inspeksi: ${insertError.message}`)

      // Sinkronkan status master alat hanya jika sedang login (karena RLS membatasi UPDATE untuk publik)
      if (session) {
        await supabase.from('assets').update({ status: statusHasil }).eq('id', asset.id)
      }

      setLastKode(asset.kode_alat)
      setStep('sukses')
    } catch (err) {
      setErrorMsg(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="mx-auto max-w-2xl px-4 py-8">
      {step === 'pilih' && (
        <section>
          <h1 className="text-2xl font-bold text-slate-900">Form Inspeksi Alat K3</h1>
          <p className="mt-1 text-sm text-slate-600">
            Pilih jenis alat terlebih dahulu untuk membuka kamera pemindai QR Code.
          </p>

          <div className="mt-6 grid gap-4 sm:grid-cols-3">
            {KATEGORI_OPTIONS.map((item) => {
              const Icon = item.icon
              return (
                <button
                  key={item.id}
                  onClick={() => pilihKategori(item.id)}
                  className="flex flex-col items-start rounded-2xl border border-slate-200 bg-white p-5 text-left shadow-sm transition hover:border-emerald-500 hover:shadow-md"
                >
                  <span className={`rounded-xl p-3 ${item.color}`}>
                    <Icon className="h-6 w-6" />
                  </span>
                  <h2 className="mt-4 text-lg font-semibold text-slate-900">{item.title}</h2>
                  <p className="mt-1 text-xs text-slate-500">{item.desc}</p>
                </button>
              )
            })}
          </div>
        </section>
      )}

      {step === 'scan' && (
        <section className="space-y-4">
          <button
            onClick={() => {
              scanLock.current = false
              setStep('pilih')
            }}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900"
          >
            <ArrowLeft className="h-4 w-4" /> Ganti Kategori
          </button>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="mb-3 flex items-center gap-2">
              <Camera className="h-5 w-5 text-emerald-600" />
              <h1 className="text-lg font-bold text-slate-900">
                Scan QR {KATEGORI_LABEL[kategori]}
              </h1>
            </div>

            {errorMsg && (
              <div className="mb-3 flex items-start gap-2 rounded-xl bg-red-50 p-3 text-sm text-red-700">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}

            <div className="overflow-hidden rounded-xl border border-slate-200 bg-black">
              <Scanner
                onScan={(detectedCodes) => {
                  if (detectedCodes && detectedCodes.length > 0) {
                    cariAlat(detectedCodes[0].rawValue)
                  }
                }}
                onError={(err) => setErrorMsg(`Kamera bermasalah: ${err?.message || err}`)}
                constraints={{ facingMode: 'environment' }}
                components={{ torch: true, zoom: true, finder: true }}
              />
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault()
                cariAlat(manualKode)
              }}
              className="mt-4 flex gap-2"
            >
              <input
                type="text"
                value={manualKode}
                onChange={(e) => setManualKode(e.target.value)}
                placeholder="Atau ketik kode alat (mis. APAR-001)"
                className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none"
              />
              <button
                type="submit"
                disabled={busy}
                className="rounded-lg bg-slate-800 px-4 py-2 text-sm font-medium text-white hover:bg-slate-900 disabled:opacity-50"
              >
                {busy ? 'Mencari...' : 'Cari'}
              </button>
            </form>
          </div>
        </section>
      )}

      {step === 'form' && asset && (
        <section className="space-y-4">
          <button
            onClick={() => {
              scanLock.current = false
              setStep('scan')
            }}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900"
          >
            <ArrowLeft className="h-4 w-4" /> Scan Ulang
          </button>

          <form
            onSubmit={handleSubmit}
            className="space-y-5 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
          >
            <div className="rounded-xl bg-emerald-50 p-4">
              <p className="text-xs font-semibold uppercase text-emerald-700">
                {KATEGORI_LABEL[asset.kategori]} • {asset.kode_alat}
              </p>
              <h2 className="text-lg font-bold text-slate-900">{asset.nama_alat}</h2>
              <p className="text-sm text-slate-600">{asset.lokasi}</p>
            </div>

            {errorMsg && (
              <div className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{errorMsg}</div>
            )}

            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">
                Nama Inspektor *
              </label>
              <input
                type="text"
                required
                value={inspectorName}
                onChange={(e) => setInspectorName(e.target.value)}
                placeholder="Masukkan nama lengkap petugas"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none"
              />
            </div>

            <div className="space-y-3">
              <p className="text-sm font-medium text-slate-700">
                Aspek Pemeriksaan (Sementara)
              </p>
              {Object.keys(hasilCek).map((label) => (
                <div
                  key={label}
                  className="flex flex-col justify-between gap-2 rounded-xl border border-slate-200 p-3 sm:flex-row sm:items-center"
                >
                  <span className="text-sm text-slate-800">{label}</span>
                  <div className="flex gap-1.5">
                    {['OK', 'Tidak OK', 'N/A'].map((opsi) => (
                      <button
                        type="button"
                        key={opsi}
                        onClick={() => setHasilCek((prev) => ({ ...prev, [label]: opsi }))}
                        className={`rounded-lg px-3 py-1 text-xs font-semibold transition ${
                          hasilCek[label] === opsi
                            ? opsi === 'OK'
                              ? 'bg-emerald-600 text-white'
                              : opsi === 'Tidak OK'
                                ? 'bg-red-600 text-white'
                                : 'bg-slate-600 text-white'
                            : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                        }`}
                      >
                        {opsi}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>

            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">
                Catatan / Temuan (Opsional)
              </label>
              <textarea
                rows={3}
                value={catatan}
                onChange={(e) => setCatatan(e.target.value)}
                placeholder="Tulis detail temuan jika ada..."
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">
                Foto Bukti (Opsional, otomatis dikompresi)
              </label>
              <input
                type="file"
                accept="image/*"
                capture="environment"
                onChange={(e) => setFotoFile(e.target.files?.[0] || null)}
                className="w-full text-sm text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-emerald-50 file:px-3 file:py-2 file:text-sm file:font-medium file:text-emerald-700 hover:file:bg-emerald-100"
              />
            </div>

            <button
              type="submit"
              disabled={busy}
              className="w-full rounded-xl bg-emerald-600 py-3 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
            >
              {busy ? 'Menyimpan...' : 'Simpan Hasil Inspeksi'}
            </button>
          </form>
        </section>
      )}

      {step === 'sukses' && (
        <section className="rounded-2xl border border-emerald-200 bg-white p-8 text-center shadow-sm">
          <CheckCircle2 className="mx-auto h-12 w-12 text-emerald-600" />
          <h2 className="mt-3 text-xl font-bold text-slate-900">Inspeksi Tersimpan!</h2>
          <p className="mt-1 text-sm text-slate-600">
            Data pemeriksaan untuk <strong>{lastKode}</strong> sudah masuk ke database.
          </p>
          <div className="mt-6 flex flex-col justify-center gap-3 sm:flex-row">
            <Link
              to={`/alat/${lastKode}`}
              className="rounded-lg bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700"
            >
              Lihat Riwayat Alat
            </Link>
            <button
              onClick={() => {
                scanLock.current = false
                setStep('pilih')
              }}
              className="rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              Inspeksi Alat Lain
            </button>
          </div>
        </section>
      )}
    </main>
  )
}