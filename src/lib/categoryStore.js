import { supabase } from './supabase'
import { KATEGORI_LABEL, getEquipmentConfig } from './helpers'

export const DEFAULT_CATEGORY_META = [
  {
    slug: 'apar',
    label: 'APAR',
    deskripsi: 'Alat Pemadam Api Ringan',
    form_title: 'Form Pengecekan Alat Pemadam Api Ringan',
    icon: 'Flame',
    color_class: 'text-red-600 bg-red-50',
    kode_prefix: 'APAR',
    urutan: 10,
  },
  {
    slug: 'hydrant',
    label: 'Hydrant',
    deskripsi: 'Box & Jaringan Hydrant',
    form_title: 'Form Inspeksi Hydrant',
    icon: 'Droplets',
    color_class: 'text-blue-600 bg-blue-50',
    kode_prefix: 'HYDRANT',
    urutan: 20,
  },
  {
    slug: 'p3k',
    label: 'Kotak P3K',
    deskripsi: 'Pertolongan Pertama',
    form_title: 'Checklist Kotak P3K',
    icon: 'HeartPulse',
    color_class: 'text-green-700 bg-green-50',
    kode_prefix: 'P3K',
    urutan: 30,
  },
  {
    slug: 'emergency_exit',
    label: 'Emergency Exit Doors',
    deskripsi: 'Pintu Jalur Evakuasi',
    form_title: 'Checklist Emergency Exit Doors',
    icon: 'DoorOpen',
    color_class: 'text-emerald-700 bg-emerald-50',
    kode_prefix: 'EXIT',
    urutan: 40,
  },
  {
    slug: 'fire_monitor',
    label: 'Fire Monitor',
    deskripsi: 'Hose & Monitor Pemadam',
    form_title: 'Checklist Inspeksi Fire Monitor',
    icon: 'Target',
    color_class: 'text-orange-600 bg-orange-50',
    kode_prefix: 'FM',
    urutan: 50,
  },
  {
    slug: 'pump_hydrant',
    label: 'Pump Hydrant',
    deskripsi: 'Jockey, Electric & Engine Pump',
    form_title: 'Checklist Inspeksi Pump Hydrant',
    icon: 'Gauge',
    color_class: 'text-sky-700 bg-sky-50',
    kode_prefix: 'PUMP',
    urutan: 60,
  },
  {
    slug: 'secondary_containment',
    label: 'Secondary Containment',
    deskripsi: 'Penampung Sekunder Limbah',
    form_title: 'Checklist Secondary Containment',
    icon: 'Layers',
    color_class: 'text-amber-700 bg-amber-50',
    kode_prefix: 'SC',
    frekuensi_label: '1×/Semester',
    urutan: 70,
  },
  {
    slug: 'spill_kit',
    label: 'Spill Kit',
    deskripsi: 'Perlengkapan Tumpahan',
    form_title: 'Checklist Inspeksi Spill Kit',
    icon: 'Beaker',
    color_class: 'text-teal-700 bg-teal-50',
    kode_prefix: 'SPILL',
    urutan: 80,
  },
  {
    slug: 'evacuation_stretcher',
    label: 'Evacuation Stretcher',
    deskripsi: 'Tandu Evakuasi Portabel',
    form_title: 'Portable Evacuation Stretcher Checklist & Maintenance',
    icon: 'Ambulance',
    color_class: 'text-rose-600 bg-rose-50',
    kode_prefix: 'STR',
    urutan: 90,
  },
  {
    slug: 'emergency_shower',
    label: 'Emergency Shower',
    deskripsi: 'Pancuran Darurat',
    form_title: 'Checklist Emergency Shower',
    icon: 'ShowerHead',
    color_class: 'text-cyan-700 bg-cyan-50',
    kode_prefix: 'ES',
    urutan: 100,
  },
  {
    slug: 'emergency_lighting',
    label: 'Emergency Lighting',
    deskripsi: 'Lampu Darurat',
    form_title: 'Checklist Emergency Lighting',
    icon: 'Lightbulb',
    color_class: 'text-yellow-600 bg-yellow-50',
    kode_prefix: 'EL',
    urutan: 110,
  },
  {
    slug: 'emergency_eyewash',
    label: 'Emergency Eyewash',
    deskripsi: 'Pencuci Mata Darurat',
    form_title: 'Checklist Emergency Eyewash',
    icon: 'Eye',
    color_class: 'text-indigo-600 bg-indigo-50',
    kode_prefix: 'EW',
    urutan: 120,
  },
]

export function slugifyCategory(text) {
  return String(text || '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .replace(/_+/g, '_')
}

export function normalizeCategoryRow(row) {
  const items = Array.isArray(row?.items)
    ? row.items.map((item) => String(item || '').trim()).filter(Boolean)
    : []

  const usedKeys = new Set()
  const textFields = Array.isArray(row?.text_fields)
    ? row.text_fields
        .filter((f) => f && typeof f === 'object' && String(f.label || '').trim())
        .map((f, idx) => {
          const baseKey = slugifyCategory(f.key || f.label) || `field_${idx + 1}`
          let uniqueKey = baseKey
          let counter = 2
          while (usedKeys.has(uniqueKey)) {
            uniqueKey = `${baseKey}_${counter}`
            counter += 1
          }
          usedKeys.add(uniqueKey)

          const rawType = String(f.type || 'text').toLowerCase()
          const type = rawType === 'number' || rawType === 'date' ? rawType : 'text'
          const parsedStandar =
            type === 'number' &&
            f.standar !== '' &&
            f.standar !== null &&
            f.standar !== undefined
              ? Number(f.standar)
              : null

          return {
            key: uniqueKey,
            type,
            label: String(f.label || '').trim(),
            placeholder: String(f.placeholder || '').trim(),
            helperText: String(f.helperText || '').trim(),
            unit: type === 'number' ? String(f.unit || '').trim() : '',
            standar:
              parsedStandar !== null && Number.isFinite(parsedStandar) && parsedStandar >= 0
                ? parsedStandar
                : null,
            isExpiry: type === 'date' ? Boolean(f.isExpiry) : false,
            required: Boolean(f.required),
          }
        })
    : []

  return {
    slug: String(row?.slug || '').trim(),
    label: String(row?.label || row?.slug || '').trim(),
    deskripsi: String(row?.deskripsi || '').trim(),
    form_title: String(row?.form_title || '').trim(),
    kode_prefix: String(row?.kode_prefix || 'ALAT').trim().toUpperCase(),
    icon: String(row?.icon || 'ShieldCheck').trim(),
    color_class: String(row?.color_class || 'text-emerald-700 bg-emerald-50').trim(),
    frekuensi: String(row?.frekuensi || 'bulanan').trim(),
    frekuensi_label: String(row?.frekuensi_label || '').trim(),
    form_mode: row?.form_mode === 'p3k' ? 'p3k' : 'checklist',
    positive_value: String(row?.positive_value || 'Baik').trim(),
    negative_value: String(row?.negative_value || 'Rusak').trim(),
    items,
    text_fields: textFields,
    note_label: String(row?.note_label || 'Keterangan (Opsional)').trim(),
    note_placeholder: String(row?.note_placeholder || 'Tulis detail temuan jika ada...').trim(),
    urutan: Number.isFinite(Number(row?.urutan)) ? Number(row.urutan) : 100,
    is_active: row?.is_active !== false,
  }
}

export function buildConfigFromCategory(cat) {
  if (!cat || cat.form_mode === 'p3k') return null
  const pos = cat.positive_value || 'Baik'
  const neg = cat.negative_value || 'Rusak'
  const freq = cat.frekuensi || 'bulanan'
  return {
    kategori: cat.slug,
    label: cat.label,
    shortLabel: cat.label,
    kodePrefix: cat.kode_prefix || cat.slug.toUpperCase(),
    defaultName: cat.label,
    frekuensi: freq,
    frekuensiLabel:
      cat.frekuensi_label || (freq === 'semester' ? '1×/Semester' : 'Bulanan'),
    options: [pos, neg],
    positiveValue: pos,
    negativeValue: neg,
    items: Array.isArray(cat.items) ? cat.items : [],
    textFields: Array.isArray(cat.text_fields) ? cat.text_fields : [],
    noteLabel: cat.note_label || 'Keterangan (Opsional)',
    notePlaceholder: cat.note_placeholder || 'Tulis detail temuan jika ada...',
  }
}

export function buildSeedRowsFromHelpers() {
  return DEFAULT_CATEGORY_META.map((meta) => {
    const eq = getEquipmentConfig(meta.slug)
    const isP3k = meta.slug === 'p3k'

    if (isP3k || !eq) {
      return normalizeCategoryRow({
        ...meta,
        label: KATEGORI_LABEL[meta.slug] || meta.label,
        form_mode: isP3k ? 'p3k' : 'checklist',
        frekuensi: 'bulanan',
        frekuensi_label: '',
        items: [],
        text_fields: [],
        is_active: true,
      })
    }

    const pos = eq.positiveValue || eq.options?.[0] || 'Baik'
    const neg = eq.negativeValue || eq.options?.[1] || 'Rusak'
    const freq = eq.frekuensi || 'bulanan'

    return normalizeCategoryRow({
      ...meta,
      label: eq.label || KATEGORI_LABEL[meta.slug] || meta.label,
      kode_prefix: eq.kodePrefix || meta.kode_prefix,
      frekuensi: freq,
      frekuensi_label: eq.frekuensiLabel || meta.frekuensi_label || '',
      form_mode: 'checklist',
      positive_value: pos,
      negative_value: neg,
      items: Array.isArray(eq.items) ? eq.items : [],
      text_fields: Array.isArray(eq.textFields) ? eq.textFields : [],
      note_label: eq.noteLabel || 'Keterangan (Opsional)',
      note_placeholder: eq.notePlaceholder || 'Tulis detail temuan jika ada...',
      is_active: true,
    })
  })
}

export function buildCategoryLookup(rows = []) {
  const normalized = (rows || []).map(normalizeCategoryRow)
  const fallbackRows = buildSeedRowsFromHelpers()
  const mergedMap = new Map()

  fallbackRows.forEach((row) => mergedMap.set(row.slug, row))
  normalized.forEach((row) => mergedMap.set(row.slug, row))

  const all = Array.from(mergedMap.values()).sort((a, b) => {
    if (a.urutan !== b.urutan) return a.urutan - b.urutan
    return a.label.localeCompare(b.label)
  })

  const labelMap = {}
  const titleMap = {}
  const configMap = {}

  all.forEach((cat) => {
    labelMap[cat.slug] = cat.label
    titleMap[cat.slug] = cat.form_title || `Checklist Inspeksi ${cat.label}`
    configMap[cat.slug] = buildConfigFromCategory(cat)
  })

  return {
    all,
    active: all.filter((cat) => cat.is_active),
    labelMap,
    titleMap,
    configMap,
  }
}

export async function fetchEquipmentCategories() {
  const { data, error } = await supabase
    .from('equipment_categories')
    .select('*')
    .order('urutan', { ascending: true })
    .order('label', { ascending: true })

  if (error) {
    return { rows: [], fromDb: false, error }
  }
  return {
    rows: (data || []).map(normalizeCategoryRow),
    fromDb: true,
    error: null,
  }
}