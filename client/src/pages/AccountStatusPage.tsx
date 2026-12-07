import { ArrowRight, CheckCircle2, Mail, MessageCircle, ShieldCheck, Smartphone } from 'lucide-react'
import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { ApiError, api, type AccountCodeChannel } from '../services/api'
import { useAuth } from '../context/AuthContext'
import { ErrorState, LoadingState } from '../components/Feedback'

interface AccountStatusOptions {
  expiresAt: string
  channels: { channel: AccountCodeChannel; destination: string }[]
}

const channelLabels: Record<AccountCodeChannel, string> = {
  email: 'E-mail',
  sms: 'Mensagem de texto (SMS)',
  whatsapp: 'WhatsApp',
}

export default function AccountStatusPage() {
  const { updateUser } = useAuth()
  const location = useLocation()
  const navigate = useNavigate()
  const routeState = location.state as { deactivated?: boolean; deleted?: boolean; expiresAt?: string } | null
  const [options, setOptions] = useState<AccountStatusOptions | null>(null)
  const [selectedChannel, setSelectedChannel] = useState<AccountCodeChannel | ''>('')
  const [code, setCode] = useState('')
  const [codeSentTo, setCodeSentTo] = useState('')
  const [requiresLogin, setRequiresLogin] = useState(false)
  const [permanentlyDeleted, setPermanentlyDeleted] = useState(Boolean(routeState?.deleted))
  const [reactivated, setReactivated] = useState(false)
  const [redirectCountdown, setRedirectCountdown] = useState(5)
  const [loading, setLoading] = useState(!routeState?.deactivated && !routeState?.deleted)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')

  useEffect(() => {
    if (!reactivated) return
    setRedirectCountdown(5)
    const countdown = window.setInterval(() => setRedirectCountdown((current) => Math.max(0, current - 1)), 1000)
    const redirect = window.setTimeout(() => navigate('/store#store-highlights', { replace: true }), 5000)
    return () => {
      window.clearInterval(countdown)
      window.clearTimeout(redirect)
    }
  }, [reactivated, navigate])

  useEffect(() => {
    if (routeState?.deactivated || routeState?.deleted) return
    const controller = new AbortController()
    api.reactivationOptions(controller.signal)
      .then((result) => {
        setOptions(result)
        setSelectedChannel(result.channels[0]?.channel ?? '')
      })
      .catch((cause: unknown) => {
        if (cause instanceof DOMException && cause.name === 'AbortError') return
        if (cause instanceof ApiError && cause.code === 'ACCOUNT_PERMANENTLY_DELETED') {
          setPermanentlyDeleted(true)
        } else if (cause instanceof ApiError && cause.status === 401) {
          setRequiresLogin(true)
        } else {
          setError(cause instanceof Error ? cause.message : 'Não foi possível carregar o estado da conta.')
        }
      })
      .finally(() => setLoading(false))
    return () => controller.abort()
  }, [routeState?.deactivated, routeState?.deleted])

  async function handleRequestCode() {
    if (!selectedChannel) return
    setError('')
    setMessage('')
    setBusy(true)
    try {
      const result = await api.requestReactivationCode(selectedChannel)
      setCodeSentTo(result.destination)
      setMessage(`Enviámos um código para ${result.destination}. O código é válido por 10 minutos.`)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Não foi possível enviar o código.')
    } finally {
      setBusy(false)
    }
  }

  async function handleReactivate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    setBusy(true)
    try {
      const result = await api.reactivateAccount(code.trim())
      updateUser(result.user)
      setReactivated(true)
    } catch (cause) {
      if (cause instanceof ApiError && cause.code === 'ACCOUNT_PERMANENTLY_DELETED') {
        setPermanentlyDeleted(true)
      } else {
        setError(cause instanceof Error ? cause.message : 'Não foi possível reactivar a conta.')
      }
    } finally {
      setBusy(false)
    }
  }

  if (loading) {
    return <section className="page-container page-section"><LoadingState label="A verificar o estado da conta…" /></section>
  }

  if (reactivated) {
    return (
      <section className="page-container page-section">
        <div className="account-success-backdrop">
          <div className="account-success-dialog" role="dialog" aria-modal="true" aria-labelledby="account-success-title">
            <span className="account-success-icon"><CheckCircle2 size={30} /></span>
            <span className="eyebrow">ACESSO RESTAURADO</span>
            <h1 id="account-success-title">A tua conta foi reactivada.</h1>
            <p>Queres ver o teu perfil?</p>
            <button className="button button-accent" type="button" onClick={() => navigate('/dashboard', { replace: true })}>
              Ver o meu perfil <ArrowRight size={16} />
            </button>
            <small>A abrir Explorar jogos em {redirectCountdown} {redirectCountdown === 1 ? 'segundo' : 'segundos'}.</small>
            <div className="popup-progress" role="progressbar" aria-label="Tempo até abrir Explorar jogos" aria-valuemin={0} aria-valuemax={5} aria-valuenow={5 - redirectCountdown}>
              <span style={{ width: `${(redirectCountdown / 5) * 100}%` }} />
            </div>
          </div>
        </div>
      </section>
    )
  }

  if (permanentlyDeleted) {
    return (
      <section className="page-container page-section">
        <div className="account-status-card">
          <span className="stat-icon"><ShieldCheck size={22} /></span>
          <span className="eyebrow">CONTA ELIMINADA</span>
          <h1>Esta conta foi eliminada permanentemente.</h1>
          <p>O prazo de 30 dias terminou e os dados associados foram apagados. Não é possível restaurar a biblioteca, as compras ou os comentários.</p>
          <Link className="button button-accent" to="/register">Criar uma nova conta <ArrowRight size={16} /></Link>
        </div>
      </section>
    )
  }

  if (routeState?.deactivated || requiresLogin) {
    const expiresAt = routeState?.expiresAt
    return (
      <section className="page-container page-section">
        <div className="account-status-card">
          <span className="stat-icon"><ShieldCheck size={22} /></span>
          <span className="eyebrow">CONTA DESACTIVADA</span>
          <h1>A tua conta está temporariamente desactivada.</h1>
          <p>
            {expiresAt
              ? `Podes pedir a reactivação até ${new Date(expiresAt).toLocaleString('pt-AO')}. Depois dessa data, a conta e os dados serão eliminados permanentemente.`
              : 'Inicia sessão com a conta desactivada para receber um código de reactivação. A conta e os dados serão eliminados permanentemente após 30 dias.'}
          </p>
          <Link className="button button-accent" to="/login">Iniciar sessão <ArrowRight size={16} /></Link>
        </div>
      </section>
    )
  }

  return (
    <section className="page-container page-section">
      <div className="account-status-card">
        <span className="stat-icon"><ShieldCheck size={22} /></span>
        <span className="eyebrow">RECUPERAR ACESSO</span>
        <h1>Reactivar a conta</h1>
        <p>A conta está desactivada. Escolhe um canal para receber um código de segurança.</p>
        {error && <ErrorState message={error} />}
        {message && <div className="inline-success" role="status">{message}</div>}
        {!options?.channels.length && (
          <div className="feedback-card feedback-error">
            <div><strong>Nenhum canal de envio disponível</strong><p>O servidor ainda não tem um canal de códigos configurado ou não existe um telefone verificado.</p></div>
          </div>
        )}
        {options?.channels.length ? (
          <>
            <div className="account-channel-grid" role="radiogroup" aria-label="Escolhe o canal para receber o codigo">
              {options.channels.map((channel) => {
                const Icon = channel.channel === 'email' ? Mail : channel.channel === 'sms' ? Smartphone : MessageCircle
                return (
                  <button
                    className={`account-channel-card is-${channel.channel}${selectedChannel === channel.channel ? ' is-selected' : ''}`}
                    type="button"
                    role="radio"
                    aria-checked={selectedChannel === channel.channel}
                    key={channel.channel}
                    onClick={() => {
                      setSelectedChannel(channel.channel)
                      setCodeSentTo('')
                      setCode('')
                    }}
                  >
                    <Icon size={23} />
                    <strong>{channelLabels[channel.channel]}</strong>
                    <span>{channel.destination}</span>
                  </button>
                )
              })}
            </div>
            <button className="button button-outline" type="button" onClick={() => void handleRequestCode()} disabled={busy || !selectedChannel}>
              {busy && !codeSentTo ? 'A enviar…' : 'Enviar código'}
            </button>
            {codeSentTo && (
              <form className="form-stack" onSubmit={(event) => void handleReactivate(event)}>
                <label className="form-field" htmlFor="reactivation-code">Código de seis dígitos
                  <input
                    id="reactivation-code"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    pattern="[0-9]{6}"
                    maxLength={6}
                    value={code}
                    onChange={(event) => setCode(event.target.value)}
                    required
                  />
                </label>
                <button className="button button-accent" type="submit" disabled={busy || code.length !== 6}>
                  {busy ? 'A confirmar…' : 'Confirmar e reactivar'}
                </button>
              </form>
            )}
          </>
        ) : null}
        {options && <p className="account-status-expiry">
          O prazo para reactivar termina em {new Date(options.expiresAt).toLocaleString('pt-AO')}.
        </p>}
      </div>
    </section>
  )
}
