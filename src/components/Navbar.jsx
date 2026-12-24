import { Link, useLocation, useNavigate } from 'react-router-dom'
import { BarChart3, ClipboardList, LogIn, LogOut, ShieldCheck } from 'lucide-react'
import { supabase } from '../lib/supabase'

export default function Navbar({ session }) {
  const location = useLocation()
  const navigate = useNavigate()

  const navClass = (path) => {
    const active = location.pathname.startsWith(path)
    return `inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-semibold transition-all duration-200 ease-out active:scale-95 sm:px-3.5 sm:py-2 sm:text-sm ${
      active
        ? 'bg-gradient-to-r from-green-700 to-green-800 text-white shadow-sm shadow-green-900/20'
        : 'text-slate-600 hover:bg-green-50 hover:text-green-800'
    }`
  }

  async function handleLogout() {
    await supabase.auth.signOut()
    navigate('/form')
  }

  return (
    <header className="sticky top-0 z-30 border-b border-green-100/90 bg-white/90 shadow-xs backdrop-blur-sm print:hidden">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-2 px-3 py-2.5 sm:px-4 sm:py-3">
        <Link to="/form" className="flex shrink-0 items-center gap-2 transition hover:opacity-90">
          <img
            src="/logo-clariant.jpeg"
            alt="Clariant"
            className="h-6 w-auto object-contain sm:h-8"
          />
        </Link>

        <nav className="flex items-center gap-1 sm:gap-1.5">
          <div className="flex items-center gap-0.5 rounded-2xl border border-green-100 bg-white/90 p-1 shadow-xs sm:gap-1">
            <Link to="/form" className={navClass('/form')}>
              <ClipboardList className="h-3.5 w-3.5 shrink-0 sm:h-4 sm:w-4" />
              <span>Form</span>
            </Link>

            {!session ? (
              <Link to="/login" className={navClass('/login')}>
                <LogIn className="h-3.5 w-3.5 shrink-0 sm:h-4 sm:w-4" />
                <span className="sm:hidden">Admin</span>
                <span className="hidden sm:inline">Masuk Admin</span>
              </Link>
            ) : (
              <>
                <Link to="/dashboard" className={navClass('/dashboard')}>
                  <BarChart3 className="h-3.5 w-3.5 shrink-0 sm:h-4 sm:w-4" />
                  <span>Dashboard</span>
                </Link>
                <Link to="/admin" className={navClass('/admin')}>
                  <ShieldCheck className="h-3.5 w-3.5 shrink-0 sm:h-4 sm:w-4" />
                  <span className="sm:hidden">Admin</span>
                  <span className="hidden sm:inline">Panel Admin</span>
                </Link>
              </>
            )}
          </div>

          {session && (
            <button
              type="button"
              onClick={handleLogout}
              title="Keluar"
              aria-label="Keluar"
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 transition-all duration-200 hover:border-red-200 hover:bg-red-50 hover:text-red-600 active:scale-95 sm:h-10 sm:w-10"
            >
              <LogOut className="h-4 w-4" />
            </button>
          )}
        </nav>
      </div>
    </header>
  )
}