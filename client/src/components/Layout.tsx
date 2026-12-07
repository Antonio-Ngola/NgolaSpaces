import { useState } from 'react'
import { Gamepad2, Heart, LibraryBig, LogOut, Menu, ShoppingCart, X } from 'lucide-react'
import { FaDiscord, FaTelegram, FaWhatsapp } from 'react-icons/fa6'
import type { IconType } from 'react-icons'
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'

const communityChannels: { name: string; path: string; Icon: IconType }[] = [
  { name: 'Discord', path: '/community/discord', Icon: FaDiscord },
  { name: 'WhatsApp', path: '/community/whatsapp', Icon: FaWhatsapp },
  { name: 'Telegram', path: '/community/telegram', Icon: FaTelegram },
]

const publicLinks = [
  { to: '/store', label: 'Explorar jogos' },
  { to: '/about', label: 'Sobre' },
  { to: '/history', label: 'História' },
  { to: '/team', label: 'Equipa' },
  { to: '/contact', label: 'Contacto' },
]

export default function Layout() {
  const { user, logout } = useAuth()
  const [menuOpen, setMenuOpen] = useState(false)
  const [logoutError, setLogoutError] = useState('')
  const navigate = useNavigate()

  async function handleLogout() {
    setLogoutError('')
    try {
      await logout()
      setMenuOpen(false)
      navigate('/')
    } catch (cause) {
      setLogoutError(cause instanceof Error ? cause.message : 'Não foi possível terminar sessão.')
    }
  }

  return (
    <div className="app-shell">
      <a className="skip-link" href="#main-content">Saltar para o conteúdo</a>
      <header className="site-header">
        <div className="header-inner">
          <Link className="brand" to="/" aria-label="NgolaSpaces — página inicial" onClick={() => setMenuOpen(false)}>
            <span className="brand-mark"><Gamepad2 size={22} strokeWidth={2.2} /></span>
            <span>Ngola<span className="brand-accent">Spaces</span></span>
          </Link>

          <button
            className="menu-toggle"
            type="button"
            aria-label={menuOpen ? 'Fechar menu' : 'Abrir menu'}
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen((open) => !open)}
          >
            {menuOpen ? <X size={21} /> : <Menu size={21} />}
          </button>

          <nav className={`main-nav${menuOpen ? ' is-open' : ''}`} aria-label="Navegação principal">
            {publicLinks.map((link) => (
              <NavLink key={link.to} to={link.to} onClick={() => setMenuOpen(false)}>
                {link.label}
              </NavLink>
            ))}
            {user ? (
              <>
                <NavLink className="nav-library" to="/library" onClick={() => setMenuOpen(false)}>
                  <LibraryBig size={16} /> Biblioteca
                </NavLink>
                <NavLink to="/favorites" onClick={() => setMenuOpen(false)}><Heart size={16} /> Favoritos</NavLink>
                <NavLink to="/cart" onClick={() => setMenuOpen(false)}><ShoppingCart size={16} /> Carrinho</NavLink>
                {user.role === 'admin' && <NavLink to="/admin" onClick={() => setMenuOpen(false)}>Administração</NavLink>}
                <Link className="nav-profile" to="/dashboard" onClick={() => setMenuOpen(false)}>
                  {user.avatarUrl
                    ? <img src={user.avatarUrl} alt="" />
                    : <span aria-hidden="true">{user.name.slice(0, 1).toUpperCase()}</span>}
                  <span>{user.username}</span>
                </Link>
                <button className="nav-logout" type="button" onClick={handleLogout} aria-label="Terminar sessão">
                  <LogOut size={17} />
                </button>
              </>
            ) : (
              <div className="nav-auth">
                <NavLink className="nav-login" to="/login" onClick={() => setMenuOpen(false)}>Entrar</NavLink>
                <Link className="button button-small button-accent" to="/register" onClick={() => setMenuOpen(false)}>
                  Criar conta
                </Link>
              </div>
            )}
          </nav>
        </div>
      </header>

      {logoutError && <p className="global-notice" role="alert">{logoutError}</p>}
      <main id="main-content" className="main-content">
        <Outlet />
      </main>

      <footer className="site-footer">
        <div className="footer-inner">
          <Link className="brand footer-brand" to="/">
            <span className="brand-mark"><Gamepad2 size={20} /></span>
            <span>Ngola<span className="brand-accent">Spaces</span></span>
          </Link>
          <p>Jogos, comunidade e novas aventuras.</p>
          <div className="footer-links">
            <Link to="/store">Catálogo</Link>
            <Link to="/about">Sobre</Link>
            <Link to="/contact">Contacto</Link>
          </div>
          <nav className="footer-community" aria-label="Comunidade NgolaSpaces">
            <span className="footer-community-title">Comunidade</span>
            <div className="footer-community-links">
              {communityChannels.map(({ name, path, Icon }) => (
                <Link className="community-channel" to={path} key={name} aria-label={`${name} — comunidade`}>
                  <Icon aria-hidden="true" /><span>{name}</span>
                </Link>
              ))}
            </div>
          </nav>
          <span className="copyright">© {new Date().getFullYear()} NgolaSpaces</span>
        </div>
      </footer>
    </div>
  )
}
