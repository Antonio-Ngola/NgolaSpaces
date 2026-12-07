import { ArrowRight, Gamepad2 } from 'lucide-react'
import { FaDiscord, FaFacebookF, FaGoogle } from 'react-icons/fa6'
import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import PasswordInput from '../components/PasswordInput'
import { useAuth } from '../context/AuthContext'
import { ApiError, api } from '../services/api'
import type { Game } from '../types'

const socialProviders = [
  { id: 'google', label: 'Google', Icon: FaGoogle },
  { id: 'facebook', label: 'Facebook', Icon: FaFacebookF },
  { id: 'discord', label: 'Discord', Icon: FaDiscord },
] as const

const oauthErrorMessages: Record<string, string> = {
  'account-exists': 'Já existe uma conta com este email. Entra pela conta existente; não associamos contas automaticamente.',
  'email-missing': 'O provedor não partilhou um email válido. Verifica as permissões e tenta novamente.',
  'email-unverified': 'Confirma o email na tua conta do provedor e tenta novamente.',
  'not-configured': 'Este login social ainda não está configurado.',
  cancelled: 'O login social foi cancelado.',
  'invalid-state': 'Não foi possível validar o pedido de login. Tenta novamente.',
  failed: 'Não foi possível concluir o login social. Tenta novamente.',
}

function getOAuthError(search: string) {
  const code = new URLSearchParams(search).get('oauthError')
  return code ? oauthErrorMessages[code] ?? oauthErrorMessages.failed : ''
}

function AuthPage({ mode }: { mode: 'login' | 'register' }) {
  const isRegister = mode === 'register'
  const { login, register, user } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [username, setUsername] = useState('')
  const [email, setEmail] = useState(typeof location.state?.email === 'string' ? location.state.email : '')
  const [password, setPassword] = useState('')
  const [error, setError] = useState(() => getOAuthError(location.search))
  const [busy, setBusy] = useState(false)
  const [showcaseGames, setShowcaseGames] = useState<Game[]>([])
  const [showcaseError, setShowcaseError] = useState(false)
  const [oauthProviders, setOAuthProviders] = useState<{ google: boolean; facebook: boolean; discord: boolean } | null>(null)
  const [oauthStatusError, setOAuthStatusError] = useState('')
  const registrationComplete = location.state?.registered === true

  useEffect(() => {
    const controller = new AbortController()
    api.games(controller.signal)
      .then(({ games }) => setShowcaseGames(games.slice(0, 6)))
      .catch((cause: unknown) => {
        if (cause instanceof DOMException && cause.name === 'AbortError') return
        setShowcaseError(true)
      })
    api.oauthProviders(controller.signal)
      .then(({ providers }) => setOAuthProviders(providers))
      .catch((cause: unknown) => {
        if (cause instanceof DOMException && cause.name === 'AbortError') return
        setOAuthStatusError('Não foi possível verificar a configuração dos logins sociais.')
      })
    return () => controller.abort()
  }, [])

  useEffect(() => {
    const oauthError = getOAuthError(location.search)
    if (oauthError) setError(oauthError)
  }, [location.search])

  if (!isRegister && user) {
    return <section className="page-container auth-wrap"><div className="auth-card"><h1>Já tens sessão iniciada.</h1><Link className="button button-accent" to="/dashboard">Abrir painel</Link></div></section>
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    setBusy(true)
    try {
      if (isRegister) {
        await register({ username, email, password })
        navigate('/login', { replace: true, state: { registered: true, email } })
      } else {
        await login(email, password)
        const from = typeof location.state?.from === 'string' ? location.state.from : '/dashboard'
        navigate(from, { replace: true })
      }
    } catch (cause) {
      if (cause instanceof ApiError && cause.code === 'ACCOUNT_DEACTIVATED') {
        navigate('/dashboard', { replace: true, state: { reactivation: true } })
        return
      }
      if (cause instanceof ApiError && cause.code === 'ACCOUNT_PERMANENTLY_DELETED') {
        navigate('/account-status', {
          replace: true,
          state: { deleted: true },
        })
        return
      }
      setError(cause instanceof Error ? cause.message : 'Não foi possível concluir o pedido.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="auth-screen">
      <div className="auth-backdrop" aria-hidden="true">
        <div className="auth-backdrop-grid" />
        <span className="auth-backdrop-orbit auth-backdrop-orbit-one" />
        <span className="auth-backdrop-orbit auth-backdrop-orbit-two" />
        {showcaseGames.map((game, index) => (
          <article className={`auth-backdrop-card auth-backdrop-card-${index + 1}`} key={game.id}>
            {game.coverUrl
              ? <img src={game.coverUrl} alt="" />
              : <div className={`auth-backdrop-art auth-backdrop-art-${index % 4}`}><span>{game.platform}</span><strong>{game.title}</strong></div>}
            <span className="auth-backdrop-label">{game.title}</span>
          </article>
        ))}
      </div>
      {showcaseError && <p className="auth-backdrop-error" role="status">As capas do catálogo não puderam ser carregadas.</p>}
      <div className="page-container auth-wrap">
        <div className="auth-aside">
          <span className="auth-aside-mark"><Gamepad2 size={30} /></span>
          <span className="eyebrow">{isRegister ? 'ENTRA NA COMUNIDADE' : 'BEM-VINDO DE VOLTA'}</span>
          <h1>{isRegister ? 'A tua próxima aventura começa aqui.' : 'Continua de onde a aventura parou.'}</h1>
          <p>A tua conta guarda a biblioteca e acompanha os jogos disponíveis na NgolaSpaces.</p>
        </div>
        <div className="auth-card">
          <span className="eyebrow">{isRegister ? 'CRIAR CONTA' : 'INICIAR SESSÃO'}</span>
          <h2>{isRegister ? 'Junta-te à NgolaSpaces' : 'Olá novamente'}</h2>
          {registrationComplete && <div className="inline-success" role="status">Conta criada. Já podes iniciar sessão.</div>}
          {error && <div className="form-error" role="alert">{error}</div>}
          <form className="form-stack" onSubmit={handleSubmit}>
            {isRegister && (
              <label className="form-field">Nome de utilizador
                <input autoComplete="username" value={username} onChange={(event) => setUsername(event.target.value)} required minLength={2} maxLength={32} />
              </label>
            )}
            <label className="form-field">E-mail
              <input type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} required />
            </label>
            <label className="form-field">Senha
              <PasswordInput autoComplete={isRegister ? 'new-password' : 'current-password'} value={password} onChange={(event) => setPassword(event.target.value)} required minLength={isRegister ? 8 : undefined} maxLength={128} />
              {isRegister && <small>Usa pelo menos 8 caracteres.</small>}
            </label>
            <button className="button button-accent button-full" type="submit" disabled={busy}>
              {busy ? 'A processar…' : isRegister ? 'Criar conta' : 'Entrar'}
              {!busy && <ArrowRight size={17} />}
            </button>
          </form>
          <div className="auth-social">
            <div className="auth-divider"><span>{isRegister ? 'ou cria conta com' : 'ou entra com'}</span></div>
            <div className="auth-social-buttons">
              {socialProviders.map(({ id, label, Icon }) => (
                <a className="auth-social-button" href={`/api/auth/${id}`} key={id} aria-label={`Continuar com ${label}`}>
                  <Icon aria-hidden="true" />
                  <span>{label}</span>
                </a>
              ))}
            </div>
            <p className="auth-social-note">
              {oauthStatusError || (oauthProviders
                ? 'Se um provedor ainda não estiver configurado, vais regressar com uma mensagem.'
                : 'A verificar a configuração dos logins sociais…')}
            </p>
          </div>
          <p className="auth-switch">
            {isRegister ? 'Já tens uma conta?' : 'Ainda não tens conta?'}{' '}
            <Link to={isRegister ? '/login' : '/register'}>{isRegister ? 'Inicia sessão' : 'Criar conta'}</Link>
          </p>
        </div>
      </div>
    </section>
  )
}

export function LoginPage() {
  return <AuthPage mode="login" />
}

export function RegisterPage() {
  return <AuthPage mode="register" />
}
