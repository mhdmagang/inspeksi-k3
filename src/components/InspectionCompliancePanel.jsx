import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  AlertCircle,
  CalendarClock,
  CheckCircle2,
  Clock,
  Download,
  ExternalLink,
  Loader2,
  Search,
} from 'lucide-react'
import CustomSelect from './CustomSelect'
import AnimatedNumber from './AnimatedNumber'
import { ALL_KATEGORI_KEYS, KATEGORI_LABEL, formatTanggalID } from '../lib/helpers'
import {
  BULAN_OPTIONS_TRACKING,
  buildComplianceReport,
  exportComplianceExcel,
  getCurrentYearMonth,
  getEffectiveInspectionDate,
} from '../lib/inspectionTracking'

export default function InspectionCompliancePanel({
  assets = [],
  inspections = [],
  labelMap = KATEGORI_LABEL,
  kategoriKeys = ALL_KATEGORI_KEYS,
}) {
  const [{ year: defaultYear, month: defaultMonth }] = useState(() => getCurrentYearMonth())
  const [selectedYear, setSelectedYear] = useState(defaultYear)
  const [selectedMonth, setSelectedMonth] = useState(defaultMonth)
  const [statusTab, setStatusTab] = useState('belum') // 'belum' | 'sudah' | 'semua'
  const [selectedKategori, setSelectedKategori] = useState('semua')
  const [searchText, setSearchText] = useState('')
  const [visibleCount, setVisibleCount] = useState(18)
  const [exporting, setExporting] = useState(false)

  const getKatLabel = (kat) => labelMap?.[kat] || KATEGORI_LABEL[kat] || kat || '-'

  const yearOptions = useMemo(() => {
    const years = new Set([defaultYear])
    inspections.forEach((row) => {
      const eff = getEffectiveInspectionDate(row)
      if (eff && eff.length >= 4) years.add(eff.slice(0, 4))
    })
    return Array.from(years)
      .sort((a, b) => b.localeCompare(a))
      .map((yr) => ({ value: yr, label: yr }))
  }, [inspections, defaultYear])

  const monthOptions = useMemo(
    () => BULAN_OPTIONS_TRACKING.map((b) => ({ value: b.value, label: b.label })),
    []
  )

  const report = useMemo(
    () =>
      buildComplianceReport({
        assets,
        inspections,
        year: selectedYear,
        month: selectedMonth,
      }),
    [assets, inspections, selectedYear, selectedMonth]
  )

  const categoryOptions = useMemo(() => {
    const keys = new Set(kategoriKeys)
    report.items.forEach((it) => {
      if (it.kategori) keys.add(it.kategori)
    })
    const counts = {}
    report.items.forEach((it) => {
      if (it.kategori) counts[it.kategori] = (counts[it.kategori] || 0) + 1
    })
    return [
      { value: 'semua', label: `Semua Kategori (${report.items.length})` },
      ...Array.from(keys).map((key) => ({
        value: key,
        label: `${getKatLabel(key)} (${counts[key] || 0})`,
      })),
    ]
  }, [report.items, kategoriKeys, labelMap])

  const filteredItems = useMemo(() => {
    const q = searchText.trim().toLowerCase()
    return report.items.filter((it) => {
      if (statusTab === 'belum' && it.checked) return false
      if (statusTab === 'sudah' && !it.checked) return false
      if (selectedKategori !== 'semua' && it.kategori !== selectedKategori) return false
      if (q) {
        const katText = getKatLabel(it.kategori).toLowerCase()
        return (
          it.kode.toLowerCase().includes(q) ||
          it.nama.toLowerCase().includes(q) ||
          it.lokasi.toLowerCase().includes(q) ||
          katText.includes(q)
        )
      }
      return true
    })
  }, [report.items, statusTab, selectedKategori, searchText, labelMap])

  const { summary } = report
  const displayedItems = filteredItems.slice(0, visibleCount)

  async function handleExport() {
    setExporting(true)
    try {
      const tabLabel =
        statusTab === 'belum'
          ? 'Belum Diinspeksi'
          : statusTab === 'sudah'
            ? 'Sudah Diinspeksi'
            : 'Semua Status'
      const katLabel =
        selectedKategori !== 'semua' ? ` • ${getKatLabel(selectedKategori)}` : ''
      await exportComplianceExcel({
        items: filteredItems,
        monthLabel: report.monthLabel,
        filterLabel: `${tabLabel}${katLabel}`,
      })
    } finally {
      setExporting(false)
    }
  }

  return (
    <section
      id="tracking-inspeksi"
      className="card-enter relative z-20 space-y-4 rounded-2xl border border-green-100 bg-white p-4 shadow-sm sm:p-5"
    >
      {/* Header & Pemilih Bulan/Tahun */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-2.5">
          <span className="mt-0.5 h-9 w-1 shrink-0 rounded-full bg-green-700" />
          <div>
            <h2 className="text-sm font-bold text-slate-900 sm:text-base">
              Tracking Kepatuhan Inspeksi Bulanan
            </h2>
            <p className="text-[11px] text-slate-500 sm:text-xs">
              Alat bulanan dicek per bulan • Alat semesteran otomatis mengikuti periode{' '}
              <strong>{report.semesterLabel}</strong>
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="w-36">
            <CustomSelect
              value={selectedMonth}
              options={monthOptions}
              onChange={(val) => {
                setSelectedMonth(val)
                setVisibleCount(18)
              }}
              shape="pill"
              align="right"
              ariaLabel="Pilih bulan tracking"
              buttonClassName="min-h-9 text-xs sm:text-sm"
            />
          </div>
          <div className="w-24">
            <CustomSelect
              value={selectedYear}
              options={yearOptions}
              onChange={(val) => {
                setSelectedYear(val)
                setVisibleCount(18)
              }}
              shape="pill"
              align="right"
              ariaLabel="Pilih tahun tracking"
              buttonClassName="min-h-9 text-xs sm:text-sm"
            />
          </div>
          <button
            type="button"
            disabled={exporting || filteredItems.length === 0}
            onClick={handleExport}
            className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800 transition hover:bg-emerald-100 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {exporting ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Download className="h-3.5 w-3.5" />
            )}
            <span>Export Daftar</span>
          </button>
        </div>
      </div>

      {/* Banner Notifikasi Otomatis */}
      {summary.total > 0 && summary.unchecked > 0 ? (
        <div className="flex flex-col gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-3 text-amber-900 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-2.5 text-xs sm:text-sm">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
            <div>
              <p className="font-bold">
                {summary.unchecked} alat belum diinspeksi pada {report.monthLabel}
              </p>
              <p className="mt-0.5 text-[11px] text-amber-800 sm:text-xs">
                Rincian: <strong>{summary.monthlyUnchecked}</strong> alat bulanan
                {summary.semesterTotal > 0 && (
                  <>
                    {' '}• <strong>{summary.semesterUnchecked}</strong> alat semesteran (target{' '}
                    {report.semesterLabel})
                  </>
                )}
              </p>
            </div>
          </div>
          {statusTab !== 'belum' && (
            <button
              type="button"
              onClick={() => {
                setStatusTab('belum')
                setVisibleCount(18)
              }}
              className="shrink-0 self-start rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-amber-700 sm:self-auto"
            >
              Lihat Belum Dicek
            </button>
          )}
        </div>
      ) : summary.total > 0 ? (
        <div className="flex items-center gap-2 rounded-xl border border-green-200 bg-green-50 px-3.5 py-2.5 text-xs font-semibold text-green-800 sm:text-sm">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-green-700" />
          <span>
            Semua {summary.total} alat sudah diinspeksi pada periode {report.monthLabel}!
          </span>
        </div>
      ) : null}

      {/* 4 Ringkasan Kepatuhan */}
      <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
            Total Alat Aktif
          </p>
          <p className="mt-1 text-xl font-bold tabular-nums text-slate-900">
            <AnimatedNumber value={summary.total} />
          </p>
        </div>

        <div className="rounded-xl border border-green-200 bg-green-50/70 px-3.5 py-2.5">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-green-800">
            Sudah Dicek
          </p>
          <p className="mt-1 text-xl font-bold tabular-nums text-green-800">
            <AnimatedNumber value={summary.checked} />
            <span className="ml-1.5 text-[11px] font-semibold text-green-700">
              (<AnimatedNumber value={summary.laik} /> Laik •{' '}
              <AnimatedNumber value={summary.perlu} /> Temuan)
            </span>
          </p>
        </div>

        <div className="rounded-xl border border-amber-200 bg-amber-50/70 px-3.5 py-2.5">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-amber-800">
            Belum Dicek
          </p>
          <p className="mt-1 text-xl font-bold tabular-nums text-amber-900">
            <AnimatedNumber value={summary.unchecked} />
          </p>
        </div>

        <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 px-3.5 py-2.5">
          <div className="flex items-center justify-between">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-emerald-800">
              Kepatuhan
            </p>
            <span className="text-sm font-bold tabular-nums text-emerald-900">
              <AnimatedNumber value={summary.compliancePct} suffix="%" />
            </span>
          </div>
          <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-emerald-200/70">
            <div
              className="h-full rounded-full bg-emerald-600 transition-all duration-700 ease-out"
              style={{ width: `${summary.compliancePct}%` }}
            />
          </div>
        </div>
      </div>

      {/* Filter Bar Daftar Alat */}
      <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-1.5">
          {[
            {
              key: 'belum',
              label: `Belum Dicek (${summary.unchecked})`,
              activeCls: 'bg-amber-600 text-white border-amber-600',
            },
            {
              key: 'sudah',
              label: `Sudah Dicek (${summary.checked})`,
              activeCls: 'bg-green-700 text-white border-green-700',
            },
            {
              key: 'semua',
              label: `Semua (${summary.total})`,
              activeCls: 'bg-slate-800 text-white border-slate-800',
            },
          ].map((tab) => {
            const active = statusTab === tab.key
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => {
                  setStatusTab(tab.key)
                  setVisibleCount(18)
                }}
                className={`rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
                  active
                    ? tab.activeCls
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                }`}
              >
                {tab.label}
              </button>
            )
          })}
        </div>

        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <div className="w-full sm:w-56">
            <CustomSelect
              value={selectedKategori}
              options={categoryOptions}
              onChange={(val) => {
                setSelectedKategori(val)
                setVisibleCount(18)
              }}
              shape="pill"
              align="right"
              ariaLabel="Filter kategori tracking"
              buttonClassName="min-h-9 text-xs"
            />
          </div>
          <div className="relative w-full sm:w-52">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchText}
              onChange={(e) => {
                setSearchText(e.target.value)
                setVisibleCount(18)
              }}
              placeholder="Cari kode / lokasi..."
              className="min-h-9 w-full rounded-xl border border-slate-200 bg-slate-50/70 py-1.5 pl-8 pr-3 text-xs text-slate-800 placeholder:text-slate-400 focus:border-green-500 focus:bg-white focus:outline-none"
            />
          </div>
        </div>
      </div>

      {/* Grid Kartu Alat */}
      {filteredItems.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-200 px-4 py-8 text-center text-xs text-slate-500 sm:text-sm">
          {statusTab === 'belum' && summary.unchecked === 0
            ? `Tidak ada tunggakan inspeksi untuk ${report.monthLabel}.`
            : 'Tidak ada alat yang cocok dengan filter saat ini.'}
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {displayedItems.map((it) => {
              const isLaik = it.checked && String(it.statusInPeriod).toLowerCase() === 'laik'
              const badgeClass = !it.checked
                ? 'bg-amber-100 text-amber-900 border-amber-200'
                : isLaik
                  ? 'bg-green-100 text-green-800 border-green-200'
                  : 'bg-red-100 text-red-700 border-red-200'

              return (
                <div
                  key={it.assetId}
                  className={`flex flex-col justify-between rounded-xl border p-3 transition hover:shadow-xs ${
                    !it.checked
                      ? 'border-amber-200/80 bg-amber-50/35'
                      : isLaik
                        ? 'border-green-200/70 bg-green-50/25'
                        : 'border-red-200/80 bg-red-50/30'
                  }`}
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate text-xs font-bold text-slate-900 sm:text-sm">
                          {it.kode}
                        </p>
                        <p className="truncate text-[11px] font-medium text-slate-600">
                          {getKatLabel(it.kategori)}
                        </p>
                      </div>
                      <span
                        className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-bold ${badgeClass}`}
                      >
                        {!it.checked ? 'Belum Dicek' : it.statusInPeriod}
                      </span>
                    </div>

                    <p className="mt-1.5 truncate text-xs text-slate-700">{it.nama}</p>
                    <p className="truncate text-[11px] text-slate-500">{it.lokasi}</p>

                    {it.isSemester && (
                      <span className="mt-1.5 inline-flex items-center gap-1 rounded-full bg-white px-2 py-0.5 text-[10px] font-semibold text-amber-800 ring-1 ring-inset ring-amber-200">
                        <CalendarClock className="h-3 w-3" />
                        {it.frekuensiLabel} • {it.periodLabel}
                      </span>
                    )}
                  </div>

                  <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-slate-200/60 pt-2">
                    <span className="inline-flex min-w-0 items-center gap-1 truncate text-[11px] text-slate-500">
                      <Clock className="h-3 w-3 shrink-0" />
                      {it.checked ? (
                        <span className="truncate">
                          {formatTanggalID(it.checkedDate)}
                          {it.inspectorName ? ` • ${it.inspectorName}` : ''}
                        </span>
                      ) : it.lastCheckedEver ? (
                        <span className="truncate">
                          Terakhir: {formatTanggalID(it.lastCheckedEver)}
                        </span>
                      ) : (
                        <span>Belum pernah dicek</span>
                      )}
                    </span>

                    <Link
                      to={`/alat/${encodeURIComponent(it.kode)}`}
                      className="inline-flex shrink-0 items-center gap-1 text-[11px] font-bold text-green-800 hover:underline"
                    >
                      {it.checked ? 'Riwayat' : 'Inspeksi'}
                      <ExternalLink className="h-3 w-3" />
                    </Link>
                  </div>
                </div>
              )
            })}
          </div>

          {filteredItems.length > visibleCount && (
            <div className="pt-1 text-center">
              <button
                type="button"
                onClick={() => setVisibleCount((prev) => prev + 18)}
                className="rounded-xl border border-green-200 bg-white px-4 py-1.5 text-xs font-semibold text-green-800 transition hover:bg-green-50"
              >
                Tampilkan lebih banyak (sisa {filteredItems.length - visibleCount})
              </button>
            </div>
          )}
        </>
      )}

      {summary.excludedCount > 0 && (
        <p className="text-[11px] text-slate-400">
          {summary.excludedCount} alat berstatus nonaktif/dihapus tidak dihitung dalam target inspeksi.
        </p>
      )}
    </section>
  )
}