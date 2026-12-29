import { useCallback, useEffect, useState } from 'react'
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Calendar,
  CheckCircle2,
  Database,
  Hash,
  Info,
  Loader2,
  Lock,
  Pencil,
  Plus,
  Save,
  Trash2,
  Type,
  X,
} from 'lucide-react'
import { supabase } from '../lib/supabase'
import CategoryIcon, {
  CATEGORY_COLOR_OPTIONS,
  CATEGORY_ICON_OPTIONS,
} from './CategoryIcon'
import CustomSelect from './CustomSelect'
import {
  DEFAULT_CATEGORY_META,
  buildSeedRowsFromHelpers,
  fetchEquipmentCategories,
  normalizeCategoryRow,
  slugifyCategory,
} from '../lib/categoryStore'

const FREKUENSI_OPTIONS = [
  { value: 'bulanan', label: 'Bulanan' },
  { value: 'semester', label: 'Per Semester (1×/Semester)' },
]

const FIELD_TYPE_META = [
  { value: 'text', label: 'Teks Singkat', Icon: Type },
  { value: 'number', label: 'Angka / Jumlah', Icon: Hash },
  { value: 'date', label: 'Kalender / Tgl', Icon: Calendar },
]

function createEmptyDraft(nextOrder = 130) {
  return {
    slug: '',
    label: '',
    deskripsi: '',
    form_title: '',
    kode_prefix: '',
    icon: 'ShieldCheck',
    color_class: 'text-emerald-700 bg-emerald-50',
    frekuensi: 'bulanan',
    frekuensi_label: '',
    form_mode: 'checklist',
    positive_value: 'Baik',
    negative_value: 'Rusak',
    items: [''],
    text_fields: [],
    note_label: 'Keterangan (Opsional)',
    note_placeholder: 'Tulis detail temuan jika ada...',
    urutan: nextOrder,
    is_active: true,
  }
}

function createExtraField(type = 'text') {
  return {
    key: '',
    type,
    label: '',
    placeholder:
      type === 'number'
        ? 'mis. 2'
        : type === 'date'
          ? ''
          : 'mis. Bahan penyerap kimia...',
    helperText: '',
    unit: '',
    standar: '',
    isExpiry: type === 'date',
    required: false,
  }
}

export default function AdminCategoryManager({ onCategoriesChanged }) {
  const [rows, setRows] = useState([])
  const [loading, setLoading] = useState(true)
  const [busyAction, setBusyAction] = useState('')
  const [banner, setBanner] = useState(null)

  const [editorOpen, setEditorOpen] = useState(false)
  const [isNew, setIsNew] = useState(true)
  const [slugTouched, setSlugTouched] = useState(false)
  const [draft, setDraft] = useState(() => createEmptyDraft())
  const [formErr, setFormErr] = useState('')
  const [saving, setSaving] = useState(false)

  const reload = useCallback(async () => {
    setLoading(true)
    const { rows: fetched, error } = await fetchEquipmentCategories()
    if (error) {
      setBanner({
        type: 'err',
        text: `Gagal memuat tabel equipment_categories: ${error.message}. Pastikan SQL Tahap 3 sudah dijalankan di Supabase.`,
      })
      setRows([])
    } else {
      setRows(fetched)
      if (typeof onCategoriesChanged === 'function') {
        onCategoriesChanged(fetched)
      }
    }
    setLoading(false)
  }, [onCategoriesChanged])

  useEffect(() => {
    let active = true
    async function init() {
      const { rows: fetched, error } = await fetchEquipmentCategories()
      if (!active) return
      if (error) {
        setBanner({
          type: 'err',
          text: `Gagal memuat tabel equipment_categories: ${error.message}. Pastikan SQL Tahap 3 sudah dijalankan di Supabase.`,
        })
        setRows([])
      } else {
        setRows(fetched)
      }
      setLoading(false)
    }
    init()
    return () => {
      active = false
    }
  }, [])

  const missingDefaultsCount = DEFAULT_CATEGORY_META.filter(
    (meta) => !rows.some((r) => r.slug === meta.slug)
  ).length

  function openNewModal() {
    const maxUrutan = rows.reduce((max, r) => Math.max(max, Number(r.urutan) || 0), 0)
    setIsNew(true)
    setSlugTouched(false)
    setDraft(createEmptyDraft(maxUrutan + 10))
    setFormErr('')
    setEditorOpen(true)
  }

  function openEditModal(row) {
    setIsNew(false)
    setSlugTouched(true)
    setDraft({
      ...row,
      items: row.items.length > 0 ? [...row.items] : row.form_mode === 'p3k' ? [] : [''],
      text_fields: row.text_fields.map((f) => ({
        ...f,
        type: f.type || 'text',
        unit: f.unit || '',
        standar: f.standar !== null && f.standar !== undefined ? String(f.standar) : '',
        isExpiry: Boolean(f.isExpiry),
      })),
    })
    setFormErr('')
    setEditorOpen(true)
  }

  async function handleImportDefaults() {
    setBusyAction('import')
    setBanner(null)
    try {
      const seedRows = buildSeedRowsFromHelpers()
      const existingSlugs = new Set(rows.map((r) => r.slug))
      const toInsert = seedRows.filter((r) => !existingSlugs.has(r.slug))

      if (toInsert.length === 0) {
        setBanner({ type: 'ok', text: 'Semua 12 kategori bawaan sudah ada di database.' })
        return
      }

      const { error } = await supabase
        .from('equipment_categories')
        .upsert(toInsert, { onConflict: 'slug' })

      if (error) throw error

      setBanner({
        type: 'ok',
        text: `Berhasil mengimpor ${toInsert.length} kategori bawaan lengkap dengan pertanyaan aslinya.`,
      })
      await reload()
    } catch (err) {
      setBanner({ type: 'err', text: `Gagal impor bawaan: ${err.message}` })
    } finally {
      setBusyAction('')
    }
  }

  async function handleToggleActive(row) {
    setBusyAction(`toggle-${row.slug}`)
    setBanner(null)
    const nextActive = !row.is_active
    const { error } = await supabase
      .from('equipment_categories')
      .update({ is_active: nextActive })
      .eq('slug', row.slug)

    if (error) {
      setBanner({ type: 'err', text: `Gagal mengubah status ${row.label}: ${error.message}` })
    } else {
      await reload()
    }
    setBusyAction('')
  }

  async function handleMoveRow(index, direction) {
    const targetIdx = index + direction
    if (targetIdx < 0 || targetIdx >= rows.length) return

    setBusyAction(`move-${rows[index].slug}`)
    setBanner(null)

    const reordered = [...rows]
    const [moved] = reordered.splice(index, 1)
    reordered.splice(targetIdx, 0, moved)

    const updates = reordered.map((item, idx) => ({
      slug: item.slug,
      urutan: (idx + 1) * 10,
    }))

    try {
      await Promise.all(
        updates.map(async (u) => {
          const { error } = await supabase
            .from('equipment_categories')
            .update({ urutan: u.urutan })
            .eq('slug', u.slug)
          if (error) throw error
        })
      )
      await reload()
    } catch (err) {
      setBanner({ type: 'err', text: `Gagal mengubah urutan: ${err.message}` })
    } finally {
      setBusyAction('')
    }
  }

  async function handleDeleteRow(row) {
    setBusyAction(`del-${row.slug}`)
    setBanner(null)

    try {
      const { count, error: countErr } = await supabase
        .from('assets')
        .select('id', { count: 'exact', head: true })
        .eq('kategori', row.slug)

      if (countErr) throw countErr

      if (count > 0) {
        setBanner({
          type: 'err',
          text: `"${row.label}" tidak bisa dihapus karena masih dipakai oleh ${count} alat. Matikan toggle Aktif saja agar tersembunyi dari menu Form tanpa memutus riwayat.`,
        })
        return
      }

      const confirmed = window.confirm(
        `Hapus jenis alat "${row.label}" (${row.slug}) secara permanen?`
      )
      if (!confirmed) return

      const { error } = await supabase
        .from('equipment_categories')
        .delete()
        .eq('slug', row.slug)

      if (error) throw error

      setBanner({ type: 'ok', text: `Jenis alat "${row.label}" berhasil dihapus.` })
      await reload()
    } catch (err) {
      setBanner({ type: 'err', text: `Gagal menghapus: ${err.message}` })
    } finally {
      setBusyAction('')
    }
  }

  function updateItemText(idx, value) {
    setDraft((prev) => {
      const next = [...prev.items]
      next[idx] = value
      return { ...prev, items: next }
    })
  }

  function addItem() {
    setDraft((prev) => ({ ...prev, items: [...prev.items, ''] }))
  }

  function removeItem(idx) {
    setDraft((prev) => ({
      ...prev,
      items: prev.items.filter((_, i) => i !== idx),
    }))
  }

  function moveItem(idx, dir) {
    setDraft((prev) => {
      const target = idx + dir
      if (target < 0 || target >= prev.items.length) return prev
      const next = [...prev.items]
      const [moved] = next.splice(idx, 1)
      next.splice(target, 0, moved)
      return { ...prev, items: next }
    })
  }

  function addTextField(type = 'text') {
    setDraft((prev) => ({
      ...prev,
      text_fields: [...prev.text_fields, createExtraField(type)],
    }))
  }

  function updateTextField(idx, patch) {
    setDraft((prev) => {
      const next = [...prev.text_fields]
      next[idx] = { ...next[idx], ...patch }
      return { ...prev, text_fields: next }
    })
  }

  function removeTextField(idx) {
    setDraft((prev) => ({
      ...prev,
      text_fields: prev.text_fields.filter((_, i) => i !== idx),
    }))
  }

  async function handleSave(e) {
    e.preventDefault()
    setFormErr('')

    const label = draft.label.trim()
    const slug = slugifyCategory(draft.slug)
    const kodePrefix = (draft.kode_prefix.trim() || slug.slice(0, 6) || 'ALAT').toUpperCase()
    const pos = draft.positive_value.trim()
    const neg = draft.negative_value.trim()
    const cleanItems = draft.items.map((s) => s.trim()).filter(Boolean)

    if (!label) return setFormErr('Nama jenis alat wajib diisi.')
    if (!slug || !/^[a-z0-9]+(_[a-z0-9]+)*$/.test(slug)) {
      return setFormErr('Kode slug hanya boleh huruf kecil, angka, dan underscore (_).')
    }
    if (isNew && rows.some((r) => r.slug === slug)) {
      return setFormErr(`Slug "${slug}" sudah digunakan. Gunakan nama/slug lain.`)
    }

    const usedKeys = new Set()
    const cleanTextFields = draft.text_fields
      .filter((f) => f.label.trim())
      .map((f, idx) => {
        const baseKey = slugifyCategory(f.key || f.label) || `isian_${idx + 1}`
        let uniqueKey = baseKey
        let counter = 2
        while (usedKeys.has(uniqueKey)) {
          uniqueKey = `${baseKey}_${counter}`
          counter += 1
        }
        usedKeys.add(uniqueKey)

        const rawType = String(f.type || 'text').toLowerCase()
        const type = rawType === 'number' || rawType === 'date' ? rawType : 'text'
        const standarNum =
          type === 'number' && f.standar !== '' && f.standar !== null && f.standar !== undefined
            ? Number(f.standar)
            : null

        return {
          key: uniqueKey,
          type,
          label: f.label.trim(),
          placeholder: (f.placeholder || '').trim(),
          helperText: (f.helperText || '').trim(),
          unit: type === 'number' ? (f.unit || '').trim() : '',
          standar:
            standarNum !== null && Number.isFinite(standarNum) && standarNum >= 0
              ? standarNum
              : null,
          isExpiry: type === 'date' ? Boolean(f.isExpiry) : false,
          required: Boolean(f.required),
        }
      })

    if (draft.form_mode === 'checklist') {
      if (cleanItems.length > 0) {
        if (!pos || !neg) return setFormErr('Label tombol positif dan negatif wajib diisi.')
        if (pos.toLowerCase() === neg.toLowerCase()) {
          return setFormErr('Label tombol positif dan negatif tidak boleh sama.')
        }
      }
      if (cleanItems.length === 0 && cleanTextFields.length === 0) {
        return setFormErr(
          'Minimal tambahkan 1 pertanyaan checklist atau 1 isian tambahan (teks/angka/kalender).'
        )
      }
    }

    const payload = normalizeCategoryRow({
      ...draft,
      slug,
      label,
      kode_prefix: kodePrefix,
      form_title: draft.form_title.trim() || `Checklist Inspeksi ${label}`,
      frekuensi_label:
        draft.frekuensi_label.trim() ||
        (draft.frekuensi === 'semester' ? '1×/Semester' : ''),
      positive_value: pos || 'Baik',
      negative_value: neg || 'Rusak',
      items: draft.form_mode === 'p3k' ? [] : cleanItems,
      text_fields: draft.form_mode === 'p3k' ? [] : cleanTextFields,
    })

    setSaving(true)
    try {
      if (isNew) {
        const { error } = await supabase.from('equipment_categories').insert([payload])
        if (error) throw error
      } else {
        const { slug: ignoredSlug, ...updateFields } = payload
        const { error } = await supabase
          .from('equipment_categories')
          .update(updateFields)
          .eq('slug', ignoredSlug)
        if (error) throw error
      }

      setEditorOpen(false)
      setBanner({
        type: 'ok',
        text: isNew
          ? `Jenis alat "${label}" berhasil ditambahkan.`
          : `Perubahan pada "${label}" berhasil disimpan.`,
      })
      await reload()
    } catch (err) {
      setFormErr(`Gagal menyimpan: ${err.message}`)
    } finally {
      setSaving(false)
    }
  }

  return (
    <section className="space-y-4">
      {/* Header */}
      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-lg font-bold text-slate-900">Jenis Alat &amp; Pertanyaan Form</h2>
          <p className="mt-0.5 text-xs text-slate-600">
            Tambah jenis alat K3 baru, ubah urutan kartu, atau edit daftar pertanyaan checklist.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {missingDefaultsCount > 0 && (
            <button
              type="button"
              onClick={handleImportDefaults}
              disabled={busyAction === 'import'}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-emerald-300 bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-800 transition hover:bg-emerald-100 disabled:opacity-50"
            >
              {busyAction === 'import' ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Database className="h-4 w-4" />
              )}
              <span>Import {missingDefaultsCount} Bawaan</span>
            </button>
          )}

          <button
            type="button"
            onClick={openNewModal}
            className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-emerald-700 px-3.5 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-emerald-800"
          >
            <Plus className="h-4 w-4" />
            <span>Tambah Jenis Alat</span>
          </button>
        </div>
      </div>

      {/* Banner Notifikasi */}
      {banner && (
        <div
          className={`flex items-start gap-2 rounded-xl border px-3.5 py-3 text-xs font-medium ${
            banner.type === 'ok'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
              : 'border-rose-200 bg-rose-50 text-rose-700'
          }`}
        >
          {banner.type === 'ok' ? (
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
          ) : (
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          )}
          <span className="flex-1">{banner.text}</span>
          <button
            type="button"
            onClick={() => setBanner(null)}
            className="text-current opacity-70 hover:opacity-100"
            aria-label="Tutup pesan"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Daftar Jenis Alat */}
      {loading ? (
        <div className="flex items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-white py-12 text-sm text-slate-500">
          <Loader2 className="h-4 w-4 animate-spin text-emerald-600" />
          <span>Memuat daftar jenis alat...</span>
        </div>
      ) : rows.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-5 py-10 text-center">
          <Database className="mx-auto mb-2 h-8 w-8 text-slate-300" />
          <p className="text-sm font-semibold text-slate-800">
            Database kategori masih kosong
          </p>
          <p className="mx-auto mt-1 max-w-md text-xs text-slate-500">
            Saat ini aplikasi masih memakai daftar bawaan dari kode. Klik tombol{' '}
            <strong>Import 12 Bawaan</strong> di atas supaya seluruh pertanyaan lama langsung bisa
            diedit dari Panel Admin.
          </p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {rows.map((row, idx) => {
            const isBusy =
              busyAction === `toggle-${row.slug}` ||
              busyAction === `move-${row.slug}` ||
              busyAction === `del-${row.slug}`

            const countText = row.text_fields.filter((f) => (f.type || 'text') === 'text').length
            const countNum = row.text_fields.filter((f) => f.type === 'number').length
            const countDate = row.text_fields.filter((f) => f.type === 'date').length
            const extraParts = [
              countText > 0 ? `${countText} teks` : null,
              countNum > 0 ? `${countNum} angka` : null,
              countDate > 0 ? `${countDate} kalender` : null,
            ].filter(Boolean)

            return (
              <div
                key={row.slug}
                className={`flex flex-col gap-3 rounded-2xl border bg-white p-4 shadow-xs transition sm:flex-row sm:items-center sm:justify-between ${
                  row.is_active ? 'border-slate-200' : 'border-slate-200 opacity-65'
                }`}
              >
                <div className="flex min-w-0 items-start gap-3">
                  <span
                    className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${row.color_class}`}
                  >
                    <CategoryIcon name={row.icon} className="h-5 w-5" />
                  </span>

                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <h3 className="text-sm font-bold text-slate-900">{row.label}</h3>
                      <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] text-slate-600">
                        {row.slug}
                      </span>
                      <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600">
                        Prefix: {row.kode_prefix}
                      </span>
                      {row.frekuensi === 'semester' && (
                        <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-800">
                          {row.frekuensi_label || '1×/Semester'}
                        </span>
                      )}
                      {row.form_mode === 'p3k' && (
                        <span className="rounded-full bg-green-100 px-2 py-0.5 text-[10px] font-semibold text-green-800">
                          Form Khusus P3K
                        </span>
                      )}
                      {!row.is_active && (
                        <span className="rounded-full bg-slate-200 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
                          Nonaktif
                        </span>
                      )}
                    </div>

                    <p className="text-xs text-slate-500">
                      {row.deskripsi || '-'}
                      {row.form_mode === 'checklist' && (
                        <>
                          {' '}
                          • <strong>{row.items.length}</strong> pertanyaan
                          {extraParts.length > 0 && <> + {extraParts.join(', ')}</>}
                          {row.items.length > 0 && (
                            <> • Opsi: {row.positive_value}/{row.negative_value}</>
                          )}
                        </>
                      )}
                    </p>
                  </div>
                </div>

                {/* Tombol Aksi */}
                <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleMoveRow(idx, -1)}
                    disabled={idx === 0 || isBusy}
                    title="Geser naik"
                    className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-50 disabled:opacity-35"
                  >
                    <ArrowUp className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleMoveRow(idx, 1)}
                    disabled={idx === rows.length - 1 || isBusy}
                    title="Geser turun"
                    className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-50 disabled:opacity-35"
                  >
                    <ArrowDown className="h-3.5 w-3.5" />
                  </button>

                  <button
                    type="button"
                    onClick={() => handleToggleActive(row)}
                    disabled={isBusy}
                    className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold transition ${
                      row.is_active
                        ? 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                        : 'border-slate-300 bg-white text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    {row.is_active ? 'Aktif' : 'Aktifkan'}
                  </button>

                  <button
                    type="button"
                    onClick={() => openEditModal(row)}
                    disabled={isBusy}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                    <span>Edit</span>
                  </button>

                  {row.form_mode !== 'p3k' && (
                    <button
                      type="button"
                      onClick={() => handleDeleteRow(row)}
                      disabled={isBusy}
                      title="Hapus jenis alat"
                      className="rounded-lg border border-rose-200 bg-white p-2 text-rose-600 hover:bg-rose-50 disabled:opacity-40"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      )}

      {/* Modal Tambah / Edit */}
      {editorOpen && (
        <div
          className="modal-backdrop fixed inset-0 z-50 flex items-end justify-center bg-slate-900/60 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
          onClick={() => !saving && setEditorOpen(false)}
        >
          <div
            className="modal-panel flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl sm:rounded-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header Modal */}
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  {isNew ? 'Tambah Jenis Alat Baru' : `Edit ${draft.label}`}
                </h3>
                <p className="text-[11px] text-slate-500">
                  Perubahan langsung berlaku di Form Inspeksi setelah disimpan.
                </p>
              </div>
              <button
                type="button"
                onClick={() => !saving && setEditorOpen(false)}
                className="rounded-xl p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Isi Form */}
            <form
              id="category-editor-form"
              onSubmit={handleSave}
              className="flex-1 space-y-5 overflow-y-auto px-5 py-4"
            >
              {formErr && (
                <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs font-medium text-rose-700">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{formErr}</span>
                </div>
              )}

              {/* Identitas Kartu */}
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Nama Jenis Alat *
                  </label>
                  <input
                    type="text"
                    value={draft.label}
                    onChange={(e) => {
                      const val = e.target.value
                      setDraft((prev) => ({
                        ...prev,
                        label: val,
                        slug: !slugTouched && isNew ? slugifyCategory(val) : prev.slug,
                      }))
                    }}
                    placeholder="mis. SCBA, Gas Detector, Alarm"
                    className="min-h-10 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-600 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1 flex items-center gap-1 text-xs font-semibold text-slate-700">
                    <span>Kode Slug (ID Database) *</span>
                    {!isNew && <Lock className="h-3 w-3 text-slate-400" />}
                  </label>
                  <input
                    type="text"
                    value={draft.slug}
                    disabled={!isNew}
                    onChange={(e) => {
                      setSlugTouched(true)
                      setDraft((prev) => ({ ...prev, slug: e.target.value.toLowerCase() }))
                    }}
                    placeholder="mis. gas_detector"
                    className="min-h-10 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs focus:border-emerald-600 focus:outline-none disabled:bg-slate-100 disabled:text-slate-500"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Prefix Kode Alat (QR)
                  </label>
                  <input
                    type="text"
                    value={draft.kode_prefix}
                    onChange={(e) =>
                      setDraft((prev) => ({ ...prev, kode_prefix: e.target.value.toUpperCase() }))
                    }
                    placeholder="mis. GD, SCBA"
                    className="min-h-10 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm uppercase focus:border-emerald-600 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Deskripsi Singkat di Kartu
                  </label>
                  <input
                    type="text"
                    value={draft.deskripsi}
                    onChange={(e) => setDraft((prev) => ({ ...prev, deskripsi: e.target.value }))}
                    placeholder="mis. Detektor Gas Portabel"
                    className="min-h-10 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-600 focus:outline-none"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Judul Form Inspeksi
                  </label>
                  <input
                    type="text"
                    value={draft.form_title}
                    onChange={(e) => setDraft((prev) => ({ ...prev, form_title: e.target.value }))}
                    placeholder="Otomatis: Checklist Inspeksi [Nama Alat]"
                    className="min-h-10 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-600 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Frekuensi Inspeksi
                  </label>
                  <CustomSelect
                    value={draft.frekuensi}
                    options={FREKUENSI_OPTIONS}
                    onChange={(val) =>
                      setDraft((prev) => ({
                        ...prev,
                        frekuensi: val,
                        frekuensi_label: val === 'semester' ? '1×/Semester' : '',
                      }))
                    }
                    shape="rounded"
                    ariaLabel="Frekuensi inspeksi"
                    buttonClassName="min-h-10 text-sm"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Teks Badge (Opsional)
                  </label>
                  <input
                    type="text"
                    value={draft.frekuensi_label}
                    onChange={(e) =>
                      setDraft((prev) => ({ ...prev, frekuensi_label: e.target.value }))
                    }
                    placeholder="mis. 1×/Semester"
                    className="min-h-10 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-600 focus:outline-none"
                  />
                </div>
              </div>

              {/* Pilihan Ikon & Warna */}
              <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
                <div>
                  <p className="mb-2 text-xs font-semibold text-slate-700">Ikon Kartu</p>
                  <div className="flex flex-wrap gap-1.5">
                    {CATEGORY_ICON_OPTIONS.map((iconName) => {
                      const active = draft.icon === iconName
                      return (
                        <button
                          type="button"
                          key={iconName}
                          onClick={() => setDraft((prev) => ({ ...prev, icon: iconName }))}
                          title={iconName}
                          className={`rounded-xl border p-2 transition ${
                            active
                              ? `${draft.color_class} border-emerald-600 ring-2 ring-emerald-200`
                              : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-100'
                          }`}
                        >
                          <CategoryIcon name={iconName} className="h-4 w-4" />
                        </button>
                      )
                    })}
                  </div>
                </div>

                <div>
                  <p className="mb-2 text-xs font-semibold text-slate-700">Warna Ikon</p>
                  <div className="flex flex-wrap gap-1.5">
                    {CATEGORY_COLOR_OPTIONS.map((opt) => {
                      const active = draft.color_class === opt.value
                      return (
                        <button
                          type="button"
                          key={opt.value}
                          onClick={() => setDraft((prev) => ({ ...prev, color_class: opt.value }))}
                          className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition ${
                            opt.value
                          } ${
                            active
                              ? 'border-slate-900 ring-2 ring-slate-300'
                              : 'border-transparent hover:border-slate-300'
                          }`}
                        >
                          {opt.label}
                        </button>
                      )
                    })}
                  </div>
                </div>
              </div>

              {/* Khusus Mode P3K vs Mode Checklist */}
              {draft.form_mode === 'p3k' ? (
                <div className="flex items-start gap-2 rounded-xl border border-green-200 bg-green-50 p-3.5 text-xs text-green-900">
                  <Info className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>
                    Kotak P3K memakai tabel standar <strong>Permenakertrans No. 15 Tahun 2008</strong>{' '}
                    (jumlah aktual vs standar Tipe A/B/C serta tanggal kedaluwarsa cairan). Nama,
                    deskripsi, ikon, warna, urutan, dan status aktif tetap bisa diubah di atas.
                  </span>
                </div>
              ) : (
                <>
                  {/* Tombol Jawaban & Kolom Catatan */}
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-700">
                        Label Tombol Kondisi Baik *
                      </label>
                      <input
                        type="text"
                        value={draft.positive_value}
                        onChange={(e) =>
                          setDraft((prev) => ({ ...prev, positive_value: e.target.value }))
                        }
                        placeholder="mis. Baik, Ya, OK"
                        className="min-h-10 w-full rounded-lg border border-emerald-300 px-3 py-2 text-sm focus:border-emerald-600 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-700">
                        Label Tombol Temuan / Negatif *
                      </label>
                      <input
                        type="text"
                        value={draft.negative_value}
                        onChange={(e) =>
                          setDraft((prev) => ({ ...prev, negative_value: e.target.value }))
                        }
                        placeholder="mis. Rusak, Tidak, Not OK"
                        className="min-h-10 w-full rounded-lg border border-rose-300 px-3 py-2 text-sm focus:border-rose-600 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-700">
                        Label Kolom Catatan
                      </label>
                      <input
                        type="text"
                        value={draft.note_label}
                        onChange={(e) =>
                          setDraft((prev) => ({ ...prev, note_label: e.target.value }))
                        }
                        placeholder="Keterangan (Opsional)"
                        className="min-h-10 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-600 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-700">
                        Placeholder Catatan
                      </label>
                      <input
                        type="text"
                        value={draft.note_placeholder}
                        onChange={(e) =>
                          setDraft((prev) => ({ ...prev, note_placeholder: e.target.value }))
                        }
                        placeholder="Tulis detail temuan jika ada..."
                        className="min-h-10 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-600 focus:outline-none"
                      />
                    </div>
                  </div>

                  {/* Daftar Pertanyaan Checklist */}
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between">
                      <p className="text-xs font-bold uppercase tracking-wide text-slate-600">
                        Daftar Pertanyaan Checklist ({draft.items.length})
                      </p>
                      <button
                        type="button"
                        onClick={addItem}
                        className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-800 hover:bg-emerald-100"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        <span>Tambah Pertanyaan</span>
                      </button>
                    </div>

                    <div className="space-y-2">
                      {draft.items.map((text, idx) => (
                        <div key={idx} className="flex items-center gap-1.5">
                          <span className="w-6 shrink-0 text-center text-xs font-semibold text-slate-400">
                            {idx + 1}.
                          </span>
                          <input
                            type="text"
                            value={text}
                            onChange={(e) => updateItemText(idx, e.target.value)}
                            placeholder="Tulis pertanyaan pemeriksaan..."
                            className="min-h-10 flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-600 focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => moveItem(idx, -1)}
                            disabled={idx === 0}
                            className="rounded-lg border border-slate-200 p-2 text-slate-500 hover:bg-slate-50 disabled:opacity-30"
                          >
                            <ArrowUp className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => moveItem(idx, 1)}
                            disabled={idx === draft.items.length - 1}
                            className="rounded-lg border border-slate-200 p-2 text-slate-500 hover:bg-slate-50 disabled:opacity-30"
                          >
                            <ArrowDown className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => removeItem(idx)}
                            className="rounded-lg border border-rose-200 p-2 text-rose-600 hover:bg-rose-50"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Isian Tambahan: Teks Singkat, Angka/Jumlah, & Kalender (seperti Kotak P3K) */}
                  <div className="space-y-2.5 border-t border-slate-100 pt-4">
                    <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                      <div>
                        <p className="text-xs font-bold uppercase tracking-wide text-slate-600">
                          Isian Tambahan (Opsional)
                        </p>
                        <p className="text-[11px] text-slate-500">
                          Tambahkan isian teks singkat, angka jumlah (vs standar), atau kalender seperti Kotak P3K.
                        </p>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        <button
                          type="button"
                          onClick={() => addTextField('text')}
                          className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                        >
                          <Type className="h-3.5 w-3.5 text-slate-500" />
                          <span>+ Teks</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => addTextField('number')}
                          className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-sky-200 bg-sky-50 px-2.5 py-1.5 text-[11px] font-semibold text-sky-800 hover:bg-sky-100"
                        >
                          <Hash className="h-3.5 w-3.5" />
                          <span>+ Angka</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => addTextField('date')}
                          className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-[11px] font-semibold text-amber-800 hover:bg-amber-100"
                        >
                          <Calendar className="h-3.5 w-3.5" />
                          <span>+ Kalender</span>
                        </button>
                      </div>
                    </div>

                    {draft.text_fields.map((tf, idx) => {
                      const fType = tf.type || 'text'
                      return (
                        <div
                          key={idx}
                          className="space-y-2.5 rounded-xl border border-slate-200 bg-slate-50/60 p-3"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-1">
                              <span className="mr-1 text-[11px] font-semibold text-slate-500">
                                #{idx + 1}
                              </span>
                              {FIELD_TYPE_META.map(({ value, label: tLabel, Icon }) => {
                                const active = fType === value
                                return (
                                  <button
                                    key={value}
                                    type="button"
                                    onClick={() =>
                                      updateTextField(idx, {
                                        type: value,
                                        ...(value === 'date' && tf.type !== 'date'
                                          ? { isExpiry: true }
                                          : {}),
                                      })
                                    }
                                    className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-semibold transition ${
                                      active
                                        ? 'border-emerald-600 bg-emerald-50 text-emerald-800'
                                        : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-100'
                                    }`}
                                  >
                                    <Icon className="h-3 w-3" />
                                    <span>{tLabel}</span>
                                  </button>
                                )
                              })}
                            </div>

                            <button
                              type="button"
                              onClick={() => removeTextField(idx)}
                              className="text-xs font-semibold text-rose-600 hover:underline"
                            >
                              Hapus
                            </button>
                          </div>

                          <div className="grid gap-2 sm:grid-cols-2">
                            <input
                              type="text"
                              value={tf.label}
                              onChange={(e) => updateTextField(idx, { label: e.target.value })}
                              placeholder={
                                fType === 'date'
                                  ? 'Label tanggal * (mis. Tgl Kedaluwarsa Filter)'
                                  : fType === 'number'
                                    ? 'Label jumlah * (mis. Jumlah Sarung Tangan)'
                                    : 'Label pertanyaan *'
                              }
                              className="min-h-9 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs focus:border-emerald-600 focus:outline-none sm:col-span-2"
                            />

                            {fType === 'number' && (
                              <>
                                <input
                                  type="number"
                                  min="0"
                                  step="any"
                                  value={tf.standar ?? ''}
                                  onChange={(e) =>
                                    updateTextField(idx, { standar: e.target.value })
                                  }
                                  placeholder="Standar minimal (opsional, mis. 2)"
                                  className="min-h-9 rounded-lg border border-sky-300 bg-white px-3 py-1.5 text-xs focus:border-emerald-600 focus:outline-none"
                                />
                                <input
                                  type="text"
                                  value={tf.unit || ''}
                                  onChange={(e) =>
                                    updateTextField(idx, { unit: e.target.value })
                                  }
                                  placeholder="Satuan (opsional, mis. pcs, pasang, bar)"
                                  className="min-h-9 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs focus:border-emerald-600 focus:outline-none"
                                />
                              </>
                            )}

                            {fType !== 'date' && (
                              <input
                                type="text"
                                value={tf.placeholder}
                                onChange={(e) =>
                                  updateTextField(idx, { placeholder: e.target.value })
                                }
                                placeholder="Placeholder contoh isian"
                                className="min-h-9 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs focus:border-emerald-600 focus:outline-none"
                              />
                            )}

                            <input
                              type="text"
                              value={tf.helperText}
                              onChange={(e) =>
                                updateTextField(idx, { helperText: e.target.value })
                              }
                              placeholder="Catatan kecil di bawah label (opsional)"
                              className={`min-h-9 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs focus:border-emerald-600 focus:outline-none ${
                                fType === 'date' ? 'sm:col-span-2' : ''
                              }`}
                            />
                          </div>

                          <div className="flex flex-wrap items-center gap-4">
                            {fType === 'date' && (
                              <label className="inline-flex items-center gap-2 text-xs text-amber-900">
                                <input
                                  type="checkbox"
                                  checked={Boolean(tf.isExpiry)}
                                  onChange={(e) =>
                                    updateTextField(idx, { isExpiry: e.target.checked })
                                  }
                                  className="rounded border-amber-400 text-amber-600 focus:ring-amber-500"
                                />
                                <span>
                                  Tandai sebagai tanggal kedaluwarsa (peringatan ≤ 60 hari)
                                </span>
                              </label>
                            )}

                            <label className="inline-flex items-center gap-2 text-xs text-slate-700">
                              <input
                                type="checkbox"
                                checked={Boolean(tf.required)}
                                onChange={(e) =>
                                  updateTextField(idx, { required: e.target.checked })
                                }
                                className="rounded border-slate-300 text-emerald-700 focus:ring-emerald-600"
                              />
                              <span>Wajib diisi oleh inspektor</span>
                            </label>
                          </div>
                        </div>
                      )
                    })}
                  </div>
                </>
              )}
            </form>

            {/* Footer Modal */}
            <div className="flex items-center justify-end gap-2 border-t border-slate-100 bg-slate-50/80 px-5 py-3.5">
              <button
                type="button"
                disabled={saving}
                onClick={() => setEditorOpen(false)}
                className="min-h-10 rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
              >
                Batal
              </button>
              <button
                type="submit"
                form="category-editor-form"
                disabled={saving}
                className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-emerald-700 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-emerald-800 disabled:opacity-50"
              >
                {saving ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Save className="h-4 w-4" />
                )}
                <span>{saving ? 'Menyimpan...' : 'Simpan'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  )
}