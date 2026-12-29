import { useState, useRef, useEffect, useCallback, useMemo } from 'react'
import { Link } from 'react-router-dom'
import { Scanner } from '@yudiel/react-qr-scanner'
import imageCompression from 'browser-image-compression'
import {
  ArrowLeft,
  Camera,
  CalendarDays,
  CheckCircle2,
  AlertTriangle,
  History,
} from 'lucide-react'
import { supabase } from '../lib/supabase'
import SignaturePad from '../components/SignaturePad'
import CameraPhotoInput from '../components/CameraPhotoInput'
import FormQrBar from '../components/FormQrBar'
import QrHistoryModal from '../components/QrHistoryModal'
import CategoryIcon from '../components/CategoryIcon'
import { extractAssetCodeFromQr, findAssetByCode } from '../lib/qrParse'
import { buildCategoryLookup, fetchEquipmentCategories } from '../lib/categoryStore'
import {
  P3K_STANDAR,
  deteksiTipeP3K,
  formatTanggalID,
  isNegativeAnswer,
} from '../lib/helpers'

const P3K_TIPE_OPTIONS = [
  { value: 'a', label: 'Tipe A' },
  { value: 'b', label: 'Tipe B' },
  { value: 'c', label: 'Tipe C' },
]

const EMPTY_ERRORS = {
  inspectorName: '',
  ttd: '',
  foto: '',
  textFields: {},
  p3kItems: {},
  p3kExpiry: {},
}

function getTodayLocal() {
  const now = new Date()
  const year = now.getFullYear()
  const month = String(now.getMonth() + 1).padStart(2, '0')
  const day = String(now.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

export default function FormInspeksi({ session }) {
  const [step, setStep] = useState('pilih') // 'pilih' | 'scan' | 'form' | 'sukses'
  const [formOrigin, setFormOrigin] = useState('scan') // 'pilih' | 'scan'
  const [kategori, setKategori] = useState('')
  const [manualKode, setManualKode] = useState('')
  const [assets, setAssets] = useState([])
  const [categories, setCategories] = useState([])
  const [asset, setAsset] = useState(null)
  const [historyAsset, setHistoryAsset] = useState(null)
  const [errorMsg, setErrorMsg] = useState('')
  const [busy, setBusy] = useState(false)
  const scanLock = useRef(false)

  // State umum form inspeksi
  const [tglCek, setTglCek] = useState(getTodayLocal)
  const [inspectorName, setInspectorName] = useState('')
  const [hasilCek, setHasilCek] = useState({})
  const [extraText, setExtraText] = useState({})
  const [catatan, setCatatan] = useState('')
  const [fotoFile, setFotoFile] = useState(null)
  const [ttdBlob, setTtdBlob] = useState(null)
  const [formResetKey, setFormResetKey] = useState(0)
  const [fieldErrors, setFieldErrors] = useState(EMPTY_ERRORS)
  const [lastKode, setLastKode] = useState('')

  // State khusus Kotak P3K
  const [tipeP3k, setTipeP3k] = useState('a')
  const [p3kJumlah, setP3kJumlah] = useState({})
  const [p3kExpiry, setP3kExpiry] = useState({})

  const categoryLookup = useMemo(() => buildCategoryLookup(categories), [categories])

  const loadAssets = useCallback(async () => {
    const [assetsRes, catRes] = await Promise.all([
      supabase.from('assets').select('*').order('kode_alat', { ascending: true }),
      fetchEquipmentCategories(),
    ])
    if (!assetsRes.error && Array.isArray(assetsRes.data)) {
      setAssets(assetsRes.data)
    }
    if (!catRes.error) {
      setCategories(catRes.rows || [])
    }
  }, [])

  useEffect(() => {
    let active = true
    async function init() {
      const [assetsRes, catRes] = await Promise.all([
        supabase.from('assets').select('*').order('kode_alat', { ascending: true }),
        fetchEquipmentCategories(),
      ])
      if (!active) return
      if (!assetsRes.error && Array.isArray(assetsRes.data)) {
        setAssets(assetsRes.data)
      }
      if (!catRes.error) {
        setCategories(catRes.rows || [])
      }
    }
    init()
    return () => {
      active = false
    }
  }, [])

  function resetFormState() {
    setInspectorName('')
    setHasilCek({})
    setExtraText({})
    setCatatan('')
    setFotoFile(null)
    setTtdBlob(null)
    setTipeP3k('a')
    setP3kJumlah({})
    setP3kExpiry({})
    setFieldErrors(EMPTY_ERRORS)
    setErrorMsg('')
    setFormResetKey((prev) => prev + 1)
  }

  function openFormForAsset(data, origin = 'scan') {
    resetFormState()
    setKategori(data.kategori)
    setTglCek(getTodayLocal())
    setAsset(data)
    setFormOrigin(origin)

    const eqConfig = categoryLookup.configMap[data.kategori] || null
    if (eqConfig) {
      const awalCek = {}
      eqConfig.items.forEach((label) => {
        awalCek[label] = eqConfig.positiveValue
      })
      setHasilCek(awalCek)

      const awalText = {}
      ;(eqConfig.textFields || []).forEach((field) => {
        awalText[field.key] = ''
      })
      setExtraText(awalText)
    } else if (data.kategori === 'p3k') {
      setTipeP3k(deteksiTipeP3K(data))
    }

    scanLock.current = false
    setStep('form')
  }

  function pilihKategori(kat) {
    setKategori(kat)
    setManualKode('')
    setAsset(null)
    resetFormState()
    scanLock.current = false
    setStep('scan')
  }

  async function cariAlat(rawValue) {
    if (scanLock.current) return
    const { code, isExternalUrl } = extractAssetCodeFromQr(rawValue)
    if (!code) {
      if (isExternalUrl) {
        setErrorMsg(
          'QR ini mengarah ke URL di luar format alat K3. Pastikan QR berasal dari stiker aplikasi ini.'
        )
      }
      return
    }

    scanLock.current = true
    setBusy(true)
    setErrorMsg('')

    try {
      const data = await findAssetByCode(code, assets)
      if (!data) {
        setErrorMsg(`Kode alat "${code}" tidak ditemukan di database.`)
        scanLock.current = false
        return
      }
      if (data.kategori !== kategori) {
        setErrorMsg(
          `QR ini milik ${categoryLookup.labelMap[data.kategori] || data.kategori} (${data.kode_alat}), bukan ${categoryLookup.labelMap[kategori] || kategori}.`
        )
        scanLock.current = false
        return
      }

      openFormForAsset(data, 'scan')
    } catch (err) {
      setErrorMsg(err?.message || 'Gagal mengambil data alat.')
      scanLock.current = false
    } finally {
      setBusy(false)
    }
  }

  function handleExtraTextChange(key, value) {
    setExtraText((prev) => ({ ...prev, [key]: value }))
    if (String(value ?? '').trim()) {
      setFieldErrors((prev) => {
        if (!prev.textFields[key]) return prev
        const nextText = { ...prev.textFields }
        delete nextText[key]
        return { ...prev, textFields: nextText }
      })
    }
  }

  function handleTtdChange(blob) {
    setTtdBlob(blob)
    if (blob) {
      setFieldErrors((prev) => ({ ...prev, ttd: '' }))
    }
  }

  function handleFotoChange(file) {
    setFotoFile(file)
    if (file) {
      setFieldErrors((prev) => ({ ...prev, foto: '' }))
    }
  }

  function handleP3kJumlahChange(nama, value) {
    setP3kJumlah((prev) => ({ ...prev, [nama]: value }))
    const num = value.trim() !== '' ? Number(value) : NaN
    if (Number.isInteger(num) && num >= 0) {
      setFieldErrors((prev) => {
        if (!prev.p3kItems[nama]) return prev
        const nextItems = { ...prev.p3kItems }
        delete nextItems[nama]
        return { ...prev, p3kItems: nextItems }
      })
    }
  }

  function handleP3kExpiryChange(nama, value) {
    setP3kExpiry((prev) => ({ ...prev, [nama]: value }))
    if (value) {
      setFieldErrors((prev) => {
        if (!prev.p3kExpiry[nama]) return prev
        const nextExpiry = { ...prev.p3kExpiry }
        delete nextExpiry[nama]
        return { ...prev, p3kExpiry: nextExpiry }
      })
    }
  }

  async function handleSubmit(e) {
    e.preventDefault()
    if (!asset) return

    const eqConfig = categoryLookup.configMap[asset.kategori] || null

    const nextErrors = {
      inspectorName: '',
      ttd: '',
      foto: '',
      textFields: {},
      p3kItems: {},
      p3kExpiry: {},
    }
    let hasError = false

    if (!inspectorName.trim()) {
      nextErrors.inspectorName = 'Nama inspektor wajib diisi.'
      hasError = true
    }

    if (eqConfig && eqConfig.textFields?.length > 0) {
      eqConfig.textFields.forEach((field) => {
        const rawVal = String(extraText[field.key] ?? '').trim()
        const fType = field.type === 'number' || field.type === 'date' ? field.type : 'text'

        if (field.required && !rawVal) {
          nextErrors.textFields[field.key] =
            fType === 'date'
              ? 'Tanggal wajib diisi.'
              : fType === 'number'
                ? 'Angka wajib diisi.'
                : 'Isian ini wajib dilengkapi.'
          hasError = true
          return
        }

        if (fType === 'number' && rawVal !== '') {
          const numVal = Number(rawVal)
          if (!Number.isFinite(numVal) || numVal < 0) {
            nextErrors.textFields[field.key] = 'Wajib berupa angka valid (minimal 0).'
            hasError = true
          }
        }
      })
    }

    if (asset.kategori === 'p3k') {
      P3K_STANDAR.forEach((item) => {
        const raw = p3kJumlah[item.nama] ?? ''
        const num = raw.trim() !== '' ? Number(raw) : NaN
        if (!Number.isInteger(num) || num < 0) {
          nextErrors.p3kItems[item.nama] = true
          hasError = true
        }
        if (item.hasExpiry && !p3kExpiry[item.nama]) {
          nextErrors.p3kExpiry[item.nama] = 'Tanggal kedaluwarsa wajib diisi.'
          hasError = true
        }
      })
    }

    if (!ttdBlob) {
      nextErrors.ttd = 'Tanda tangan petugas wajib diisi.'
      hasError = true
    }

    if (!fotoFile) {
      nextErrors.foto = 'Foto bukti inspeksi wajib diambil.'
      hasError = true
    }

    if (hasError) {
      setFieldErrors(nextErrors)
      const detailParts = []
      const textKosong = Object.keys(nextErrors.textFields).length
      const jumlahKosong = Object.keys(nextErrors.p3kItems).length
      const expiryKosong = Object.keys(nextErrors.p3kExpiry).length
      if (nextErrors.inspectorName) detailParts.push('nama inspektor')
      if (textKosong > 0) detailParts.push(`${textKosong} isian tambahan wajib/belum valid`)
      if (jumlahKosong > 0) detailParts.push(`${jumlahKosong} jumlah item P3K`)
      if (expiryKosong > 0) detailParts.push(`${expiryKosong} tanggal kedaluwarsa cairan`)
      if (nextErrors.ttd) detailParts.push('tanda tangan')
      if (nextErrors.foto) detailParts.push('foto bukti')
      setErrorMsg(`Mohon lengkapi: ${detailParts.join(', ')}.`)
      return
    }

    setFieldErrors(EMPTY_ERRORS)
    setErrorMsg('')
    setBusy(true)

    try {
      const ts = Date.now()

      // 1. Kompres & unggah foto bukti
      const compressed = await imageCompression(fotoFile, {
        maxSizeMB: 0.2,
        maxWidthOrHeight: 1280,
        useWebWorker: true,
      })
      const ext = compressed.type === 'image/png' ? 'png' : 'jpg'
      const fotoPath = `${asset.kode_alat}/${ts}.${ext}`

      const { error: uploadError } = await supabase.storage
        .from('foto-inspeksi')
        .upload(fotoPath, compressed, { contentType: compressed.type || 'image/jpeg' })

      if (uploadError) throw new Error(`Gagal unggah foto: ${uploadError.message}`)

      const { data: fotoPubData } = supabase.storage.from('foto-inspeksi').getPublicUrl(fotoPath)
      const fotoUrl = fotoPubData.publicUrl

      // 2. Unggah PNG tanda tangan petugas
      const ttdPath = `ttd/${asset.kode_alat}/${ts}.png`
      const { error: ttdUploadError } = await supabase.storage
        .from('foto-inspeksi')
        .upload(ttdPath, ttdBlob, { contentType: 'image/png' })

      if (ttdUploadError) throw new Error(`Gagal unggah tanda tangan: ${ttdUploadError.message}`)

      const { data: ttdPubData } = supabase.storage.from('foto-inspeksi').getPublicUrl(ttdPath)
      const ttdUrl = ttdPubData.publicUrl

      // 3. Susun status_hasil & payload hasil_cek (JSONB)
      let statusHasil = 'Laik'
      let payloadHasilCek = {}

      if (eqConfig) {
        let adaTemuan = Object.values(hasilCek).some(
          (val) => val === eqConfig.negativeValue || isNegativeAnswer(val)
        )
        const isianTambahan = {}
        ;(eqConfig.textFields || []).forEach((field) => {
          const rawVal = String(extraText[field.key] ?? '').trim()
          if (!rawVal) return

          const fType = field.type === 'number' || field.type === 'date' ? field.type : 'text'

          if (fType === 'number') {
            const numVal = Number(rawVal)
            const hasStandar =
              field.standar !== null &&
              field.standar !== undefined &&
              field.standar !== '' &&
              Number.isFinite(Number(field.standar))
            const stdNum = hasStandar ? Number(field.standar) : null

            if (stdNum !== null && numVal < stdNum) adaTemuan = true

            isianTambahan[field.key] = {
              label: field.label,
              value: numVal,
              type: 'number',
              ...(field.unit ? { unit: field.unit } : {}),
              ...(stdNum !== null ? { standar: stdNum } : {}),
            }
          } else if (fType === 'date') {
            const isExp = Boolean(field.isExpiry)
            if (isExp && rawVal < tglCek) adaTemuan = true

            isianTambahan[field.key] = {
              label: field.label,
              value: rawVal,
              type: 'date',
              isExpiry: isExp,
            }
          } else {
            isianTambahan[field.key] = {
              label: field.label,
              value: rawVal,
              type: 'text',
            }
          }
        })

        statusHasil = adaTemuan ? 'Perlu Perbaikan' : 'Laik'
        payloadHasilCek = {
          _jenis: asset.kategori,
          tanggal_pengecekan: tglCek,
          frekuensi: eqConfig.frekuensi,
          tanda_tangan_url: ttdUrl,
          items: { ...hasilCek },
          ...(Object.keys(isianTambahan).length > 0 ? { isian_tambahan: isianTambahan } : {}),
        }
      } else if (asset.kategori === 'p3k') {
        const itemsPayload = {}
        const kadaluarsaPayload = {}
        let adaTemuan = false

        P3K_STANDAR.forEach((item) => {
          const standar = item[tipeP3k]
          const aktual = Number(p3kJumlah[item.nama])
          itemsPayload[item.nama] = { aktual, standar }
          if (aktual < standar) adaTemuan = true

          if (item.hasExpiry) {
            const expDate = p3kExpiry[item.nama]
            kadaluarsaPayload[item.nama] = expDate
            if (expDate < tglCek) adaTemuan = true
          }
        })

        statusHasil = adaTemuan ? 'Perlu Perbaikan' : 'Laik'
        payloadHasilCek = {
          _jenis: 'p3k',
          tanggal_pengecekan: tglCek,
          tipe_kotak: tipeP3k.toUpperCase(),
          tanda_tangan_url: ttdUrl,
          items: itemsPayload,
          kadaluarsa: kadaluarsaPayload,
        }
      }

      const { error: insertError } = await supabase.from('inspections').insert([
        {
          asset_id: asset.id,
          inspector_name: inspectorName.trim(),
          status_hasil: statusHasil,
          hasil_cek: payloadHasilCek,
          catatan: catatan.trim() || null,
          foto_url: fotoUrl,
        },
      ])
      if (insertError) throw new Error(`Gagal simpan inspeksi: ${insertError.message}`)

      // Sinkronkan status master alat hanya jika sedang login (karena RLS membatasi UPDATE untuk publik)
      if (session) {
        await supabase.from('assets').update({ status: statusHasil }).eq('id', asset.id)
      }

      loadAssets()
      setLastKode(asset.kode_alat)
      resetFormState()
      setAsset(null)
      setStep('sukses')
    } catch (err) {
      setErrorMsg(err.message)
    } finally {
      setBusy(false)
    }
  }

  const masterKadaluarsa =
    asset?.tanggal_kadaluarsa || asset?.tanggal_kedaluwarsa || asset?.tgl_kadaluarsa || null

  const selectedConfig = kategori ? categoryLookup.configMap[kategori] || null : null
  const currentConfig = asset ? categoryLookup.configMap[asset.kategori] || null : null

  const p3kFilledCount =
    asset?.kategori === 'p3k'
      ? P3K_STANDAR.filter((item) => {
          const raw = p3kJumlah[item.nama] ?? ''
          const num = raw.trim() !== '' ? Number(raw) : NaN
          return Number.isInteger(num) && num >= 0
        }).length
      : 0

  return (
    <main className={`mx-auto px-4 py-8 ${step === 'pilih' ? 'max-w-4xl' : 'max-w-2xl'}`}>
      {step === 'pilih' && (
        <section className="space-y-6">
          <div>
            <h1 className="text-2xl font-bold text-slate-900">Form Inspeksi Alat K3</h1>
            <p className="mt-1 text-sm text-slate-600">
              Pilih kartu Riwayat Inspeksi untuk scan QR riwayat alat, atau pilih jenis alat di bawah untuk mulai inspeksi.
            </p>
          </div>

          <FormQrBar
            assets={assets}
            labelMap={categoryLookup.labelMap}
            configMap={categoryLookup.configMap}
          />

          <div>
            <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-slate-500">
              Mulai Inspeksi Berdasarkan Jenis Alat
            </p>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
              {categoryLookup.active.map((cat) => {
                const badge =
                  cat.frekuensi === 'semester' ? cat.frekuensi_label || '1×/Semester' : ''
                return (
                  <button
                    key={cat.slug}
                    onClick={() => pilihKategori(cat.slug)}
                    className="flex flex-col items-start rounded-2xl border border-green-100 bg-white p-4 text-left shadow-sm transition hover:border-green-600 hover:shadow-md"
                  >
                    <div className="flex w-full items-start justify-between gap-2">
                      <span className={`rounded-xl p-2.5 ${cat.color_class}`}>
                        <CategoryIcon name={cat.icon} className="h-5 w-5" />
                      </span>
                      {badge && (
                        <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-800">
                          {badge}
                        </span>
                      )}
                    </div>
                    <h2 className="mt-3 text-sm font-semibold leading-snug text-slate-900 sm:text-base">
                      {cat.label}
                    </h2>
                    <p className="mt-0.5 text-xs text-slate-500">{cat.deskripsi}</p>
                  </button>
                )
              })}
            </div>
          </div>
        </section>
      )}

      {step === 'scan' && (
        <section className="space-y-4">
          <button
            onClick={() => {
              scanLock.current = false
              resetFormState()
              setAsset(null)
              setStep('pilih')
            }}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-green-800 hover:text-green-950"
          >
            <ArrowLeft className="h-4 w-4" /> Ganti Kategori
          </button>

          <div className="rounded-2xl border border-green-100 bg-white p-5 shadow-sm">
            <div className="mb-3 flex flex-wrap items-center gap-2">
              <Camera className="h-5 w-5 text-green-700" />
              <h1 className="text-lg font-bold text-slate-900">
                Scan QR {categoryLookup.labelMap[kategori] || kategori}
              </h1>
              {selectedConfig?.frekuensi === 'semester' && (
                <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800">
                  {selectedConfig.frekuensiLabel}
                </span>
              )}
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
                formats={['qr_code']}
                paused={busy}
                sound={false}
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
                placeholder={`Atau ketik kode alat (mis. ${selectedConfig?.kodePrefix || 'P3K'}-001)`}
                className="min-h-11 flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-green-600 focus:outline-none"
              />
              <button
                type="submit"
                disabled={busy}
                className="min-h-11 rounded-lg bg-green-700 px-4 py-2 text-sm font-medium text-white hover:bg-green-800 disabled:opacity-50"
              >
                {busy ? 'Mencari...' : 'Cari'}
              </button>
            </form>
          </div>
        </section>
      )}

      {step === 'form' && asset && (
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              onClick={() => {
                scanLock.current = false
                resetFormState()
                setAsset(null)
                setStep(formOrigin === 'pilih' ? 'pilih' : 'scan')
              }}
              className="inline-flex items-center gap-1.5 text-sm font-medium text-green-800 hover:text-green-950"
            >
              <ArrowLeft className="h-4 w-4" />
              {formOrigin === 'pilih' ? 'Kembali ke Menu Form' : 'Scan Ulang'}
            </button>

            <button
              type="button"
              onClick={() => setHistoryAsset(asset)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-300 bg-white px-3 py-1.5 text-xs font-semibold text-emerald-800 shadow-xs transition hover:bg-emerald-50"
            >
              <History className="h-3.5 w-3.5" />
              <span>Riwayat Alat</span>
            </button>
          </div>

          <h1 className="text-xl font-bold text-green-900 sm:text-2xl">
            {categoryLookup.titleMap[asset.kategori] ||
              `Form Inspeksi ${categoryLookup.labelMap[asset.kategori] || asset.kategori}`}
          </h1>

          <form
            onSubmit={handleSubmit}
            noValidate
            className="space-y-5 rounded-2xl border border-green-100 bg-white p-5 shadow-sm sm:p-6"
          >
            {/* Kartu Identitas Alat */}
            <div className="space-y-3 rounded-xl border border-green-200 bg-green-50 p-4">
              {asset.kategori === 'apar' ? (
                <div className="grid gap-2 text-sm sm:grid-cols-2">
                  <div>
                    <p className="text-xs font-medium text-green-800">Jenis APAR / Ukuran</p>
                    <p className="font-semibold text-slate-900">
                      {asset.spesifikasi || asset.nama_alat || '-'}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs font-medium text-green-800">Nomor APAR</p>
                    <p className="font-semibold text-slate-900">{asset.kode_alat}</p>
                  </div>
                  <div>
                    <p className="text-xs font-medium text-green-800">Lokasi</p>
                    <p className="font-medium text-slate-800">{asset.lokasi || '-'}</p>
                  </div>
                  {masterKadaluarsa && (
                    <div>
                      <p className="text-xs font-medium text-green-800">Kadaluarsa (Master)</p>
                      <p className="font-medium text-slate-800">
                        {formatTanggalID(String(masterKadaluarsa).slice(0, 10))}
                      </p>
                    </div>
                  )}
                </div>
              ) : (
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-xs font-semibold uppercase text-green-700">
                      {categoryLookup.labelMap[asset.kategori] || asset.kategori} •{' '}
                      {asset.kode_alat}
                    </p>
                    {currentConfig?.frekuensi === 'semester' && (
                      <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-800">
                        {currentConfig.frekuensiLabel}
                      </span>
                    )}
                  </div>
                  <h2 className="text-lg font-bold text-slate-900">{asset.nama_alat}</h2>
                  <p className="text-sm text-slate-600">{asset.lokasi || '-'}</p>
                </div>
              )}

              <div className="flex flex-col gap-3 border-t border-green-200 pt-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-2 text-sm">
                  <CalendarDays className="h-4 w-4 text-green-700" />
                  <span className="text-green-900">Tanggal Pengecekan:</span>
                  <span className="font-semibold text-slate-900">{formatTanggalID(tglCek)}</span>
                </div>

                {asset.kategori === 'p3k' && (
                  <div className="flex items-center gap-2">
                    <label htmlFor="tipe-p3k" className="text-xs font-semibold text-green-900">
                      Tipe Kotak:
                    </label>
                    <select
                      id="tipe-p3k"
                      value={tipeP3k}
                      onChange={(e) => setTipeP3k(e.target.value)}
                      className="min-h-10 rounded-lg border border-green-300 bg-white px-3 py-1.5 text-sm font-semibold text-slate-800 focus:border-green-600 focus:outline-none"
                    >
                      {P3K_TIPE_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>
            </div>

            {errorMsg && (
              <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}

            {/* Nama Inspektor */}
            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">
                Nama Inspektor *
              </label>
              <input
                type="text"
                value={inspectorName}
                onChange={(e) => {
                  setInspectorName(e.target.value)
                  if (e.target.value.trim()) {
                    setFieldErrors((prev) => ({ ...prev, inspectorName: '' }))
                  }
                }}
                placeholder="Masukkan nama lengkap petugas"
                className={`min-h-11 w-full rounded-lg border px-3 py-2 text-sm focus:outline-none ${
                  fieldErrors.inspectorName
                    ? 'border-red-500 focus:border-red-600'
                    : 'border-slate-300 focus:border-green-600'
                }`}
              />
              {fieldErrors.inspectorName && (
                <p className="mt-1 text-xs font-medium text-red-600">{fieldErrors.inspectorName}</p>
              )}
            </div>

            {/* Checklist Dinamis */}
            {currentConfig && (
              <div className="space-y-3">
                <p className="text-sm font-semibold text-slate-800">
                  Daftar Pemeriksaan {currentConfig.label}
                </p>

                {currentConfig.items.map((label, idx) => (
                  <div
                    key={label}
                    className="flex flex-col justify-between gap-2.5 rounded-xl border border-slate-200 p-3 sm:flex-row sm:items-center"
                  >
                    <span className="text-sm text-slate-800">
                      <span className="mr-1.5 font-semibold text-slate-500">{idx + 1}.</span>
                      {label}
                    </span>
                    <div className="flex shrink-0 gap-2">
                      {currentConfig.options.map((opsi) => {
                        const isSelected = hasilCek[label] === opsi
                        const isPositive = opsi === currentConfig.positiveValue
                        return (
                          <button
                            type="button"
                            key={opsi}
                            onClick={() => setHasilCek((prev) => ({ ...prev, [label]: opsi }))}
                            className={`min-h-11 min-w-[82px] whitespace-nowrap rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
                              isSelected
                                ? isPositive
                                  ? 'bg-green-600 text-white shadow-sm'
                                  : 'bg-red-600 text-white shadow-sm'
                                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                            }`}
                          >
                            {opsi}
                          </button>
                        )
                      })}
                    </div>
                  </div>
                ))}

                {/* Isian Tambahan: Teks Singkat, Angka/Jumlah, & Kalender */}
                {(currentConfig.textFields || []).map((field, tIdx) => {
                  const fieldErr = fieldErrors.textFields[field.key]
                  const fType =
                    field.type === 'number' || field.type === 'date' ? field.type : 'text'
                  const rawVal = String(extraText[field.key] ?? '')
                  const nomor = currentConfig.items.length + tIdx + 1

                  if (fType === 'number') {
                    const unitText = field.unit ? ` ${String(field.unit).trim()}` : ''
                    const hasStandar =
                      field.standar !== null &&
                      field.standar !== undefined &&
                      field.standar !== '' &&
                      Number.isFinite(Number(field.standar))
                    const stdNum = hasStandar ? Number(field.standar) : null
                    const parsedNum = rawVal.trim() !== '' ? Number(rawVal) : NaN
                    const isValidNum = Number.isFinite(parsedNum) && parsedNum >= 0
                    const isKurang = isValidNum && stdNum !== null && parsedNum < stdNum
                    const selisih = isKurang ? Number((parsedNum - stdNum).toFixed(2)) : 0

                    return (
                      <div
                        key={field.key}
                        className={`rounded-xl border p-3 ${
                          fieldErr || isKurang
                            ? 'border-red-300 bg-red-50/30'
                            : 'border-slate-200'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-3">
                          <div className="min-w-0 flex-1">
                            <label
                              htmlFor={`extra-${field.key}`}
                              className="block text-sm font-medium text-slate-800"
                            >
                              <span className="mr-1.5 font-semibold text-slate-500">
                                {nomor}.
                              </span>
                              {field.label}
                              {field.required && <span className="ml-1 text-red-600">*</span>}
                            </label>
                            {field.helperText && (
                              <p className="mt-0.5 text-xs italic text-slate-500">
                                {field.helperText}
                              </p>
                            )}
                            {(stdNum !== null || (isValidNum && stdNum !== null)) && (
                              <div className="mt-1 flex flex-wrap items-center gap-2">
                                {stdNum !== null && (
                                  <span className="text-xs text-slate-500">
                                    Standar: {stdNum}
                                    {unitText}
                                  </span>
                                )}
                                {isValidNum && stdNum !== null && (
                                  <span
                                    className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                                      isKurang
                                        ? 'bg-red-100 text-red-700'
                                        : 'bg-green-100 text-green-700'
                                    }`}
                                  >
                                    {isKurang ? `Kurang (${selisih})` : 'Sesuai'}
                                  </span>
                                )}
                              </div>
                            )}
                            {fieldErr && (
                              <p className="mt-1 text-xs font-medium text-red-600">{fieldErr}</p>
                            )}
                          </div>

                          <div className="flex shrink-0 items-center gap-1.5">
                            <input
                              id={`extra-${field.key}`}
                              type="number"
                              min="0"
                              step="any"
                              inputMode="decimal"
                              value={rawVal}
                              onChange={(e) => handleExtraTextChange(field.key, e.target.value)}
                              placeholder={field.placeholder || '0'}
                              className={`min-h-11 w-24 rounded-lg border bg-white px-2.5 py-2 text-center text-sm font-semibold focus:outline-none ${
                                fieldErr || isKurang
                                  ? 'border-red-500 focus:border-red-600'
                                  : 'border-slate-300 focus:border-green-600'
                              }`}
                            />
                            {field.unit && (
                              <span className="shrink-0 text-xs font-medium text-slate-600">
                                {field.unit}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    )
                  }

                  if (fType === 'date') {
                    const isExpField = Boolean(field.isExpiry)
                    const isExpired = Boolean(isExpField && rawVal && rawVal < tglCek)

                    return (
                      <div
                        key={field.key}
                        className={`space-y-2 rounded-xl border p-3 ${
                          fieldErr || isExpired
                            ? 'border-red-300 bg-red-50/30'
                            : 'border-slate-200'
                        }`}
                      >
                        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                          <div className="min-w-0">
                            <label
                              htmlFor={`extra-${field.key}`}
                              className="block text-sm font-medium text-slate-800"
                            >
                              <span className="mr-1.5 font-semibold text-slate-500">
                                {nomor}.
                              </span>
                              {field.label}
                              {field.required && <span className="ml-1 text-red-600">*</span>}
                            </label>
                            {field.helperText && (
                              <p className="mt-0.5 text-xs italic text-slate-500">
                                {field.helperText}
                              </p>
                            )}
                            {isExpField && (
                              <p className="mt-0.5 text-[11px] font-medium text-amber-700">
                                Dipantau otomatis pada peringatan kedaluwarsa (≤ 60 hari)
                              </p>
                            )}
                          </div>

                          <div className="flex shrink-0 items-center gap-2">
                            <input
                              id={`extra-${field.key}`}
                              type="date"
                              value={rawVal}
                              onChange={(e) => handleExtraTextChange(field.key, e.target.value)}
                              className={`min-h-11 rounded-lg border bg-white px-3 py-1.5 text-sm focus:outline-none ${
                                fieldErr || isExpired
                                  ? 'border-red-500 focus:border-red-600'
                                  : 'border-slate-300 focus:border-green-600'
                              }`}
                            />
                            {isExpired && (
                              <span className="shrink-0 rounded-full bg-red-100 px-2 py-0.5 text-[11px] font-semibold text-red-700">
                                Kedaluwarsa
                              </span>
                            )}
                          </div>
                        </div>
                        {fieldErr && (
                          <p className="text-xs font-medium text-red-600">{fieldErr}</p>
                        )}
                      </div>
                    )
                  }

                  return (
                    <div
                      key={field.key}
                      className={`space-y-2 rounded-xl border p-3 ${
                        fieldErr ? 'border-red-300 bg-red-50/30' : 'border-slate-200'
                      }`}
                    >
                      <div>
                        <label
                          htmlFor={`extra-${field.key}`}
                          className="block text-sm font-medium text-slate-800"
                        >
                          <span className="mr-1.5 font-semibold text-slate-500">{nomor}.</span>
                          {field.label}
                          {field.required && <span className="ml-1 text-red-600">*</span>}
                        </label>
                        {field.helperText && (
                          <p className="mt-0.5 text-xs italic text-slate-500">
                            {field.helperText}
                          </p>
                        )}
                      </div>
                      <input
                        id={`extra-${field.key}`}
                        type="text"
                        value={rawVal}
                        onChange={(e) => handleExtraTextChange(field.key, e.target.value)}
                        placeholder={field.placeholder || ''}
                        className={`min-h-11 w-full rounded-lg border bg-white px-3 py-2 text-sm focus:outline-none ${
                          fieldErr
                            ? 'border-red-500 focus:border-red-600'
                            : 'border-slate-300 focus:border-green-600'
                        }`}
                      />
                      {fieldErr && (
                        <p className="text-xs font-medium text-red-600">{fieldErr}</p>
                      )}
                    </div>
                  )
                })}
              </div>
            )}

            {/* Checklist Kotak P3K (Permenakertrans No. 15 Tahun 2008) */}
            {asset.kategori === 'p3k' && (
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="text-sm font-semibold text-slate-800">
                      Isi Kotak P3K — Tipe {tipeP3k.toUpperCase()}
                    </p>
                    <p className="text-xs text-slate-500">
                      Standar Permenakertrans No. 15 Tahun 2008
                    </p>
                  </div>
                  <span className="rounded-full bg-green-100 px-2.5 py-1 text-xs font-semibold text-green-800">
                    {p3kFilledCount}/{P3K_STANDAR.length} terisi
                  </span>
                </div>

                {P3K_STANDAR.map((item) => {
                  const standar = item[tipeP3k]
                  const rawVal = p3kJumlah[item.nama] ?? ''
                  const parsedVal = rawVal.trim() !== '' ? Number(rawVal) : NaN
                  const isValidNum = Number.isInteger(parsedVal) && parsedVal >= 0
                  const isKurang = isValidNum && parsedVal < standar
                  const itemError = Boolean(fieldErrors.p3kItems[item.nama])

                  const expVal = p3kExpiry[item.nama] || ''
                  const expError = fieldErrors.p3kExpiry[item.nama] || ''
                  const isExpired = Boolean(item.hasExpiry && expVal && expVal < tglCek)

                  return (
                    <div
                      key={item.nama}
                      className={`space-y-2.5 rounded-xl border p-3 ${
                        itemError || expError ? 'border-red-300 bg-red-50/30' : 'border-slate-200'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-3">
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-medium text-slate-800">{item.nama}</p>
                          <div className="mt-0.5 flex flex-wrap items-center gap-2">
                            <span className="text-xs text-slate-500">Standar: {standar}</span>
                            {isValidNum && (
                              <span
                                className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                                  isKurang
                                    ? 'bg-red-100 text-red-700'
                                    : 'bg-green-100 text-green-700'
                                }`}
                              >
                                {isKurang ? `Kurang (${parsedVal - standar})` : 'Sesuai'}
                              </span>
                            )}
                          </div>
                          {itemError && (
                            <p className="mt-1 text-xs font-medium text-red-600">
                              Wajib diisi angka bulat (minimal 0).
                            </p>
                          )}
                        </div>

                        <div className="shrink-0">
                          <label className="sr-only">Jumlah aktual {item.nama}</label>
                          <input
                            type="number"
                            min="0"
                            step="1"
                            inputMode="numeric"
                            value={rawVal}
                            onChange={(e) => handleP3kJumlahChange(item.nama, e.target.value)}
                            placeholder="Jml"
                            className={`min-h-11 w-20 rounded-lg border px-2 py-2 text-center text-sm font-semibold focus:outline-none ${
                              itemError
                                ? 'border-red-500 focus:border-red-600'
                                : 'border-slate-300 focus:border-green-600'
                            }`}
                          />
                        </div>
                      </div>

                      {item.hasExpiry && (
                        <div className="border-t border-slate-100 pt-2">
                          <div className="flex flex-col gap-1.5 sm:flex-row sm:items-center sm:justify-between">
                            <label className="text-xs font-medium text-slate-700">
                              Tanggal Kedaluwarsa *
                            </label>
                            <div className="flex items-center gap-2">
                              <input
                                type="date"
                                value={expVal}
                                onChange={(e) => handleP3kExpiryChange(item.nama, e.target.value)}
                                className={`min-h-11 rounded-lg border px-3 py-1.5 text-sm focus:outline-none ${
                                  expError || isExpired
                                    ? 'border-red-500 focus:border-red-600'
                                    : 'border-slate-300 focus:border-green-600'
                                }`}
                              />
                              {isExpired && (
                                <span className="shrink-0 text-xs font-semibold text-red-600">
                                  Kedaluwarsa
                                </span>
                              )}
                            </div>
                          </div>
                          {expError && (
                            <p className="mt-1 text-xs font-medium text-red-600">{expError}</p>
                          )}
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
            )}

            {/* Keterangan / Finding/Remark */}
            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">
                {currentConfig?.noteLabel || 'Keterangan (Opsional)'}
              </label>
              <textarea
                rows={3}
                value={catatan}
                onChange={(e) => setCatatan(e.target.value)}
                placeholder={currentConfig?.notePlaceholder || 'Tulis detail temuan jika ada...'}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-green-600 focus:outline-none"
              />
            </div>

            {/* Tanda Tangan Petugas (Wajib) */}
            <div>
              <label className="mb-1.5 block text-sm font-medium text-slate-700">
                Tanda Tangan Petugas *
              </label>
              <SignaturePad
                key={formResetKey}
                onChange={handleTtdChange}
                error={fieldErrors.ttd}
              />
            </div>

            {/* Foto Bukti (Wajib) */}
            <div>
              <label className="mb-1.5 block text-sm font-medium text-slate-700">
                Foto Bukti Inspeksi *
              </label>
              <CameraPhotoInput
                file={fotoFile}
                onChange={handleFotoChange}
                error={fieldErrors.foto}
              />
            </div>

            {errorMsg && (
              <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={busy}
              className="min-h-11 w-full rounded-xl bg-green-700 py-3 text-sm font-semibold text-white transition hover:bg-green-800 disabled:opacity-50"
            >
              {busy ? 'Menyimpan...' : 'Simpan Hasil Inspeksi'}
            </button>
          </form>
        </section>
      )}

      {step === 'sukses' && (
        <section className="rounded-2xl border border-green-200 bg-white p-8 text-center shadow-sm">
          <CheckCircle2 className="mx-auto h-12 w-12 text-green-600" />
          <h2 className="mt-3 text-xl font-bold text-slate-900">Inspeksi Tersimpan!</h2>
          <p className="mt-1 text-sm text-slate-600">
            Data pemeriksaan untuk <strong>{lastKode}</strong> sudah masuk ke database.
          </p>
          <div className="mt-6 flex flex-col justify-center gap-3 sm:flex-row">
            <Link
              to={`/alat/${lastKode}`}
              className="inline-flex min-h-11 items-center justify-center rounded-lg bg-green-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-green-800"
            >
              Lihat Riwayat Alat
            </Link>
            <button
              onClick={() => {
                scanLock.current = false
                resetFormState()
                setAsset(null)
                setStep('pilih')
              }}
              className="min-h-11 rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              Inspeksi Alat Lain
            </button>
          </div>
        </section>
      )}

      <QrHistoryModal
        isOpen={Boolean(historyAsset)}
        asset={historyAsset}
        labelMap={categoryLookup.labelMap}
        configMap={categoryLookup.configMap}
        onClose={() => setHistoryAsset(null)}
      />
    </main>
  )
}