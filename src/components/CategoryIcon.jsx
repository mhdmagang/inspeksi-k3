import {
  Activity,
  AlertTriangle,
  Ambulance,
  Beaker,
  Bell,
  Box,
  ClipboardCheck,
  DoorOpen,
  Droplets,
  Eye,
  Flame,
  Gauge,
  HeartPulse,
  Layers,
  LifeBuoy,
  Lightbulb,
  Package,
  Radio,
  ShieldCheck,
  ShowerHead,
  Target,
  Wind,
  Wrench,
  Zap,
} from 'lucide-react'

export const CATEGORY_ICON_MAP = {
  Flame,
  Droplets,
  HeartPulse,
  DoorOpen,
  Target,
  Gauge,
  Layers,
  Beaker,
  Ambulance,
  ShowerHead,
  Lightbulb,
  Eye,
  ShieldCheck,
  Wrench,
  Zap,
  Wind,
  Package,
  Bell,
  Radio,
  Activity,
  Box,
  LifeBuoy,
  AlertTriangle,
  ClipboardCheck,
}

export const CATEGORY_ICON_OPTIONS = Object.keys(CATEGORY_ICON_MAP)

export const CATEGORY_COLOR_OPTIONS = [
  { label: 'Merah', value: 'text-red-600 bg-red-50' },
  { label: 'Oranye', value: 'text-orange-600 bg-orange-50' },
  { label: 'Kuning Tua', value: 'text-amber-700 bg-amber-50' },
  { label: 'Kuning', value: 'text-yellow-600 bg-yellow-50' },
  { label: 'Hijau', value: 'text-green-700 bg-green-50' },
  { label: 'Emerald', value: 'text-emerald-700 bg-emerald-50' },
  { label: 'Teal', value: 'text-teal-700 bg-teal-50' },
  { label: 'Cyan', value: 'text-cyan-700 bg-cyan-50' },
  { label: 'Biru Langit', value: 'text-sky-700 bg-sky-50' },
  { label: 'Biru', value: 'text-blue-600 bg-blue-50' },
  { label: 'Indigo', value: 'text-indigo-600 bg-indigo-50' },
  { label: 'Rose', value: 'text-rose-600 bg-rose-50' },
  { label: 'Abu-abu', value: 'text-slate-700 bg-slate-100' },
]

export default function CategoryIcon({ name, className = 'h-5 w-5' }) {
  const Icon = CATEGORY_ICON_MAP[name] || ShieldCheck
  return <Icon className={className} />
}