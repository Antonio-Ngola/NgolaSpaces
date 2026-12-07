import { ArrowRight, CheckCircle2, Mail, ShieldAlert, Smartphone } from 'lucide-react'
import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { ApiError, api, type AccountCodeChannel } from '../services/api'
import type { User } from '../types'
import { FaWhatsapp } from 'react-icons/fa'
import { ErrorState } from './Feedback'

interface ReactivationProfileProps {
  user: User
  expiresAt: string
  onActivated: (user: User) => void
}

const channelLabels: Record<AccountCodeChannel, string> = {
  email: 'E-mail',
  sms: 'SMS',
  whatsapp: 'WhatsApp',
}

export default function ReactivationProfile({ user, expiresAt, onActivated }: ReactivationProfileProps) {
  const navigate = useNavigate()
  const [channels, setChannels] = useState<{ channel: AccountCodeChannel; destination: string }[]>([])
  const [selectedChannel, setSelectedChannel] = useState<AccountCodeChannel | ''>('')
  const [code, setCode] = useState('')
  const [codeSentTo, setCodeSentTo] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [reactivatedUser, setReactivatedUser] = useState<User | null>(null)
  const [redirectCountdown, setRedirectCountdown] = useState(5)

  useEffect(() => {
    const controller = new AbortController()
    api.reactivationOptions(controller.signal)
      .then(({ channels: availableChannels }) => {
        setChannels(availableChannels)
        setSelectedChannel(availableChannels[0]?.channel ?? '')
      })
      .catch((cause: unknown) => {
        if (cause instanceof DOMException && cause.name === 'AbortError') return
        setError(cause instanceof Error ? cause.message : 'Não foi possível carregar os canais de reactivação.')
      })
    return () => controller.abort()
  }, [])

  useEffect(() => {
    if (!reactivatedUser) return
    setRedirectCountdown(5)
    const countdown = window.setInterval(() => setRedirectCountdown((value) => Math.max(0, value - 1)), 1000)
    const redirect = window.setTimeout(() => {
      onActivated(reactivatedUser)
      navigate('/store#store-highlights', { replace: true })
    }, 5000)
    return () => {
      window.clearInterval(countdown)
      window.clearTimeout(redirect)
    }
  }, [reactivatedUser, onActivated, navigate])

  async function requestCode() {
    if (!selectedChannel) return
    setBusy(true)
    setError('')
    setCode('')
    try {
      const result = await api.requestReactivationCode(selectedChannel)
      setCodeSentTo(result.destination)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Não foi possível enviar o código.')
    } finally {
      setBusy(false)
    }
  }

  async function reactivate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      const result = await api.reactivateAccount(code.trim())
      setReactivatedUser(result.user)
    } catch (cause) {
      if (cause instanceof ApiError && cause.code === 'ACCOUNT_PERMANENTLY_DELETED') {
        setError('O prazo para reactivar terminou e a conta foi eliminada permanentemente.')
      } else {
        setError(cause instanceof Error ? cause.message : 'Não foi possível reactivar a conta.')
      }
    } finally {
      setBusy(false)
    }
  }

  function openProfile() {
    if (!reactivatedUser) return
    onActivated(reactivatedUser)
    navigate('/dashboard', { replace: true })
  }

  if (reactivatedUser) {
    return (
      <div className="account-success-backdrop">
        <div className="account-success-dialog" role="dialog" aria-modal="true" aria-labelledby="account-success-title">
          <span className="account-success-icon"><CheckCircle2 size={30} /></span>
          <span className="eyebrow">ACESSO RESTAURADO</span>
          <h1 id="account-success-title">A tua conta foi reactivada.</h1>
          <p>Queres ver o teu perfil?</p>
          <button className="button button-accent" type="button" onClick={openProfile}>Ver o meu perfil <ArrowRight size={16} /></button>
          <small>A abrir Explorar jogos em {redirectCountdown} {redirectCountdown === 1 ? 'segundo' : 'segundos'}.</small>
          <div className="popup-progress" role="progressbar" aria-label="Tempo até abrir Explorar jogos" aria-valuemin={0} aria-valuemax={5} aria-valuenow={5 - redirectCountdown}>
            <span style={{ width: `${(redirectCountdown / 5) * 100}%` }} />
          </div>
        </div>
      </div>
    )
  }

  return (
    <section className="page-container page-section reactivation-profile-page">
      <div className="page-intro">
        <span className="eyebrow">O TEU PERFIL</span>
        <h1>Reactivar <span>a conta.</span></h1>
        <p>O acesso ao perfil e às restantes áreas será restaurado após confirmares a tua identidade.</p>
      </div>
      <article className="reactivation-profile-card">
        <div className="reactivation-profile-heading">
          <div className="reactivation-profile-avatar">
            {user.avatarUrl ? <img src={user.avatarUrl} alt={`Foto de ${user.name}`} /> : user.name.slice(0, 1).toUpperCase()}
          </div>
          <div>
            <span className="eyebrow">CONTA DESACTIVADA</span>
            <h2>{user.name}</h2>
            <p>@{user.username} · {user.email}</p>
          </div>
          <span className="reactivation-profile-status"><ShieldAlert size={16} /> Desactivada</span>
        </div>

        <div className="reactivation-profile-content">
          <div className="reactivation-profile-message">
            <strong>Confirma que és o titular desta conta</strong>
            <p>Escolhe um canal para receber o código. O perfil ficará limitado até a reactivação estar concluída.</p>
            <small>Podes reactivar até {new Date(expiresAt).toLocaleString('pt-AO')}.</small>
          </div>
          {error && <ErrorState message={error} />}
          {!channels.length && !error && <div className="feedback-card feedback-error"><div><strong>Nenhum canal disponível</strong><p>Não há um canal de reactivação configurado para esta conta.</p></div></div>}
          {channels.length > 0 && <>
            <div className="account-channel-grid reactivation-profile-channels" role="radiogroup" aria-label="Escolhe o canal de reactivação">
              {channels.map(({ channel, destination }) => {
                const Icon = channel === 'email' ? Mail : channel === 'sms' ? Smartphone : FaWhatsapp
                return <button
                  className={`account-channel-card is-${channel}${selectedChannel === channel ? ' is-selected' : ''}`}
                  type="button"
                  role="radio"
                  aria-checked={selectedChannel === channel}
                  key={channel}
                  onClick={() => {
                    setSelectedChannel(channel)
                    setCodeSentTo('')
                    setCode('')
                  }}
                >
                  <Icon size={23} />
                  <strong>{channelLabels[channel]}</strong>
                  <span>{destination}</span>
                </button>
              })}
            </div>
            <button className="button button-outline" type="button" onClick={() => void requestCode()} disabled={busy || !selectedChannel}>
              {busy && !codeSentTo ? 'A enviar…' : 'Enviar código'}
            </button>
            {codeSentTo && <form className="form-stack reactivation-profile-code" onSubmit={(event) => void reactivate(event)}>
              <p className="inline-success" role="status">Código enviado para {codeSentTo}.</p>
              <label className="form-field">Código de seis dígitos
                <input inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} value={code} onChange={(event) => setCode(event.target.value)} required />
              </label>
              <button className="button button-accent" type="submit" disabled={busy || code.length !== 6}>
                {busy ? 'A confirmar…' : 'Confirmar e reactivar'}
              </button>
            </form>}
          </>}
        </div>
      </article>
    </section>
  )
}
