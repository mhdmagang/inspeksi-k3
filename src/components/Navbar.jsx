import { Link, useLocation, useNavigate } from 'react-router-dom'
import { LogOut } from 'lucide-react'
import { supabase } from '../lib/supabase'

export default function Navbar({ session }) {
  const location = useLocation()
  const navigate = useNavigate()

  const navClass = (path) =>
    `rounded-lg px-3 py-1.5 text-sm font-medium transition ${
      location.pathname.startsWith(path)
        ? 'bg-green-700 text-white'
        : 'text-slate-700 hover:bg-green-50 hover:text-green-800'
    }`

  async function handleLogout() {
    await supabase.auth.signOut()
    navigate('/form')
  }

  return (
    <header className="sticky top-0 z-30 border-b-2 border-green-600 bg-white/95 backdrop-blur print:hidden">
      <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3">
        <Link to="/form" className="flex items-center gap-2 font-bold text-slate-900">
          <img src="/logo-clariant.jpeg" alt="Clariant" className="h-7 w-auto object-contain sm:h-8" />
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