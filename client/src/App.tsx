import { useEffect } from 'react'
import type { ReactNode } from 'react'
import { Navigate, Route, Routes, useLocation } from 'react-router-dom'
import Layout from './components/Layout'
import { useAuth } from './context/AuthContext'
import {
  AboutPage,
  ActivityGamesPage,
  AccountStatusPage,
  AdminPage,
  ContactPage,
  CartPage,
  DashboardPage,
  FavoritesPage,
  GameDetailsPage,
  HistoryPage,
  HomePage,
  LibraryPage,
  LoginPage,
  NotFoundPage,
  RegisterPage,
  StorePage,
  TeamPage,
} from './pages'

function ProtectedRoute({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth()
  const location = useLocation()
  if (loading) return <div className="page-state"><span className="spinner" />A verificar a sessão…</div>
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname }} />
  return children
}

function AdminRoute() {
  const { user } = useAuth()
  if (user?.role !== 'admin') {
    return (
      <section className="page-container page-section">
        <div className="feedback-card feedback-error">
          <div><strong>Acesso reservado</strong><p>A tua conta não tem permissões de administração.</p></div>
        </div>
      </section>
    )
  }
  return <AdminPage />
}

function App() {
  const { error: authError } = useAuth()

  useEffect(() => {
    document.documentElement.lang = 'pt-AO'
  }, [])

  return (
    <>
      {authError && (
        <div className="global-notice" role="alert">
          Não foi possível verificar a sessão: {authError}. Algumas funções podem estar indisponíveis.
        </div>
      )}
      <Routes>
        <Route element={<Layout />}>
          <Route index element={<HomePage />} />
          <Route path="store" element={<StorePage />} />
          <Route path="store/games/:slug" element={<GameDetailsPage />} />
          <Route path="library/games/:slug" element={<ProtectedRoute><GameDetailsPage /></ProtectedRoute>} />
          <Route path="games/:slug" element={<GameDetailsPage />} />
          <Route path="login" element={<LoginPage />} />
          <Route path="register" element={<RegisterPage />} />
          <Route path="account-status" element={<AccountStatusPage />} />
          <Route path="dashboard" element={<DashboardPage />} />
          <Route path="activity/:type" element={<ProtectedRoute><ActivityGamesPage /></ProtectedRoute>} />
          <Route path="library" element={<ProtectedRoute><LibraryPage /></ProtectedRoute>} />
          <Route path="cart" element={<ProtectedRoute><CartPage /></ProtectedRoute>} />
          <Route path="favorites" element={<ProtectedRoute><FavoritesPage /></ProtectedRoute>} />
          <Route path="admin" element={<ProtectedRoute><AdminRoute /></ProtectedRoute>} />
          <Route path="about" element={<AboutPage />} />
          <Route path="history" element={<HistoryPage />} />
          <Route path="team" element={<TeamPage />} />
          <Route path="contact" element={<ContactPage />} />
          <Route path="404" element={<NotFoundPage />} />
          <Route path="home.html" element={<Navigate to="/" replace />} />
          <Route path="buygames.html" element={<Navigate to="/store" replace />} />
          <Route path="cadastro.html" element={<Navigate to="/register" replace />} />
          <Route path="login.html" element={<Navigate to="/login" replace />} />
          <Route path="dashboard.html" element={<Navigate to="/dashboard" replace />} />
          <Route path="sobre.html" element={<Navigate to="/about" replace />} />
          <Route path="historia.html" element={<Navigate to="/history" replace />} />
          <Route path="galeria.html" element={<Navigate to="/team" replace />} />
          <Route path="contactos.html" element={<Navigate to="/contact" replace />} />
          <Route path="tabelas.html" element={<Navigate to="/store" replace />} />
          <Route path="buygames" element={<Navigate to="/store" replace />} />
          <Route path="cadastro" element={<Navigate to="/register" replace />} />
          <Route path="sobre" element={<Navigate to="/about" replace />} />
          <Route path="historia" element={<Navigate to="/history" replace />} />
          <Route path="galeria" element={<Navigate to="/team" replace />} />
          <Route path="contactos" element={<Navigate to="/contact" replace />} />
          <Route path="tabelas" element={<Navigate to="/store" replace />} />
          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Routes>
    </>
  )
}

export default App
