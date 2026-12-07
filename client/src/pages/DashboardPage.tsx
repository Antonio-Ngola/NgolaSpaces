import { ArrowRight, BookOpen, Camera, CheckCircle2, ChevronDown, CircleUserRound, Eye, Heart, LibraryBig, Mail, MessageCircle, Phone, ShieldAlert, ShieldCheck, ShoppingCart, Smartphone, Sparkles, ThumbsUp, Trash2, UserRoundPen } from 'lucide-react'
import { AsYouType, getCountries, getCountryCallingCode, parsePhoneNumberFromString, type CountryCode } from 'libphonenumber-js/min'
import { useCallback, useEffect, useMemo, useState } from 'react'
import type { ChangeEvent, FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { EmptyState, ErrorState, LoadingState } from '../components/Feedback'
import { GameArtwork } from '../components/GameCard'
import GameViewControls, { type GameViewMode } from '../components/GameViewControls'
import PlatformIcon from '../components/PlatformIcon'
import PasswordInput from '../components/PasswordInput'
import { useAuth } from '../context/AuthContext'
import { ApiError, api, type AccountCodeChannel } from '../services/api'
import type { Game, User } from '../types'
import { FaWhatsapp } from 'react-icons/fa'

interface DashboardLibraryGroup {
  game: Game
  acquisitions: Game[]
}

const regionNames = new Intl.DisplayNames(['pt'], { type: 'region' })
const phoneCountryOptions = getCountries()
  .map((country) => ({
    country,
    callingCode: getCountryCallingCode(country),
    name: regionNames.of(country) ?? country,
  }))
  .sort((left, right) => left.name.localeCompare(right.name, 'pt'))

function countryFlag(country: CountryCode) {
  return String.fromCodePoint(...country.toUpperCase().split('').map((letter) => letter.charCodeAt(0) + 127397))
}

export default function DashboardPage() {
  const { user: sessionUser, loading: authLoading, updateUser, clearUser } = useAuth()
  const navigate = useNavigate()
  const [user, setUser] = useState<User | null>(null)
  const [gamesOwned, setGamesOwned] = useState(0)
  const [likedGamesCount, setLikedGamesCount] = useState(0)
  const [commentedGamesCount, setCommentedGamesCount] = useState(0)
  const [favoriteGamesCount, setFavoriteGamesCount] = useState(0)
  const [cartGamesCount, setCartGamesCount] = useState(0)
  const [libraryGames, setLibraryGames] = useState<Game[]>([])
  const [libraryLoading, setLibraryLoading] = useState(true)
  const [libraryError, setLibraryError] = useState('')
  const [librarySearch, setLibrarySearch] = useState('')
  const [libraryView, setLibraryView] = useState<GameViewMode>('grid')
  const [selectedLibraryGameIds, setSelectedLibraryGameIds] = useState<Set<number>>(new Set())
  const [bulkRemovalOpen, setBulkRemovalOpen] = useState(false)
  const [bulkRemovalBusy, setBulkRemovalBusy] = useState(false)
  const [removalTarget, setRemovalTarget] = useState<DashboardLibraryGroup | null>(null)
  const [selectedAcquisitionId, setSelectedAcquisitionId] = useState<number | null>(null)
  const [removingAcquisitionId, setRemovingAcquisitionId] = useState<number | null>(null)
  const [loading, setLoading] = useState(true)
  const [reactivationMode, setReactivationMode] = useState(false)
  const [reactivationExpiresAt, setReactivationExpiresAt] = useState('')
  const [reactivationChannels, setReactivationChannels] = useState<{ channel: AccountCodeChannel; destination: string }[]>([])
  const [reactivationChannel, setReactivationChannel] = useState<AccountCodeChannel | ''>('')
  const [reactivationDialog, setReactivationDialog] = useState<'channels' | 'code' | ''>('')
  const [reactivationDestination, setReactivationDestination] = useState('')
  const [reactivationCode, setReactivationCode] = useState('')
  const [reactivationError, setReactivationError] = useState('')
  const [reactivationBusy, setReactivationBusy] = useState(false)
  const [reactivationSuccess, setReactivationSuccess] = useState(false)
  const [reactivationCountdown, setReactivationCountdown] = useState(5)
  const [busy, setBusy] = useState(false)
  const [preferenceBusy, setPreferenceBusy] = useState(false)
  const [profileForm, setProfileForm] = useState({
    username: '',
    email: '',
    phoneNumber: '',
    currentPassword: '',
    newPassword: '',
  })
  const [phoneCountry, setPhoneCountry] = useState<CountryCode>('AO')
  const [phoneInput, setPhoneInput] = useState('')
  const [phoneCountryMenuOpen, setPhoneCountryMenuOpen] = useState(false)
  const [phoneCountrySearch, setPhoneCountrySearch] = useState('')
  const [phoneChannels, setPhoneChannels] = useState<{ channel: AccountCodeChannel; destination: string }[]>([])
  const [phoneChannelsLoading, setPhoneChannelsLoading] = useState(false)
  const [phoneChannel, setPhoneChannel] = useState<AccountCodeChannel | ''>('')
  const [phoneCode, setPhoneCode] = useState('')
  const [phoneCodeSent, setPhoneCodeSent] = useState('')
  const [phoneBusy, setPhoneBusy] = useState(false)
  const [profileBusy, setProfileBusy] = useState(false)
  const [actionsOpen, setActionsOpen] = useState(false)
  const [accountAction, setAccountAction] = useState<'deactivate' | 'delete' | null>(null)
  const [accountPassword, setAccountPassword] = useState('')
  const [confirmUsername, setConfirmUsername] = useState('')
  const [accountBusy, setAccountBusy] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')

  const handleAccountReactivated = useCallback((activeUser: User) => {
    updateUser(activeUser)
    setUser(activeUser)
    setReactivationMode(false)
    setReactivationExpiresAt('')
  }, [updateUser])

  async function sendReactivationCode() {
    if (!reactivationChannel) return
    setReactivationBusy(true)
    setReactivationDialog('code')
    setReactivationDestination('')
    setReactivationError('')
    try {
      const result = await api.requestReactivationCode(reactivationChannel)
      setReactivationDestination(result.destination)
      setReactivationCode('')
    } catch (cause) {
      setReactivationError(cause instanceof Error ? cause.message : 'Não foi possível enviar o código.')
    } finally {
      setReactivationBusy(false)
    }
  }

  async function confirmReactivation(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setReactivationBusy(true)
    setError('')
    try {
      const result = await api.reactivateAccount(reactivationCode.trim())
      handleAccountReactivated(result.user)
      setReactivationDialog('')
      setReactivationSuccess(true)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Não foi possível reactivar a conta.')
    } finally {
      setReactivationBusy(false)
    }
  }

  const filteredPhoneCountries = useMemo(() => {
    const query = phoneCountrySearch.trim().toLocaleLowerCase()
    if (!query) return phoneCountryOptions
    const codeQuery = query.replace(/\D/g, '')
    return phoneCountryOptions.filter(({ name, callingCode }) =>
      name.toLocaleLowerCase().includes(query) || (codeQuery.length > 0 && callingCode.startsWith(codeQuery))
    )
  }, [phoneCountrySearch])

  function choosePhoneCountry(country: CountryCode) {
    setPhoneCountry(country)
    setPhoneInput((current) => new AsYouType(country).input(current.replace(/\D/g, '')))
    setPhoneCountryMenuOpen(false)
    setPhoneCountrySearch('')
  }

  useEffect(() => {
    if (authLoading) return
    const controller = new AbortController()
    setLoading(true)
    const loadProfile = sessionUser
      ? api.dashboard(controller.signal).then((result) => ({ user: result.user, expiresAt: '', gamesOwned: result.gamesOwned, games: [] as Game[], reactivation: false }))
      : api.reactivationProfile(controller.signal).then((result) => ({ user: result.user, expiresAt: result.expiresAt, gamesOwned: result.gamesOwned, games: result.games, reactivation: true }))
    loadProfile
      .then((result) => {
        setUser(result.user)
        setReactivationMode(result.reactivation)
        setReactivationExpiresAt(result.expiresAt)
        const parsedPhone = result.user.phoneNumber ? parsePhoneNumberFromString(result.user.phoneNumber) : undefined
        const savedCountry: CountryCode = parsedPhone?.country ?? 'AO'
        setPhoneCountry(savedCountry)
        setPhoneInput(parsedPhone ? new AsYouType(savedCountry).input(parsedPhone.nationalNumber) : '')
        setProfileForm({
          username: result.user.username,
          email: result.user.email,
          phoneNumber: parsedPhone?.number ?? '',
          currentPassword: '',
          newPassword: '',
        })
        setGamesOwned(result.gamesOwned)
        if (result.reactivation) {
          setLibraryGames(result.games)
          setLibraryLoading(false)
        }
      })
      .catch((cause: unknown) => {
        if (cause instanceof DOMException && cause.name === 'AbortError') return
        if (cause instanceof ApiError && cause.code === 'ACCOUNT_PERMANENTLY_DELETED') {
          navigate('/account-status', { replace: true, state: { deleted: true } })
          return
        }
        if (!sessionUser && cause instanceof ApiError && cause.status === 401) {
          navigate('/login', { replace: true })
          return
        }
        setError(cause instanceof Error ? cause.message : 'Erro inesperado.')
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })
    return () => controller.abort()
  }, [authLoading, sessionUser, navigate])

  useEffect(() => {
    if (!reactivationMode) return
    const controller = new AbortController()
    api.reactivationOptions(controller.signal).then(({ channels }) => {
      setReactivationChannels(channels)
    }).catch((cause: unknown) => {
      if (!(cause instanceof DOMException && cause.name === 'AbortError')) setError(cause instanceof Error ? cause.message : 'Não foi possível carregar os canais.')
    })
    return () => controller.abort()
  }, [reactivationMode])

  useEffect(() => {
    if (!reactivationSuccess) return
    setReactivationCountdown(5)
    const interval = window.setInterval(() => setReactivationCountdown((current) => Math.max(0, current - 1)), 1000)
    const timeout = window.setTimeout(() => {
      setReactivationSuccess(false)
      navigate('/store#store-highlights', { replace: true })
    }, 5000)
    return () => { window.clearInterval(interval); window.clearTimeout(timeout) }
  }, [reactivationSuccess, navigate])

  useEffect(() => {
    if (authLoading || !sessionUser) return
    const controller = new AbortController()
    setLibraryLoading(true)
    api.library(controller.signal)
      .then(({ games }) => setLibraryGames(games))
      .catch((cause: unknown) => {
        if (cause instanceof DOMException && cause.name === 'AbortError') return
        setLibraryError(cause instanceof Error ? cause.message : 'Erro inesperado.')
      })
      .finally(() => setLibraryLoading(false))
    return () => controller.abort()
  }, [authLoading, sessionUser])

  useEffect(() => {
    if (authLoading || !sessionUser) return
    const controller = new AbortController()
    api.profileActivity(controller.signal)
      .then((activity) => {
        setLikedGamesCount(activity.likedGames.length)
        setCommentedGamesCount(activity.commentedGames.length)
        setFavoriteGamesCount(activity.favoriteGames.length)
        setCartGamesCount(activity.cartCount)
      })
      .catch((cause: unknown) => {
        if (cause instanceof DOMException && cause.name === 'AbortError') return
        setError(cause instanceof Error ? cause.message : 'Não foi possível carregar os teus indicadores.')
      })
    return () => controller.abort()
  }, [authLoading, sessionUser])

  useEffect(() => {
    if (!sessionUser || reactivationMode || !user?.phoneNumber) {
      setPhoneChannels([])
      setPhoneChannel('')
      setPhoneChannelsLoading(false)
      return
    }
    const controller = new AbortController()
    setPhoneChannelsLoading(true)
    api.phoneCodeOptions(controller.signal)
      .then(({ channels }) => {
        setPhoneChannels(channels)
        setPhoneChannel(channels[0]?.channel ?? '')
      })
      .catch((cause: unknown) => {
        if (cause instanceof DOMException && cause.name === 'AbortError') return
        setError(cause instanceof Error ? cause.message : 'Não foi possível carregar os canais do telefone.')
      })
      .finally(() => {
        if (!controller.signal.aborted) setPhoneChannelsLoading(false)
      })
    return () => controller.abort()
  }, [user?.phoneNumber, sessionUser, reactivationMode])

  const libraryGroups = useMemo(() => {
    const groups = new Map<number, DashboardLibraryGroup>()
    for (const acquisition of libraryGames) {
      const current = groups.get(acquisition.id)
      if (current) current.acquisitions.push(acquisition)
      else groups.set(acquisition.id, { game: acquisition, acquisitions: [acquisition] })
    }
    return [...groups.values()]
  }, [libraryGames])

  const filteredLibraryGroups = useMemo(() => {
    const query = librarySearch.trim().toLocaleLowerCase()
    return libraryGroups.filter(({ game, acquisitions }) => {
      const searchableText = [
        game.title,
        game.genre ?? '',
        ...acquisitions.map((acquisition) => acquisition.platform),
      ].join(' ').toLocaleLowerCase()
      return !query || searchableText.includes(query)
    })
  }, [libraryGroups, librarySearch])
  const selectedLibraryGroups = libraryGroups.filter(({ game }) => selectedLibraryGameIds.has(game.id))
  const selectedLibraryAcquisitionIds = selectedLibraryGroups.flatMap(({ acquisitions }) =>
    acquisitions.map((item) => item.acquisitionId).filter((id): id is number => typeof id === 'number')
  )

  function toggleLibraryGameSelection(gameId: number) {
    setSelectedLibraryGameIds((current) => {
      const next = new Set(current)
      if (next.has(gameId)) next.delete(gameId)
      else next.add(gameId)
      return next
    })
  }

  function toggleAllVisibleLibraryGames() {
    const visibleIds = filteredLibraryGroups.map(({ game }) => game.id)
    const allVisibleSelected = visibleIds.length > 0 && visibleIds.every((id) => selectedLibraryGameIds.has(id))
    setSelectedLibraryGameIds((current) => {
      const next = new Set(current)
      visibleIds.forEach((id) => allVisibleSelected ? next.delete(id) : next.add(id))
      return next
    })
  }

  async function handleBulkRemoveLibraryGames() {
    if (!selectedLibraryAcquisitionIds.length) return
    setError('')
    setMessage('')
    setBulkRemovalBusy(true)
    try {
      await api.removeManyFromLibrary(selectedLibraryAcquisitionIds)
      const removedGameIds = new Set(selectedLibraryGroups.map(({ game }) => game.id))
      const remaining = libraryGames.filter((item) => !removedGameIds.has(item.id))
      setLibraryGames(remaining)
      setGamesOwned(new Set(remaining.map((item) => item.id)).size)
      setSelectedLibraryGameIds(new Set())
      setBulkRemovalOpen(false)
      setMessage(`${removedGameIds.size} ${removedGameIds.size === 1 ? 'jogo removido' : 'jogos removidos'} da tua biblioteca.`)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Não foi possível remover os jogos seleccionados.')
    } finally {
      setBulkRemovalBusy(false)
    }
  }

  function openRemovalDialog(group: DashboardLibraryGroup) {
    setRemovalTarget(group)
    setSelectedAcquisitionId(group.acquisitions[0]?.acquisitionId ?? null)
  }

  async function handleRemoveAcquisition() {
    if (!removalTarget || selectedAcquisitionId === null) return
    const acquisition = removalTarget.acquisitions.find((item) => item.acquisitionId === selectedAcquisitionId)
    if (!acquisition?.acquisitionId) return
    setError('')
    setMessage('')
    setRemovingAcquisitionId(acquisition.acquisitionId)
    try {
      await api.removeFromLibrary(acquisition.acquisitionId)
      const remaining = libraryGames.filter((item) => item.acquisitionId !== acquisition.acquisitionId)
      setLibraryGames(remaining)
      setGamesOwned(new Set(remaining.map((item) => item.id)).size)
      setRemovalTarget(null)
      setSelectedAcquisitionId(null)
      setMessage(`"${acquisition.title}" para ${acquisition.platform} foi removido da tua biblioteca.`)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Não foi possível remover o jogo da biblioteca.')
    } finally {
      setRemovingAcquisitionId(null)
    }
  }

  async function handleAvatarChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    if (!file) return
    setError('')
    setMessage('')
    setBusy(true)
    try {
      const result = await api.uploadAvatar(file)
      setUser(result.user)
      updateUser(result.user)
      setMessage('Imagem de perfil actualizada.')
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Não foi possível actualizar a imagem.')
    } finally {
      setBusy(false)
      event.target.value = ''
    }
  }

  async function handlePlatformAnimationChange(event: ChangeEvent<HTMLInputElement>) {
    setError('')
    setMessage('')
    setPreferenceBusy(true)
    try {
      const result = await api.updatePlatformAnimationPreference(event.target.checked)
      setUser(result.user)
      updateUser(result.user)
      setMessage(result.user.platformAnimationEnabled
        ? 'Animação de escolha de plataforma activada.'
        : 'Animação de escolha de plataforma desactivada.')
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Não foi possível guardar a preferência.')
    } finally {
      setPreferenceBusy(false)
    }
  }

  async function handleProfileSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    setMessage('')
    const parsedPhone = phoneInput.trim() ? parsePhoneNumberFromString(phoneInput, phoneCountry) : undefined
    if (phoneInput.trim() && !parsedPhone?.isValid()) {
      setError(`Insere um número válido para ${regionNames.of(phoneCountry) ?? 'o país seleccionado'}.`)
      return
    }
    setProfileBusy(true)
    try {
      const result = await api.updateProfile({ ...profileForm, phoneNumber: parsedPhone?.number ?? '' })
      setUser(result.user)
      updateUser(result.user)
      const savedPhone = result.user.phoneNumber ? parsePhoneNumberFromString(result.user.phoneNumber) : undefined
      const savedCountry: CountryCode = savedPhone?.country ?? phoneCountry
      setPhoneCountry(savedCountry)
      setPhoneInput(savedPhone ? new AsYouType(savedCountry).input(savedPhone.nationalNumber) : '')
      setProfileForm({
        username: result.user.username,
        email: result.user.email,
        phoneNumber: savedPhone?.number ?? '',
        currentPassword: '',
        newPassword: '',
      })
      setMessage('Os dados do perfil foram actualizados.')
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Não foi possível actualizar o perfil.')
    } finally {
      setProfileBusy(false)
    }
  }

  function handleCancelProfileEdit() {
    if (!user) return
    const savedPhone = user.phoneNumber ? parsePhoneNumberFromString(user.phoneNumber) : undefined
    const savedCountry: CountryCode = savedPhone?.country ?? 'AO'
    setPhoneCountry(savedCountry)
    setPhoneInput(savedPhone ? new AsYouType(savedCountry).input(savedPhone.nationalNumber) : '')
    setProfileForm({
      username: user.username,
      email: user.email,
      phoneNumber: savedPhone?.number ?? '',
      currentPassword: '',
      newPassword: '',
    })
    setError('')
  }

  async function handlePhoneCodeRequest() {
    if (!phoneChannel) return
    setError('')
    setMessage('')
    setPhoneBusy(true)
    try {
      const result = await api.requestPhoneCode(phoneChannel)
      setPhoneCodeSent(result.destination)
      setMessage(`Enviámos um código para ${result.destination}.`)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Não foi possível enviar o código.')
    } finally {
      setPhoneBusy(false)
    }
  }

  async function handlePhoneVerification() {
    setError('')
    setMessage('')
    setPhoneBusy(true)
    try {
      const result = await api.verifyPhoneCode(phoneCode.trim())
      setUser(result.user)
      updateUser(result.user)
      setPhoneCode('')
      setPhoneCodeSent('')
      setMessage('Telefone confirmado. Também poderá receber códigos de reactivação da conta.')
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Não foi possível confirmar o telefone.')
    } finally {
      setPhoneBusy(false)
    }
  }


  async function handleDeactivateAccount(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    setAccountBusy(true)
    try {
      const result = await api.deactivateAccount(accountPassword)
      clearUser()
      navigate('/account-status', {
        replace: true,
        state: { deactivated: true, expiresAt: result.expiresAt },
      })
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Não foi possível desactivar a conta.')
      setAccountBusy(false)
    }
  }

  async function handleDeleteAccount(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!user || confirmUsername !== user.username) return
    setError('')
    setAccountBusy(true)
    try {
      await api.deleteOwnAccount(accountPassword, confirmUsername)
      clearUser()
      navigate('/account-status', { replace: true, state: { deleted: true } })
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Não foi possível eliminar a conta.')
      setAccountBusy(false)
    }
  }

  function closeAccountDialog() {
    setAccountAction(null)
    setAccountPassword('')
    setConfirmUsername('')
  }

  if (loading) return <section className="page-container page-section"><LoadingState label="A carregar o painel…" /></section>
  if (error && !user) return <section className="page-container page-section"><ErrorState message={error} /></section>
  if (!user) return <section className="page-container page-section"><EmptyState title="Perfil indisponível" message="Inicia sessão novamente para abrir o painel." /></section>

  const whatsappConfigured = phoneChannels.some(({ channel }) => channel === 'whatsapp')
  const phoneChannelChoices = (['sms', 'whatsapp'] as const).map((channel) => {
    const availableOption = phoneChannels.find((option) => option.channel === channel)
    return {
      channel,
      destination: availableOption?.destination ?? 'Canal não configurado',
      available: Boolean(availableOption),
    }
  })
  const contactStatus = !user.phoneNumber
    ? 'missing'
    : !user.phoneVerified || phoneChannelsLoading ? 'pending'
      : whatsappConfigured ? 'complete' : 'missing'

  return (
    <section className="page-container page-section">
      <div className="page-intro">
        <span className="eyebrow">ESPAÇO PESSOAL</span>
        <h1>Olá, <span>{user.name.split(' ')[0]}.</span></h1>
        <p>Este é o teu painel NgolaSpaces. A informação é carregada da tua conta.</p>
      </div>
      {error && <ErrorState message={error} />}
      {message && <div className="inline-success" role="status">{message}</div>}

      <div className="dashboard-grid">
        <article className="profile-card is-editing" inert={reactivationMode}>
          <div className="profile-avatar">
            {user.avatarUrl ? <img src={user.avatarUrl} alt={`Foto de ${user.name}`} /> : <CircleUserRound size={44} />}
          </div>
          <div className="profile-card-copy">
            <span className="eyebrow">O TEU PERFIL</span>
            <h2>{user.name}</h2>
            <p>@{user.username} · {user.email}</p>
          </div>
          <div className="profile-card-controls">
            <button className="button button-outline profile-actions-toggle" type="button" aria-expanded={actionsOpen} onClick={() => setActionsOpen((current) => !current)}>
              Acções <ChevronDown size={15} className={actionsOpen ? 'is-rotated' : ''} />
            </button>
            {actionsOpen && (
              <div className="profile-actions-panel">
                <button
                  className="button button-outline"
                  type="button"
                  onClick={() => {
                    setError('')
                    setAccountAction('deactivate')
                    setAccountPassword('')
                  }}
                >
                  Desactivar por 30 dias
                </button>
                <button
                  className="button button-danger"
                  type="button"
                  onClick={() => {
                    setError('')
                    setAccountAction('delete')
                    setAccountPassword('')
                    setConfirmUsername('')
                  }}
                >
                  <Trash2 size={15} /> Eliminar conta permanentemente
                </button>
                <p className="account-deletion-note">Uma conta desactivada pode ser reactivada durante 30 dias. Depois disso, todos os dados são apagados e não podem ser recuperados.</p>
              </div>
            )}
          </div>
            <div className="profile-edit-panel">
              <div className="profile-edit-main">
                <label className={`button button-outline avatar-upload${busy ? ' is-disabled' : ''}`}>
                  <Camera size={16} /> {busy ? 'A enviar…' : 'Alterar imagem'}
                  <input type="file" accept="image/png,image/jpeg,image/webp" onChange={handleAvatarChange} disabled={busy} />
                </label>
                <div className="dashboard-settings-title">
                  <span className="stat-icon"><UserRoundPen size={20} /></span>
                  <div><h2>Editar dados do perfil</h2><p>Actualiza o nome de utilizador, e-mail, telefone e senha.</p></div>
                </div>
              <form className="form-stack" onSubmit={(event) => void handleProfileSubmit(event)}>
                <label className="form-field">Nome de utilizador
                  <input
                    autoComplete="username"
                    value={profileForm.username}
                    onChange={(event) => setProfileForm({ ...profileForm, username: event.target.value })}
                    required
                    minLength={2}
                    maxLength={32}
                  />
                </label>
                <label className="form-field">E-mail
                  <input
                    type="email"
                    autoComplete="email"
                    value={profileForm.email}
                    onChange={(event) => setProfileForm({ ...profileForm, email: event.target.value })}
                    required
                  />
                </label>
                <label className="form-field">Telefone (opcional)
                  <div className="phone-entry-row">
                    <div className="phone-country-picker">
                      <button
                        className="phone-country-trigger"
                        type="button"
                        aria-haspopup="listbox"
                        aria-expanded={phoneCountryMenuOpen}
                        onClick={() => {
                          setPhoneCountrySearch('')
                          setPhoneCountryMenuOpen((open) => !open)
                        }}
                      >
                        <span>{countryFlag(phoneCountry)} {regionNames.of(phoneCountry)} (+{getCountryCallingCode(phoneCountry)})</span>
                        <ChevronDown size={15} />
                      </button>
                      {phoneCountryMenuOpen && (
                        <div className="phone-country-menu">
                          <input
                            className="phone-country-search"
                            type="search"
                            role="combobox"
                            aria-label="Pesquisar país ou indicativo"
                            aria-expanded="true"
                            aria-controls="phone-country-options"
                            placeholder="País ou indicativo (ex.: 244)"
                            value={phoneCountrySearch}
                            onChange={(event) => setPhoneCountrySearch(event.target.value)}
                            onKeyDown={(event) => {
                              if (event.key === 'Escape') setPhoneCountryMenuOpen(false)
                              if (event.key === 'Enter' && filteredPhoneCountries.length === 1) {
                                event.preventDefault()
                                choosePhoneCountry(filteredPhoneCountries[0].country)
                              }
                            }}
                            autoFocus
                          />
                          <div className="phone-country-options" id="phone-country-options" role="listbox" aria-label="Países disponíveis">
                            {filteredPhoneCountries.map(({ country, callingCode, name }) => (
                              <button
                                className="phone-country-option"
                                type="button"
                                role="option"
                                aria-selected={country === phoneCountry}
                                key={country}
                                onClick={() => choosePhoneCountry(country)}
                              >
                                <span>{countryFlag(country)} {name}</span><span>+{callingCode}</span>
                              </button>
                            ))}
                            {filteredPhoneCountries.length === 0 && <span className="phone-country-empty">Nenhum país encontrado.</span>}
                          </div>
                        </div>
                      )}
                    </div>
                    <input
                      className="phone-local-input"
                      type="tel"
                      inputMode="tel"
                      autoComplete="tel-national"
                      aria-label={`Número de telefone de ${regionNames.of(phoneCountry) ?? 'país seleccionado'}`}
                      placeholder={phoneCountry === 'AO' ? '923 000 000' : 'Número local'}
                      value={phoneInput}
                      onChange={(event) => setPhoneInput(new AsYouType(phoneCountry).input(event.target.value.replace(/\D/g, '')))}
                    />
                  </div>
                  <small>Escolhe o país. O indicativo e o formato do número são preenchidos automaticamente.</small>
                </label>
                {user.hasPassword && (
                  <label className="form-field">Senha actual (necessária para alterar a senha)
                    <PasswordInput
                      autoComplete="current-password"
                      value={profileForm.currentPassword}
                      onChange={(event) => setProfileForm({ ...profileForm, currentPassword: event.target.value })}
                      required={Boolean(profileForm.newPassword)}
                    />
                  </label>
                )}
                <label className="form-field">Nova senha (opcional)
                  <PasswordInput
                    autoComplete="new-password"
                    value={profileForm.newPassword}
                    onChange={(event) => setProfileForm({ ...profileForm, newPassword: event.target.value })}
                    minLength={8}
                    maxLength={128}
                  />
                  <small>Deixa em branco para manter a senha actual.</small>
                </label>
                <div className="dashboard-profile-form-actions">
                  <button className="button button-outline" type="button" onClick={handleCancelProfileEdit}>Cancelar</button>
                  <button className="button button-accent" type="submit" disabled={profileBusy}>
                    {profileBusy ? 'A guardar…' : 'Guardar dados'}
                  </button>
                </div>
                </form>
              </div>
              <aside className="profile-edit-avatar-preview" aria-label="Pré-visualização da fotografia de perfil">
                {user.avatarUrl ? <img src={user.avatarUrl} alt={`Pré-visualização da foto de ${user.name}`} /> : <CircleUserRound size={76} />}
                <span>Foto de perfil</span>
              </aside>
            </div>
        </article>

        <div className="dashboard-side-stack">
        <article className="stat-card" inert={reactivationMode}>
          <span className="stat-icon"><LibraryBig size={21} /></span>
          <span className="eyebrow">NA TUA BIBLIOTECA</span>
          <strong>{gamesOwned}</strong>
          <span>{gamesOwned === 1 ? 'jogo adquirido' : 'jogos adquiridos'}</span>
        </article>

        <article className="settings-card" id="preferences" inert={reactivationMode}>
          <span className="stat-icon"><Sparkles size={21} /></span>
          <div className="settings-card-copy">
            <h2>Animações</h2>
            <p>Controla os efeitos visuais ao escolher a plataforma de um jogo.</p>
          </div>
          <label className="settings-toggle">
            <input
              type="checkbox"
              checked={user.platformAnimationEnabled}
              onChange={handlePlatformAnimationChange}
              disabled={preferenceBusy}
            />
            <span>{preferenceBusy ? 'A guardar…' : user.platformAnimationEnabled ? 'Activadas' : 'Desactivadas'}</span>
          </label>
        </article>

        <article className="dashboard-action-card" inert={reactivationMode}>
          <BookOpen size={22} />
          <div><h3>Continua a explorar</h3><p>Descobre os títulos disponíveis e adiciona-os à tua biblioteca.</p></div>
          <Link className="text-link" to="/store">Abrir catálogo <ArrowRight size={16} /></Link>
        </article>
        <article className={`dashboard-status-card is-${reactivationMode ? 'missing' : user.accountStatus === 'active' ? 'complete' : 'missing'}${reactivationMode ? ' is-reactivation-card' : ''}`}>
          <span className="dashboard-status-icon"><ShieldCheck size={21} /></span>
          <span className="eyebrow">SEGURAN&#199;A</span>
          <h3>Estado da conta</h3>
          <strong className="dashboard-status-value">{user.accountStatus === 'active' ? 'Activa' : 'Desactivada'}</strong>
          <p>{user.accountStatus === 'active' ? 'A tua conta est\u00e1 activa e pode utilizar a loja.' : 'A conta est\u00e1 desactivada e tem acesso limitado.'}</p>
          {reactivationMode && <>
            <div className="reactivation-method-row">
              <button className="account-channel-card reactivation-method-picker" type="button" onClick={() => setReactivationDialog('channels')}>
                <ShieldAlert size={20} />
                <strong>{reactivationChannel ? 'Alterar método' : 'Ver formas de reactivar'}</strong>
                <span>{reactivationChannel ? 'Escolher outro canal' : 'E-mail, SMS ou WhatsApp'}</span>
              </button>
              {reactivationChannel && (() => {
                const selectedMethod = reactivationChannels.find((item) => item.channel === reactivationChannel)
                const MethodIcon = reactivationChannel === 'email' ? Mail : reactivationChannel === 'sms' ? Smartphone : FaWhatsapp
                return <div className={`account-channel-card reactivation-selected-method is-${reactivationChannel}`} aria-live="polite">
                  <MethodIcon size={20} />
                  <strong>{reactivationChannel === 'email' ? 'E-mail' : reactivationChannel === 'sms' ? 'SMS' : 'WhatsApp'}</strong>
                  <span>{selectedMethod?.destination ?? 'Destino não disponível'}</span>
                </div>
              })()}
            </div>
            <div className="reactivation-send-area">
              <button className="button button-accent button-small" type="button" disabled={!reactivationChannel || reactivationBusy} onClick={() => void sendReactivationCode()}>
                {reactivationBusy ? 'A enviar…' : 'Enviar código'}
              </button>
            </div>
            <small className="reactivation-expiry">Podes reactivar até {reactivationExpiresAt ? new Date(reactivationExpiresAt).toLocaleString('pt-AO') : 'ao fim do prazo indicado'}.</small>
          </>}
        </article>
        <article className={`dashboard-status-card dashboard-contact-status-card is-${contactStatus}`} inert={reactivationMode}>
          <div className="dashboard-contact-summary">
            <span className="dashboard-status-icon"><Phone size={20} /><MessageCircle size={16} /></span>
            <span className="eyebrow">CONTACTO PARA ALERTAS</span>
            <h3>Telefone e WhatsApp</h3>
            {!user.phoneNumber ? <>
              <strong className="dashboard-status-value">Em falta</strong>
              <p>Adiciona um n&#250;mero na edi&#231;&#227;o do perfil para configurar os alertas.</p>
            </> : !user.phoneVerified ? <>
              <strong className="dashboard-status-value">N&#250;mero por confirmar</strong>
              <p>Confirma o n&#250;mero para o utilizar no envio de alertas.</p>
            </> : phoneChannelsLoading ? <>
              <strong className="dashboard-status-value">A verificar</strong>
              <p>A verificar a disponibilidade dos canais de alerta.</p>
            </> : whatsappConfigured ? <>
              <strong className="dashboard-status-value">Confirmado</strong>
              <p>N&#250;mero verificado e canal WhatsApp dispon&#237;vel para alertas.</p>
            </> : <>
              <strong className="dashboard-status-value">WhatsApp em falta</strong>
              <p>O telefone est&#225; confirmado, mas o canal WhatsApp ainda n&#227;o est&#225; configurado.</p>
            </>}
          </div>
          {!user.phoneVerified ? <div className="dashboard-contact-controls">
            <div className="phone-channel-options" role="radiogroup" aria-label="Escolhe onde receber o codigo">
              {phoneChannelChoices.map((option) => {
                const isWhatsapp = option.channel === 'whatsapp'
                const ChannelIcon = isWhatsapp ? FaWhatsapp : Smartphone
                return <button
                  className={`phone-channel-option${isWhatsapp ? ' is-whatsapp' : ' is-sms'}${phoneChannel === option.channel ? ' is-selected' : ''}${option.available ? '' : ' is-unavailable'}`}
                  type="button"
                  role="radio"
                  aria-checked={phoneChannel === option.channel}
                  disabled={!option.available || !user.phoneNumber}
                  key={option.channel}
                  onClick={() => setPhoneChannel(option.channel)}
                >
                  <ChannelIcon size={20} />
                  <strong>{isWhatsapp ? 'WhatsApp' : 'SMS'}</strong>
                  <span>{option.destination}</span>
                </button>
              })}
            </div>
            {phoneChannels.length === 0 && <small className="dashboard-contact-note">{user.phoneNumber ? 'O envio por SMS e WhatsApp ainda n\u00e3o est\u00e1 configurado.' : 'Guarda primeiro um n\u00famero de telefone no perfil.'}</small>}
            <button className="button button-outline button-small dashboard-contact-send" type="button" onClick={() => void handlePhoneCodeRequest()} disabled={phoneBusy || !user.phoneNumber || !phoneChannels.some((option) => option.channel === phoneChannel)}>
              {phoneBusy && !phoneCodeSent ? 'A enviar\u2026' : 'Enviar codigo'}
            </button>
            {phoneCodeSent && <div className="phone-code-form">
              <label className="form-field">Codigo de seis digitos
                <input inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} value={phoneCode} onChange={(event) => setPhoneCode(event.target.value)} />
              </label>
              <button className="button button-accent button-small" type="button" onClick={() => void handlePhoneVerification()} disabled={phoneBusy || phoneCode.length !== 6}>
                {phoneBusy ? 'A confirmar\u2026' : 'Confirmar telefone'}
              </button>
            </div>}
          </div> : <div className={`dashboard-contact-complete${whatsappConfigured ? ' is-configured' : ''}`}>
            <span><Phone size={16} />Telefone verificado</span>
            <span className={whatsappConfigured ? 'is-configured' : 'is-unavailable'}><FaWhatsapp size={17} />WhatsApp {whatsappConfigured ? 'disponivel' : 'nao configurado'}</span>
          </div>}
        </article>
        </div>
      </div>
      <div className="dashboard-extra-grid" inert={reactivationMode}>
        <Link className="dashboard-action-card dashboard-metric-card is-likes" to="/activity/likes" target="_blank" rel="noopener noreferrer" aria-label={`Ver os ${likedGamesCount} jogos de que gostaste numa nova aba`}>
          <ThumbsUp size={22} />
          <div><span className="eyebrow">A TUA ACTIVIDADE</span><h3>Jogos de que gosto</h3><strong className="dashboard-metric-count">{likedGamesCount}</strong><p>Jogos que marcaste com gosto. Abre a lista numa nova aba.</p></div>
          <ArrowRight className="dashboard-metric-arrow" size={17} />
        </Link>
        <Link className="dashboard-action-card dashboard-metric-card is-cart" to="/cart" aria-label={`Abrir o carrinho com ${cartGamesCount} jogos`}>
          <ShoppingCart size={22} />
          <div><span className="eyebrow">A TUA ACTIVIDADE</span><h3>Jogos no carrinho</h3><strong className="dashboard-metric-count">{cartGamesCount}</strong><p>Jogos que guardaste para comprar.</p></div>
          <ArrowRight className="dashboard-metric-arrow" size={17} />
        </Link>
        <Link className="dashboard-action-card dashboard-metric-card is-comments" to="/activity/comments" target="_blank" rel="noopener noreferrer" aria-label={`Ver os ${commentedGamesCount} jogos que comentaste numa nova aba`}>
          <MessageCircle size={22} />
          <div><span className="eyebrow">A TUA ACTIVIDADE</span><h3>Jogos comentados</h3><strong className="dashboard-metric-count">{commentedGamesCount}</strong><p>Jogos em que deixaste comentários. Abre a lista numa nova aba.</p></div>
          <ArrowRight className="dashboard-metric-arrow" size={17} />
        </Link>
        <Link className="dashboard-action-card dashboard-metric-card is-favorites" to="/favorites" target="_blank" rel="noopener noreferrer" aria-label={`Ver os ${favoriteGamesCount} jogos favoritos numa nova aba`}>
          <Heart size={22} />
          <div><span className="eyebrow">A TUA ACTIVIDADE</span><h3>Favoritos</h3><strong className="dashboard-metric-count">{favoriteGamesCount}</strong><p>Jogos guardados nos teus favoritos.</p></div>
          <ArrowRight className="dashboard-metric-arrow" size={17} />
        </Link>
        <article className="dashboard-action-card dashboard-temporary-card">
          <BookOpen size={22} />
          <div><span className="eyebrow">CAMPO TEMPORÁRIO 8</span><h3>Bloco de teste</h3><p>Oitavo cartão para verificar o fluxo da grelha.</p></div>
        </article>
      </div>
      <section className="dashboard-library-card" aria-labelledby="dashboard-library-title" inert={reactivationMode}>
        <div className="dashboard-library-heading">
          <div>
            <span className="eyebrow">GESTÃO DA BIBLIOTECA</span>
            <h2 id="dashboard-library-title">Os teus jogos</h2>
          </div>
          <Link className="text-link" to="/library">Abrir biblioteca <ArrowRight size={16} /></Link>
        </div>
        {libraryLoading && <LoadingState label="A carregar os jogos adquiridos…" />}
        {libraryError && <ErrorState message={libraryError} />}
        {!libraryLoading && !libraryError && libraryGroups.length === 0 && (
          <EmptyState title="Ainda não tens jogos" message="Os jogos adicionados à tua biblioteca vão aparecer aqui." />
        )}
        {!libraryLoading && !libraryError && libraryGroups.length > 0 && (
          <GameViewControls
            query={librarySearch}
            onQueryChange={setLibrarySearch}
            view={libraryView}
            onViewChange={setLibraryView}
            placeholder="Pesquisar jogo ou plataforma"
            className="dashboard-library-controls"
          />
        )}
        {!libraryLoading && !libraryError && filteredLibraryGroups.length > 0 && selectedLibraryGameIds.size > 0 && (
          <div className="dashboard-library-selection-toolbar">
            <label className="library-select-all">
              <input type="checkbox" checked={filteredLibraryGroups.every(({ game }) => selectedLibraryGameIds.has(game.id))} onChange={toggleAllVisibleLibraryGames} />
              Seleccionar todos os visíveis
            </label>
            <span>{selectedLibraryGameIds.size} seleccionados</span>
            <button className="button button-danger button-small" type="button" disabled={!selectedLibraryAcquisitionIds.length || bulkRemovalBusy} onClick={() => setBulkRemovalOpen(true)}>
              <Trash2 size={15} />Remover seleccionados
            </button>
          </div>
        )}
        {!libraryLoading && !libraryError && libraryGroups.length > 0 && filteredLibraryGroups.length === 0 && (
          <EmptyState title="Não encontrámos esse jogo" message="Experimenta pesquisar por outro título ou plataforma." />
        )}
        {!libraryLoading && !libraryError && libraryGroups.length > 0 && (
          <div className={`dashboard-owned-games${libraryView === 'list' ? ' is-list' : ''}`}>
            {filteredLibraryGroups.map(({ game, acquisitions }) => (
              <article className="dashboard-owned-game" key={game.id}>
                <label className="dashboard-owned-select">
                  <input type="checkbox" checked={selectedLibraryGameIds.has(game.id)} onChange={() => toggleLibraryGameSelection(game.id)} aria-label={`Seleccionar ${game.title}`} />
                  Seleccionar
                </label>
                <Link
                  className="dashboard-owned-game-art"
                  to={`/library/games/${encodeURIComponent(game.slug)}`}
                  aria-label={`Ver detalhes de ${game.title}`}
                >
                  <GameArtwork game={game} />
                </Link>
                <div className="dashboard-owned-game-copy">
                  <span className="eyebrow">{game.genre || 'JOGO'}</span>
                  <Link className="dashboard-owned-game-title" to={`/library/games/${encodeURIComponent(game.slug)}`}>{game.title}</Link>
                  <div className="dashboard-owned-platforms" aria-label="Plataformas na biblioteca">
                    {acquisitions.map((acquisition) => (
                      <span key={acquisition.acquisitionId}>
                        <PlatformIcon platform={acquisition.platform} size={14} />
                        {acquisition.platform}
                      </span>
                    ))}
                  </div>
                </div>
                <div className="dashboard-owned-actions">
                  <Link className="button button-outline button-small" to={`/library/games/${encodeURIComponent(game.slug)}`}>
                    <Eye size={14} />Ver
                  </Link>
                  <button
                    className="button button-outline button-small button-danger dashboard-owned-remove"
                    type="button"
                    disabled={removingAcquisitionId !== null}
                    onClick={() => openRemovalDialog({ game, acquisitions })}
                  >
                    <Trash2 size={14} />{removingAcquisitionId !== null ? 'A remover…' : 'Remover'}
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
      {removalTarget && (
        <div className="dashboard-dialog-backdrop">
          <section className="dashboard-removal-dialog" role="dialog" aria-modal="true" aria-labelledby="dashboard-removal-title">
            <span className="eyebrow">GESTÃO DA BIBLIOTECA</span>
            <h2 id="dashboard-removal-title">Remover {removalTarget.game.title}</h2>
            <p>Escolhe a plataforma que queres remover. As outras plataformas deste jogo permanecerão na tua biblioteca.</p>
            <label className="form-field" htmlFor="dashboard-removal-platform">Plataforma
              <select
                id="dashboard-removal-platform"
                value={selectedAcquisitionId ?? ''}
                onChange={(event) => setSelectedAcquisitionId(Number(event.target.value))}
                disabled={removingAcquisitionId !== null}
              >
                {removalTarget.acquisitions.map((acquisition) => (
                  <option value={acquisition.acquisitionId} key={acquisition.acquisitionId}>{acquisition.platform}</option>
                ))}
              </select>
            </label>
            <div className="dashboard-removal-actions">
              <button
                className="button button-outline"
                type="button"
                disabled={removingAcquisitionId !== null}
                onClick={() => {
                  setRemovalTarget(null)
                  setSelectedAcquisitionId(null)
                }}
              >
                Cancelar
              </button>
              <button
                className="button button-danger"
                type="button"
                disabled={removingAcquisitionId !== null || selectedAcquisitionId === null}
                onClick={() => void handleRemoveAcquisition()}
              >
                <Trash2 size={15} />{removingAcquisitionId !== null ? 'A remover…' : 'Remover plataforma'}
              </button>
            </div>
          </section>
        </div>
      )}
      {bulkRemovalOpen && (
        <div className="dashboard-dialog-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !bulkRemovalBusy) setBulkRemovalOpen(false) }}>
          <section className="dashboard-removal-dialog" role="dialog" aria-modal="true" aria-labelledby="dashboard-bulk-removal-title">
            <span className="library-removal-icon"><Trash2 size={22} /></span>
            <span className="eyebrow">GESTÃO DA BIBLIOTECA</span>
            <h2 id="dashboard-bulk-removal-title">Remover {selectedLibraryGroups.length} {selectedLibraryGroups.length === 1 ? 'jogo' : 'jogos'}?</h2>
            <p>Os jogos escolhidos e todas as plataformas associadas serão removidos da tua biblioteca.</p>
            <div className="library-removal-preview">
              {selectedLibraryGroups.slice(0, 4).map(({ game }) => <span key={game.id}>{game.title}</span>)}
              {selectedLibraryGroups.length > 4 && <span>e mais {selectedLibraryGroups.length - 4}…</span>}
            </div>
            <div className="dashboard-removal-actions">
              <button className="button button-outline" type="button" disabled={bulkRemovalBusy} onClick={() => setBulkRemovalOpen(false)}>Cancelar</button>
              <button className="button button-danger" type="button" disabled={bulkRemovalBusy || !selectedLibraryAcquisitionIds.length} onClick={() => void handleBulkRemoveLibraryGames()}>
                <Trash2 size={15} />{bulkRemovalBusy ? 'A remover…' : 'Confirmar remoção'}
              </button>
            </div>
          </section>
        </div>
      )}
      {accountAction && (
        <div className="dashboard-dialog-backdrop">
          <section className="dashboard-account-dialog" role="dialog" aria-modal="true" aria-labelledby="account-action-title">
            {accountAction === 'deactivate' ? (
              <>
                <span className="eyebrow">DESACTIVAR CONTA</span>
                <h2 id="account-action-title">Desactivar durante 30 dias?</h2>
                <p>A conta ficará inacessível. Podes reactivá-la com um código enviado para um canal confirmado. Se não a reactivas dentro de 30 dias, todos os dados serão eliminados permanentemente.</p>
                <form className="form-stack" onSubmit={(event) => void handleDeactivateAccount(event)}>
                  {user.hasPassword && (
                    <label className="form-field">Confirma com a tua senha
                      <PasswordInput
                        autoComplete="current-password"
                        value={accountPassword}
                        onChange={(event) => setAccountPassword(event.target.value)}
                        required
                      />
                    </label>
                  )}
                  {error && <div className="form-error" role="alert">{error}</div>}
                  <div className="dashboard-removal-actions">
                    <button className="button button-outline" type="button" disabled={accountBusy} onClick={closeAccountDialog}>Cancelar</button>
                    <button className="button button-danger" type="submit" disabled={accountBusy || (user.hasPassword && !accountPassword)}>
                      {accountBusy ? 'A desactivar…' : 'Desactivar conta'}
                    </button>
                  </div>
                </form>
              </>
            ) : (
              <>
                <span className="eyebrow">ELIMINAÇÃO PERMANENTE</span>
                <h2 id="account-action-title"><ShieldAlert size={20} /> Apagar a tua conta?</h2>
                <p>Esta acção elimina permanentemente o teu perfil, biblioteca, aquisições, encomendas, comentários, favoritos, sessões e associações sociais. Não será possível recuperar estes dados.</p>
                <form className="form-stack" onSubmit={(event) => void handleDeleteAccount(event)}>
                  {user.hasPassword && (
                    <label className="form-field">Senha actual
                      <PasswordInput
                        autoComplete="current-password"
                        value={accountPassword}
                        onChange={(event) => setAccountPassword(event.target.value)}
                        required
                      />
                    </label>
                  )}
                  <label className="form-field">Escreve o teu nome de utilizador ({user.username}) para confirmar
                    <input
                      autoComplete="off"
                      value={confirmUsername}
                      onChange={(event) => setConfirmUsername(event.target.value)}
                      required
                    />
                  </label>
                  {error && <div className="form-error" role="alert">{error}</div>}
                  <div className="dashboard-removal-actions">
                    <button className="button button-outline" type="button" disabled={accountBusy} onClick={closeAccountDialog}>Cancelar</button>
                    <button
                      className="button button-danger"
                      type="submit"
                      disabled={accountBusy || confirmUsername !== user.username || (user.hasPassword && !accountPassword)}
                    >
                      {accountBusy ? 'A eliminar…' : 'Eliminar permanentemente'}
                    </button>
                  </div>
                </form>
              </>
            )}
          </section>
        </div>
      )}
      {reactivationDialog && <div className="dashboard-dialog-backdrop reactivation-modal-backdrop" role="presentation" onMouseDown={(event) => {
        if (event.target === event.currentTarget && reactivationDialog === 'channels' && !reactivationBusy) setReactivationDialog('')
      }}>
        <section className="dashboard-reactivation-dialog" role="dialog" aria-modal="true" aria-labelledby="reactivation-dialog-title">
          <span className="dashboard-reactivation-icon"><ShieldAlert size={23} /></span>
          <span className="eyebrow">RECUPERAÇÃO DE CONTA</span>
          <h2 id="reactivation-dialog-title">{reactivationDialog === 'channels' ? 'Como queres receber o c\u00f3digo?' : reactivationBusy ? 'A enviar o c\u00f3digo' : reactivationDestination ? 'C\u00f3digo enviado' : 'N\u00e3o foi poss\u00edvel enviar'}</h2>
          {reactivationDialog === 'channels' ? <>
            <p>Escolhe um canal para confirmar que és o titular desta conta.</p>
            <div className="account-channel-grid reactivation-channel-grid" role="radiogroup" aria-label="Canal para receber o código">
              {(['email', 'sms', 'whatsapp'] as const).map((channel) => {
                const available = reactivationChannels.find((item) => item.channel === channel)
                const Icon = channel === 'email' ? Mail : channel === 'sms' ? Smartphone : FaWhatsapp
                return <button className={`account-channel-card is-${channel}${reactivationChannel === channel ? ' is-selected' : ''}${available ? '' : ' is-unavailable'}`} type="button" role="radio" aria-checked={reactivationChannel === channel} disabled={!available} key={channel} onClick={() => {
                  setReactivationChannel(channel)
                  setReactivationDialog('')
                }}>
                  <Icon size={23} />
                  <strong>{channel === 'email' ? 'E-mail' : channel === 'sms' ? 'SMS' : 'WhatsApp'}</strong>
                  <span>{available?.destination ?? 'Não disponível'}</span>
                </button>
              })}
            </div>
          </> : <>
            {reactivationBusy ? <p>A gerar e enviar o c&#243;digo simulado. Aguarda um momento.</p> : reactivationDestination ? <p>Envi&#225;mos uma mensagem por {reactivationChannel === 'email' ? 'e-mail' : reactivationChannel === 'sms' ? 'SMS' : 'WhatsApp'} para <strong>{reactivationDestination}</strong>.</p> : <p>O c&#243;digo n&#227;o foi enviado.</p>}
            {reactivationError && <div className="form-error" role="alert">{reactivationError}<div className="dashboard-removal-actions"><button className="button button-outline button-small" type="button" disabled={reactivationBusy} onClick={() => setReactivationDialog('')}>Voltar</button><button className="button button-outline button-small" type="button" disabled={reactivationBusy} onClick={() => void sendReactivationCode()}>Tentar novamente</button></div></div>}
            {reactivationDestination && !reactivationBusy && <form className="form-stack" onSubmit={(event) => void confirmReactivation(event)}>
              <label className="form-field">Código de seis dígitos
                <input inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} value={reactivationCode} onChange={(event) => setReactivationCode(event.target.value.replace(/\D/g, ''))} required />
              </label>
              <div className="dashboard-removal-actions">
                <button className="button button-outline" type="button" disabled={reactivationBusy} onClick={() => setReactivationDialog('')}>Cancelar</button>
                <button className="button button-accent" type="submit" disabled={reactivationBusy || reactivationCode.length !== 6}>{reactivationBusy ? 'A confirmar…' : 'Reactivar conta'}</button>
              </div>
            </form>}
          </>}
        </section>
      </div>}
      {reactivationSuccess && <div className="account-success-backdrop">
        <section className="account-success-dialog" role="dialog" aria-modal="true" aria-labelledby="reactivation-success-title">
          <span className="account-success-icon"><CheckCircle2 size={30} /></span>
          <span className="eyebrow">ACESSO RESTAURADO</span>
          <h2 id="reactivation-success-title">A tua conta foi reactivada.</h2>
          <p>Queres ver o teu perfil?</p>
          <button className="button button-accent" type="button" onClick={() => { setReactivationSuccess(false); navigate('/dashboard', { replace: true }) }}>Ver o meu perfil <ArrowRight size={16} /></button>
          <small>A abrir Explorar jogos em {reactivationCountdown} {reactivationCountdown === 1 ? 'segundo' : 'segundos'}.</small>
          <div className="popup-progress" role="progressbar" aria-label="Tempo até abrir Explorar jogos" aria-valuemin={0} aria-valuemax={5} aria-valuenow={5 - reactivationCountdown}><span style={{ width: `${(reactivationCountdown / 5) * 100}%` }} /></div>
        </section>
      </div>}
      <div className="dashboard-footnote">A plataforma não oferece actualmente downloads ou instalação de jogos.</div>
      <span className="sr-only">Utilizador da sessão: {sessionUser?.username}</span>
    </section>
  )
}
