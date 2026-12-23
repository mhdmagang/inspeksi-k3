import { Link, useLocation, useNavigate } from 'react-router-dom'
import { ShieldCheck, LogOut } from 'lucide-react'
import { supabase } from '../lib/supabase'

export default function Navbar({ session }) {
  const location = useLocation()
  const navigate = useNavigate()

  const navClass = (path) =>
    `rounded-lg px-3 py-1.5 text-sm font-medium transition ${
      location.pathname.startsWith(path)
        ? 'bg-emerald-600 text-white'
        : 'text-slate-700 hover:bg-slate-100'
    }`

  async function handleLogout() {
    await supabase.auth.signOut()
    navigate('/form')
  }

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur print:hidden">
      <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3">
        <Link to="/form" className="flex items-center gap-2 font-bold text-slate-900">
          <ShieldCheck className="h-6 w-6 text-emerald-600" />
          <span>Inspeksi K3</span>
        </Link>

        <nav className="flex items-center gap-1.5 sm:gap-2">
          <Link to="/form" className={navClass('/form')}>
            Form
          </Link>

          {!session ? (
            <Link to="/login" className={navClass('/login')}>
              Masuk Admin
            </Link>
          ) : (
            <>
              <Link to="/dashboard" className={navClass('/dashboard')}>
                Dashboard
              </Link>
              <Link to="/admin" className={navClass('/admin')}>
                Panel Admin
              </Link>
              <button
                onClick={handleLogout}
                title="Keluar"
                className="ml-1 inline-flex items-center rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-red-50 hover:text-red-600"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </>
          )}
        </nav>
      </div>
    </header>
  )
}