import { Navigate } from 'react-router-dom'

export default function ProtectedRoute({ session, loading, children }) {
  if (loading) {
    return <p className="p-8 text-center text-sm text-slate-500">Memeriksa sesi login...</p>
  }
  if (!session) {
    return <Navigate to="/login" replace />
  }
  return children
}