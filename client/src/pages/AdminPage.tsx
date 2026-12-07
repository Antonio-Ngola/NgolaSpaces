import { Camera, Check, Edit3, Plus, Save, Trash2, X } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import type { ChangeEvent, FormEvent } from 'react'
import { EmptyState, ErrorState, LoadingState } from '../components/Feedback'
import { GameArtwork } from '../components/GameCard'
import GameViewControls, { type GameViewMode } from '../components/GameViewControls'
import GameAnalyticsPanel from '../components/GameAnalyticsPanel'
import PasswordInput from '../components/PasswordInput'
import { useAuth } from '../context/AuthContext'
import { useCurrency } from '../context/CurrencyContext'
import { api } from '../services/api'
import type { AdminGame, AdminPurchase, AdminTeamMember, AdminUser, CurrencyRate, GameAnalyticsSummary, GameScreenshot } from '../types'
import { splitListValues } from '../utils/listValues'

type AdminTab = 'games' | 'team' | 'users' | 'purchases' | 'payments' | 'analytics'

interface GameForm {
  title: string
  platforms: string[]
  genres: string[]
  description: string
  minimumRequirements: string
  recommendedRequirements: string
  fileSize: string
  installationGuide: string
  gameplayVideoUrl: string
  downloadUrl: string
  priceAoa: string
  featured: boolean
  isActive: boolean
}

interface AdminUserForm {
  name: string
  username: string
  email: string
  password: string
  role: AdminUser['role']
  accountStatus: AdminUser['accountStatus']
}

interface AdminTeamForm {
  name: string
  role: string
  imageUrl: string
}

const commonPlatforms = [
  'Android',
  'iOS',
  'Nintendo Switch',
  'PC',
  'PlayStation 3',
  'PlayStation 4',
  'PlayStation 5',
  'Xbox 360',
  'Xbox One',
  'Xbox Series X|S',
]

const commonGenres = [
  'Acção',
  'Aventura',
  'Battle Arena',
  'Battle Royale',
  'Corrida',
  'Desporto',
  'Estratégia',
  'Luta',
  'Mundo Aberto',
  'Plataforma',
  'Puzzle',
  'RPG',
  'Simulação',
  'Terror',
  'Tiro',
]

const initialForm: GameForm = {
  title: '',
  platforms: [],
  genres: [],
  description: '',
  minimumRequirements: '',
  recommendedRequirements: '',
  fileSize: '',
  installationGuide: '',
  gameplayVideoUrl: '',
  downloadUrl: '',
  priceAoa: '0',
  featured: false,
  isActive: true,
}

const initialUserForm: AdminUserForm = {
  name: '',
  username: '',
  email: '',
  password: '',
  role: 'user',
  accountStatus: 'active',
}

const initialTeamForm: AdminTeamForm = { name: '', role: '', imageUrl: '' }

function formatPrice(priceCents: number) {
  return new Intl.NumberFormat('pt-AO', { style: 'currency', currency: 'AOA' }).format(priceCents / 100)
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat('pt-AO', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value))
}

function upsertTeamMember(current: AdminTeamMember[], member: AdminTeamMember) {
  const existing = current.some((item) => item.id === member.id)
  return existing
    ? current.map((item) => item.id === member.id ? member : item)
    : [...current, member].sort((a, b) => a.displayOrder - b.displayOrder || a.id - b.id)
}

export default function AdminPage() {
  const { user: currentUser } = useAuth()
  const { refreshRates } = useCurrency()
  const [tab, setTab] = useState<AdminTab>('games')
  const [games, setGames] = useState<AdminGame[]>([])
  const [team, setTeam] = useState<AdminTeamMember[]>([])
  const [users, setUsers] = useState<AdminUser[]>([])
  const [purchases, setPurchases] = useState<AdminPurchase[]>([])
  const [analytics, setAnalytics] = useState<GameAnalyticsSummary | null>(null)
  const [analyticsError, setAnalyticsError] = useState('')
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [editingId, setEditingId] = useState<number | null>(null)
  const [gameFormOpen, setGameFormOpen] = useState(false)
  const [gameSearch, setGameSearch] = useState('')
  const [gameView, setGameView] = useState<GameViewMode>('grid')
  const [teamSearch, setTeamSearch] = useState('')
  const [teamView, setTeamView] = useState<GameViewMode>('grid')
  const [userSearch, setUserSearch] = useState('')
  const [userView, setUserView] = useState<GameViewMode>('grid')
  const [purchaseSearch, setPurchaseSearch] = useState('')
  const [purchaseView, setPurchaseView] = useState<GameViewMode>('grid')
  const gameFormRef = useRef<HTMLFormElement>(null)
  const [form, setForm] = useState<GameForm>(initialForm)
  const [coverFile, setCoverFile] = useState<File | null>(null)
  const [screenshotFiles, setScreenshotFiles] = useState<File[]>([])
  const [existingScreenshots, setExistingScreenshots] = useState<GameScreenshot[]>([])
  const [currencyRates, setCurrencyRates] = useState<CurrencyRate[]>([])
  const [currencyRateDrafts, setCurrencyRateDrafts] = useState<Record<CurrencyRate['currency'], string>>({ AOA: '1', USD: '', EUR: '' })
  const [platformDraft, setPlatformDraft] = useState('')
  const [genreDraft, setGenreDraft] = useState('')
  const [userFormOpen, setUserFormOpen] = useState(false)
  const [editingUserId, setEditingUserId] = useState<number | null>(null)
  const [userForm, setUserForm] = useState<AdminUserForm>(initialUserForm)
  const [teamFormOpen, setTeamFormOpen] = useState(false)
  const [editingTeamId, setEditingTeamId] = useState<number | null>(null)
  const [teamForm, setTeamForm] = useState<AdminTeamForm>(initialTeamForm)
  const [teamImageFile, setTeamImageFile] = useState<File | null>(null)

  useEffect(() => {
    const controller = new AbortController()
    api.adminAnalytics(controller.signal)
      .then(setAnalytics)
      .catch((cause: unknown) => {
        if (cause instanceof DOMException && cause.name === 'AbortError') return
        setAnalyticsError(cause instanceof Error ? cause.message : 'Não foi possível carregar as métricas.')
      })
    return () => controller.abort()
  }, [])
  const filteredGames = useMemo(() => {
    const query = gameSearch.trim().toLocaleLowerCase()
    return games.filter((game) => !query || `${game.title} ${game.platform} ${game.genre ?? ''}`.toLocaleLowerCase().includes(query))
  }, [gameSearch, games])
  const filteredTeam = useMemo(() => {
    const query = teamSearch.trim().toLocaleLowerCase()
    return team.filter((member) => !query || `${member.name} ${member.role}`.toLocaleLowerCase().includes(query))
  }, [team, teamSearch])
  const filteredUsers = useMemo(() => {
    const query = userSearch.trim().toLocaleLowerCase()
    return users.filter((item) => !query || `${item.name} ${item.username} ${item.email} ${item.role} ${item.accountStatus}`.toLocaleLowerCase().includes(query))
  }, [userSearch, users])
  const filteredPurchases = useMemo(() => {
    const query = purchaseSearch.trim().toLocaleLowerCase()
    return purchases.filter((item) => !query || `${item.userName} ${item.userEmail} ${item.gameTitle} ${item.platform}`.toLocaleLowerCase().includes(query))
  }, [purchaseSearch, purchases])
  const platformOptions = useMemo(() => [...new Set([
    ...commonPlatforms,
    ...games.flatMap((game) => splitListValues(game.platform)),
    ...form.platforms,
  ])].sort((a, b) => a.localeCompare(b)), [form.platforms, games])
  const genreOptions = useMemo(() => [...new Set([
    ...commonGenres,
    ...games.flatMap((game) => splitListValues(game.genre)),
    ...form.genres,
  ])].sort((a, b) => a.localeCompare(b)), [form.genres, games])

  useEffect(() => {
    const controller = new AbortController()
    Promise.all([
      api.adminGames(controller.signal),
      api.adminTeam(controller.signal),
      api.adminUsers(controller.signal),
      api.adminPurchases(controller.signal),
      api.adminCurrencyRates(controller.signal),
    ])
      .then(([gameResult, teamResult, userResult, purchaseResult, rateResult]) => {
        setGames(gameResult.games)
        setTeam(teamResult.members)
        setUsers(userResult.users)
        setPurchases(purchaseResult.purchases)
        setCurrencyRates(rateResult.rates)
        setCurrencyRateDrafts({
          AOA: '1',
          USD: rateResult.rates.find((rate) => rate.currency === 'USD')?.rateToAoa?.toString() ?? '',
          EUR: rateResult.rates.find((rate) => rate.currency === 'EUR')?.rateToAoa?.toString() ?? '',
        })
      })
      .catch((cause: unknown) => {
        if (cause instanceof DOMException && cause.name === 'AbortError') return
        setError(cause instanceof Error ? cause.message : 'Não foi possível carregar os dados administrativos.')
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })
    return () => controller.abort()
  }, [])

  function resetForm() {
    setEditingId(null)
    setGameFormOpen(false)
    setForm(initialForm)
    setCoverFile(null)
    setScreenshotFiles([])
    setExistingScreenshots([])
    setPlatformDraft('')
    setGenreDraft('')
  }

  function resetUserForm() {
    setEditingUserId(null)
    setUserForm(initialUserForm)
    setUserFormOpen(false)
  }

  function resetTeamForm() {
    setEditingTeamId(null)
    setTeamForm(initialTeamForm)
    setTeamImageFile(null)
    setTeamFormOpen(false)
  }

  function startEditingUser(user: AdminUser) {
    setEditingUserId(user.id)
    setUserForm({
      name: user.name,
      username: user.username,
      email: user.email,
      password: '',
      role: user.role,
      accountStatus: user.accountStatus,
    })
    setUserFormOpen(true)
    setError('')
    setMessage('')
  }

  function startEditing(game: AdminGame) {
    setEditingId(game.id)
    setGameFormOpen(true)
    setForm({
      title: game.title,
      platforms: splitListValues(game.platform),
      genres: splitListValues(game.genre),
      description: game.description ?? '',
      minimumRequirements: game.minimumRequirements ?? '',
      recommendedRequirements: game.recommendedRequirements ?? '',
      fileSize: game.fileSize ?? '',
      installationGuide: game.installationGuide ?? '',
      gameplayVideoUrl: game.gameplayVideoUrl ?? '',
      downloadUrl: game.downloadUrl ?? '',
      priceAoa: String(game.priceCents / 100),
      featured: game.featured,
      isActive: game.isActive,
    })
    setCoverFile(null)
    setScreenshotFiles([])
    setExistingScreenshots(game.screenshots ?? [])
    setPlatformDraft('')
    setGenreDraft('')
    setError('')
    setMessage('')
    requestAnimationFrame(() => {
      gameFormRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })
      gameFormRef.current?.querySelector<HTMLInputElement>('input:not([type="file"])')?.focus({ preventScroll: true })
    })
  }

  function startEditingTeamMember(member: AdminTeamMember) {
    setEditingTeamId(member.id)
    setTeamImageFile(null)
    setTeamForm({
      name: member.name,
      role: member.role,
      imageUrl: member.imageUrl ?? '',
    })
    setTeamFormOpen(true)
    setError('')
    setMessage('')
  }

  function toggleGameValue(field: 'platforms' | 'genres', value: string) {
    const currentValues = form[field]
    const isSelected = currentValues.some((item) => item.toLocaleLowerCase() === value.toLocaleLowerCase())
    const nextValues = isSelected
      ? currentValues.filter((item) => item.toLocaleLowerCase() !== value.toLocaleLowerCase())
      : [...currentValues, value]
    if (nextValues.join(', ').length > 100) {
      setError(field === 'platforms'
        ? 'As plataformas podem ocupar no máximo 100 caracteres no total.'
        : 'Os géneros podem ocupar no máximo 100 caracteres no total.')
      return
    }
    setForm((current) => ({ ...current, [field]: nextValues }))
    setError('')
  }

  function addCustomGameValue(field: 'platforms' | 'genres') {
    const value = (field === 'platforms' ? platformDraft : genreDraft).trim()
    if (!value) return
    if (value.includes(',')) {
      setError('Adiciona uma plataforma ou género de cada vez, sem vírgulas.')
      return
    }
    const currentValues = form[field]
    const alreadySelected = currentValues.some((item) => item.toLocaleLowerCase() === value.toLocaleLowerCase())
    const nextValues = alreadySelected ? currentValues : [...currentValues, value]
    if (nextValues.join(', ').length > 100) {
      setError(field === 'platforms'
        ? 'As plataformas podem ocupar no máximo 100 caracteres no total.'
        : 'Os géneros podem ocupar no máximo 100 caracteres no total.')
      return
    }
    setForm((current) => ({ ...current, [field]: nextValues }))
    if (field === 'platforms') setPlatformDraft('')
    else setGenreDraft('')
    setError('')
  }

  function handleCoverSelection(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setCoverFile(null)
      setError('A capa deve estar em formato JPG, PNG ou WEBP.')
      return
    }
    if (file.size > 8 * 1024 * 1024) {
      setCoverFile(null)
      setError('A capa não pode exceder 8 MB.')
      return
    }
    setCoverFile(file)
    setError('')
  }

  function handleScreenshotSelection(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files ?? [])
    event.target.value = ''
    if (files.length === 0) return
    if (screenshotFiles.length + files.length > 10) {
      setError('Podes carregar até 10 capturas de ecrã de cada vez.')
      return
    }
    if (files.some((file) => !['image/jpeg', 'image/png', 'image/webp'].includes(file.type))) {
      setError('As capturas devem estar em formato JPG, PNG ou WEBP.')
      return
    }
    if (files.some((file) => file.size > 8 * 1024 * 1024)) {
      setError('Cada captura não pode exceder 8 MB.')
      return
    }
    setScreenshotFiles((current) => [...current, ...files])
    setError('')
  }

  async function handleRemoveScreenshot(screenshot: GameScreenshot) {
    if (editingId === null) return
    setBusy(true)
    setError('')
    setMessage('')
    try {
      const result = await api.removeGameScreenshot(editingId, screenshot.id)
      setExistingScreenshots((current) => current.filter((item) => item.id !== screenshot.id))
      setGames((current) => current.map((game) => game.id === editingId
        ? { ...game, screenshots: (game.screenshots ?? []).filter((item) => item.id !== screenshot.id) }
        : game))
      if (result.warning) setMessage(result.warning)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Não foi possível remover a captura.')
    } finally {
      setBusy(false)
    }
  }

  async function handleSaveCurrencyRate(currency: CurrencyRate['currency']) {
    const rateToAoa = Number(currencyRateDrafts[currency])
    if (!Number.isFinite(rateToAoa) || rateToAoa <= 0) {
      setError('Indica uma taxa de câmbio positiva.')
      return
    }
    setBusy(true)
    setError('')
    setMessage('')
    try {
      const { rate } = await api.updateCurrencyRate(currency, rateToAoa)
      setCurrencyRates((current) => current.map((item) => item.currency === currency ? rate : item))
      await refreshRates()
      setMessage(`Taxa de ${currency} actualizada.`)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Não foi possível guardar a taxa de câmbio.')
    } finally {
      setBusy(false)
    }
  }

  function handleTeamImageSelection(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setTeamImageFile(null)
      setError('A fotografia deve estar em formato JPG, PNG ou WEBP.')
      return
    }
    if (file.size > 5 * 1024 * 1024) {
      setTeamImageFile(null)
      setError('A fotografia da equipa não pode exceder 5 MB.')
      return
    }
    setTeamImageFile(file)
    setError('')
  }

  async function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    setMessage('')
    const creating = editingId === null
    const price = Number(form.priceAoa)
    if (form.platforms.length === 0) {
      setError('Selecciona pelo menos uma plataforma.')
      return
    }
    if (!Number.isFinite(price) || price < 0 || price > 21474836.47) {
      setError('Indica um preço válido, igual ou superior a zero.')
      return
    }

    setBusy(true)
    try {
      const payload = {
        title: form.title,
        platform: form.platforms.join(', '),
        genre: form.genres.join(', '),
        description: form.description,
        minimumRequirements: form.minimumRequirements,
        recommendedRequirements: form.recommendedRequirements,
        fileSize: form.fileSize,
        installationGuide: form.installationGuide,
        gameplayVideoUrl: form.gameplayVideoUrl,
        downloadUrl: form.downloadUrl,
        priceCents: Math.round(price * 100),
        featured: form.featured,
        isActive: form.isActive,
      }
      const result = editingId === null
        ? await api.createGame(payload)
        : await api.updateGame(editingId, payload)

      setGames((current) => {
        const existing = current.some((game) => game.id === result.game.id)
        return existing
          ? current.map((game) => game.id === result.game.id ? { ...game, ...result.game } : game)
          : [...current, result.game].sort((a, b) => a.title.localeCompare(b.title))
      })
      if (coverFile) {
        try {
          const coverResult = await api.uploadGameCover(result.game.id, coverFile)
          setGames((current) => current.map((game) => game.id === result.game.id
            ? { ...game, coverUrl: coverResult.game.coverUrl }
            : game))
        } catch (cause) {
          setEditingId(result.game.id)
          setError(`Os dados do jogo foram guardados, mas a capa não foi carregada: ${cause instanceof Error ? cause.message : 'erro inesperado.'}`)
          return
        }
      }
      if (screenshotFiles.length > 0) {
        try {
          const screenshotResult = await api.uploadGameScreenshots(result.game.id, screenshotFiles)
          setExistingScreenshots((current) => [...current, ...screenshotResult.screenshots])
          setScreenshotFiles([])
          setGames((current) => current.map((game) => game.id === result.game.id
            ? { ...game, screenshots: [...(game.screenshots ?? []), ...screenshotResult.screenshots] }
            : game))
        } catch (cause) {
          setEditingId(result.game.id)
          setError(`Os dados do jogo foram guardados, mas as capturas não foram carregadas: ${cause instanceof Error ? cause.message : 'erro inesperado.'}`)
          return
        }
      }
      setMessage(creating ? 'Jogo adicionado ao catálogo.' : 'Jogo actualizado.')
      resetForm()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Não foi possível guardar o jogo.')
    } finally {
      setBusy(false)
    }
  }

  async function handleSaveTeamMember(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    setMessage('')
    const creating = editingTeamId === null
    setBusy(true)
    try {
      const payload = {
        name: teamForm.name.trim(),
        role: teamForm.role.trim(),
        imageUrl: teamForm.imageUrl.trim() || null,
      }
      const result = creating
        ? await api.createTeamMember(payload)
        : await api.updateTeamMember(editingTeamId, payload)

      let savedMember = result.member
      let imageWarning: string | null = null
      if (teamImageFile) {
        try {
          const imageResult = await api.uploadTeamMemberImage(savedMember.id, teamImageFile)
          savedMember = imageResult.member
          imageWarning = imageResult.warning
        } catch (cause) {
          setTeam((current) => upsertTeamMember(current, savedMember))
          if (creating) setEditingTeamId(savedMember.id)
          setError(`Os dados foram guardados, mas a fotografia não foi carregada: ${cause instanceof Error ? cause.message : 'erro inesperado.'}`)
          return
        }
      }
      setTeam((current) => upsertTeamMember(current, savedMember))
      const warning = result.warning || imageWarning
      setMessage(warning || (creating ? 'Membro adicionado à equipa.' : 'Membro da equipa actualizado.'))
      resetTeamForm()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Não foi possível guardar o membro da equipa.')
    } finally {
      setBusy(false)
    }
  }

  async function handleDeleteTeamMember(member: AdminTeamMember) {
    if (!window.confirm(`Remover "${member.name}" da página da equipa?`)) return
    setError('')
    setMessage('')
    setBusy(true)
    try {
      const result = await api.deleteTeamMember(member.id)
      setTeam((current) => current.filter((item) => item.id !== member.id))
      if (editingTeamId === member.id) resetTeamForm()
      setMessage(result.warning || 'Membro removido da equipa.')
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Não foi possível remover o membro da equipa.')
    } finally {
      setBusy(false)
    }
  }

  async function handleRemoveTeamMemberImage(member: AdminTeamMember) {
    if (!window.confirm(`Remover a fotografia de "${member.name}"?`)) return
    setError('')
    setMessage('')
    setBusy(true)
    try {
      const result = await api.removeTeamMemberImage(member.id)
      setTeam((current) => upsertTeamMember(current, result.member))
      if (editingTeamId === member.id) {
        setTeamForm((current) => ({ ...current, imageUrl: '' }))
        setTeamImageFile(null)
      }
      setMessage(result.warning || 'Fotografia removida.')
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Não foi possível remover a fotografia.')
    } finally {
      setBusy(false)
    }
  }

  async function handleDelete(game: AdminGame) {
    if (!window.confirm(`Apagar "${game.title}" do catálogo?`)) return
    setError('')
    setMessage('')
    setBusy(true)
    try {
      await api.deleteGame(game.id)
      setGames((current) => current.filter((item) => item.id !== game.id))
      if (editingId === game.id) resetForm()
      setMessage('Jogo apagado do catálogo.')
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Não foi possível apagar o jogo.')
    } finally {
      setBusy(false)
    }
  }

  async function handleCoverChange(event: ChangeEvent<HTMLInputElement>, game: AdminGame) {
    const file = event.target.files?.[0]
    if (!file) return
    setError('')
    setMessage('')
    setBusy(true)
    try {
      const result = await api.uploadGameCover(game.id, file)
      setGames((current) => current.map((item) => item.id === game.id ? { ...item, coverUrl: result.game.coverUrl } : item))
      setMessage(`Capa de "${game.title}" actualizada.`)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Não foi possível carregar a capa.')
    } finally {
      setBusy(false)
      event.target.value = ''
    }
  }

  async function handleSaveUser(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    setMessage('')
    const targetUserId = editingUserId
    if (targetUserId === currentUser?.id && userForm.role !== 'admin') {
      setError('Não podes remover o teu próprio acesso de administrador.')
      return
    }

    setBusy(true)
    try {
      const details = {
        name: userForm.username.trim(),
        username: userForm.username.trim(),
        email: userForm.email.trim(),
        role: userForm.role,
      }
      const result = targetUserId === null
        ? await api.createUser({ ...details, password: userForm.password })
        : await api.updateUser(targetUserId, {
            ...details,
            accountStatus: userForm.accountStatus,
            ...(userForm.password ? { password: userForm.password } : {}),
          })

      setUsers((current) => targetUserId === null
        ? [result.user, ...current]
        : current.map((item) => item.id === result.user.id ? result.user : item))
      setMessage(targetUserId === null ? 'Utilizador criado.' : 'Utilizador actualizado.')
      resetUserForm()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Não foi possível guardar o utilizador.')
    } finally {
      setBusy(false)
    }
  }

  async function handleDeleteUser(user: AdminUser) {
    if (user.id === currentUser?.id) {
      setError('Não podes apagar a tua própria conta enquanto estás a gerir a plataforma.')
      return
    }
    const confirmed = window.confirm(
      `Apagar a conta de "${user.username}"? Esta acção elimina permanentemente os dados da conta, as compras, as associações sociais, as sessões e o avatar.`
    )
    if (!confirmed) return

    setError('')
    setMessage('')
    setBusy(true)
    try {
      const result = await api.deleteUser(user.id)
      setUsers((current) => current.filter((item) => item.id !== user.id))
      if (editingUserId === user.id) resetUserForm()
      setMessage(result.warning ? `Utilizador apagado. ${result.warning}` : 'Utilizador e dados associados apagados.')
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Não foi possível apagar o utilizador.')
    } finally {
      setBusy(false)
    }
  }

  async function handleDeletePurchase(purchase: AdminPurchase) {
    if (!window.confirm(`Remover "${purchase.gameTitle}" da biblioteca de ${purchase.userName}?`)) return
    setError('')
    setMessage('')
    setBusy(true)
    try {
      await api.removeAdminPurchase(purchase.id)
      setPurchases((current) => current.filter((item) => item.id !== purchase.id))
      setGames((current) => current.map((game) => game.id === purchase.gameId
        ? { ...game, purchaseCount: Math.max(0, (game.purchaseCount ?? 0) - 1) }
        : game))
      setMessage('Jogo removido da biblioteca do utilizador.')
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Não foi possível remover o jogo da biblioteca.')
    } finally {
      setBusy(false)
    }
  }

  if (loading) return <section className="page-container page-section"><LoadingState label="A carregar a administração…" /></section>

  return (
    <section className="page-container page-section admin-page">
      <div className="page-intro">
        <span className="eyebrow">GESTÃO DA PLATAFORMA</span>
        <h1>Painel <span>administrativo.</span></h1>
        <p>Gere o catálogo, a equipa e as contas de utilizadores; consulta também o histórico de aquisições.</p>
      </div>

      {error && <ErrorState message={error} />}
      {message && <div className="inline-success" role="status"><Check size={17} />{message}</div>}

      <div className="admin-tabs" role="tablist" aria-label="Secções administrativas">
        <button type="button" role="tab" aria-selected={tab === 'games'} onClick={() => setTab('games')}>Jogos ({games.length})</button>
        <button type="button" role="tab" aria-selected={tab === 'team'} onClick={() => setTab('team')}>Equipa ({team.length})</button>
        <button type="button" role="tab" aria-selected={tab === 'users'} onClick={() => setTab('users')}>Utilizadores ({users.length})</button>
        <button type="button" role="tab" aria-selected={tab === 'purchases'} onClick={() => setTab('purchases')}>Aquisições ({purchases.length})</button>
        <button type="button" role="tab" aria-selected={tab === 'payments'} onClick={() => setTab('payments')}>Moedas e pagamentos</button>
        <button type="button" role="tab" aria-selected={tab === 'analytics'} onClick={() => setTab('analytics')}>Métricas da loja</button>
      </div>

      {tab === 'games' && (
        <div className="admin-section">
          <div className="admin-section-heading">
            <div><h2>Catálogo de jogos</h2><p>Os jogos activos aparecem na loja pública.</p></div>
            <button className="button button-accent" type="button" onClick={() => { resetForm(); setGameFormOpen(true); setError(''); setMessage('') }}>
              <Plus size={17} /> Novo jogo
            </button>
          </div>

          {gameFormOpen && <form className="admin-game-form admin-game-editor" ref={gameFormRef} onSubmit={handleSave}>
            <div className="admin-form-heading">
              <h3>{editingId === null ? 'Adicionar jogo' : 'Editar jogo'}</h3>
              <button className="icon-button" type="button" aria-label="Fechar formulário" onClick={resetForm}><X size={18} /></button>
            </div>
            <div className="admin-form-grid">
              <label className="form-field">Título
                <input value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} maxLength={255} required />
              </label>
              <fieldset className="admin-selection-field">
                <legend>Plataformas <span>({form.platforms.length} seleccionadas)</span></legend>
                <div className="admin-selection-options">
                  {platformOptions.map((platform) => {
                    const selected = form.platforms.includes(platform)
                    return <button className={`admin-selection-box${selected ? ' is-selected' : ''}`} type="button" key={platform} aria-pressed={selected} onClick={() => toggleGameValue('platforms', platform)}>{platform}</button>
                  })}
                </div>
                <div className="admin-selection-add">
                  <input value={platformDraft} onChange={(event) => setPlatformDraft(event.target.value)} maxLength={100} placeholder="Outra plataforma" aria-label="Outra plataforma" />
                  <button className="button button-outline button-small" type="button" onClick={() => addCustomGameValue('platforms')}><Plus size={14} /> Adicionar</button>
                </div>
                <small>Clica numa ou mais caixas; podes adicionar uma opção personalizada.</small>
              </fieldset>
              <fieldset className="admin-selection-field">
                <legend>Géneros <span>({form.genres.length} seleccionados)</span></legend>
                <div className="admin-selection-options">
                  {genreOptions.map((genre) => {
                    const selected = form.genres.includes(genre)
                    return <button className={`admin-selection-box${selected ? ' is-selected' : ''}`} type="button" key={genre} aria-pressed={selected} onClick={() => toggleGameValue('genres', genre)}>{genre}</button>
                  })}
                </div>
                <div className="admin-selection-add">
                  <input value={genreDraft} onChange={(event) => setGenreDraft(event.target.value)} maxLength={100} placeholder="Outro género" aria-label="Outro género" />
                  <button className="button button-outline button-small" type="button" onClick={() => addCustomGameValue('genres')}><Plus size={14} /> Adicionar</button>
                </div>
                <small>Clica nas caixas para seleccionar vários géneros.</small>
              </fieldset>
              <label className="form-field">Preço (Kz)
                <input type="number" min="0" max="21474836.47" step="0.01" value={form.priceAoa} onChange={(event) => setForm({ ...form, priceAoa: event.target.value })} required />
              </label>
              <label className="form-field admin-description">Descrição
                <textarea value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} maxLength={5000} rows={3} />
              </label>
              <label className="form-field admin-description">Requisitos mínimos
                <textarea value={form.minimumRequirements} onChange={(event) => setForm({ ...form, minimumRequirements: event.target.value })} maxLength={5000} rows={4} placeholder="Sistema operativo, processador, memória, placa gráfica e armazenamento" />
              </label>
              <label className="form-field admin-description">Requisitos recomendados
                <textarea value={form.recommendedRequirements} onChange={(event) => setForm({ ...form, recommendedRequirements: event.target.value })} maxLength={5000} rows={4} placeholder="Sistema operativo, processador, memória, placa gráfica e armazenamento" />
              </label>
              <label className="form-field">Tamanho do jogo
                <input value={form.fileSize} onChange={(event) => setForm({ ...form, fileSize: event.target.value })} maxLength={80} placeholder="Ex.: 120 GB" />
              </label>
              <label className="form-field">URL do vídeo de gameplay
                <input type="url" value={form.gameplayVideoUrl} onChange={(event) => setForm({ ...form, gameplayVideoUrl: event.target.value })} maxLength={1000} placeholder="https://www.youtube.com/watch?v=…" />
                <small>Apenas URLs HTTPS de YouTube ou Vimeo.</small>
              </label>
              <label className="form-field admin-description">URL de download do jogo
                <input type="url" value={form.downloadUrl} onChange={(event) => setForm({ ...form, downloadUrl: event.target.value })} maxLength={1000} placeholder="https://..." />
                <small>Apenas URLs HTTPS. Jogos grátis ficam acessíveis publicamente; jogos pagos só depois da aquisição.</small>
              </label>
              <label className="form-field admin-description">Guia de instalação
                <textarea value={form.installationGuide} onChange={(event) => setForm({ ...form, installationGuide: event.target.value })} maxLength={10000} rows={5} placeholder="Indica os passos de instalação do jogo." />
              </label>
              <div className="admin-screenshot-manager">
                <label className="form-field">Capturas de ecrã
                  <input type="file" accept="image/png,image/jpeg,image/webp" multiple disabled={busy} onChange={handleScreenshotSelection} />
                  <small>JPG, PNG ou WEBP; até 10 capturas de 8 MB cada.</small>
                </label>
                {screenshotFiles.length > 0 && (
                  <ul className="admin-screenshot-queue">
                    {screenshotFiles.map((file, index) => (
                      <li key={`${file.name}-${file.lastModified}-${index}`}>
                        <span>{file.name}</span>
                        <button className="icon-button" type="button" aria-label={`Remover ${file.name} da fila`} onClick={() => setScreenshotFiles((current) => current.filter((_, itemIndex) => itemIndex !== index))}><X size={15} /></button>
                      </li>
                    ))}
                  </ul>
                )}
                {existingScreenshots.length > 0 && (
                  <div className="admin-existing-screenshots">
                    {existingScreenshots.map((screenshot) => (
                      <div key={screenshot.id}>
                        <img src={screenshot.imageUrl} alt="Captura de ecrã do jogo" loading="lazy" />
                        <button className="icon-button" type="button" aria-label="Remover captura de ecrã" disabled={busy} onClick={() => handleRemoveScreenshot(screenshot)}><Trash2 size={14} /></button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
              <label className="form-field admin-cover-field">Imagem da capa (opcional)
                <input type="file" accept="image/png,image/jpeg,image/webp" disabled={busy} onChange={handleCoverSelection} />
                <small>{coverFile ? `Imagem seleccionada: ${coverFile.name}` : 'JPG, PNG ou WEBP; máximo de 8 MB.'}</small>
              </label>
            </div>
            <div className="admin-form-options">
              <label><input type="checkbox" checked={form.featured} onChange={(event) => setForm({ ...form, featured: event.target.checked })} /> Destacar na loja</label>
              <label><input type="checkbox" checked={form.isActive} onChange={(event) => setForm({ ...form, isActive: event.target.checked })} /> Activo no catálogo</label>
              <button className="button button-outline" type="button" disabled={busy} onClick={resetForm}>Cancelar</button>
              <button className="button button-accent" type="submit" disabled={busy}><Save size={16} />{busy ? 'A guardar…' : 'Guardar jogo'}</button>
            </div>
          </form>}

          {games.length === 0 ? (
            <EmptyState title="Catálogo vazio" message="Clica em «Novo jogo» para adicionar o primeiro título." />
          ) : (
            <>
              <GameViewControls
                query={gameSearch}
                onQueryChange={setGameSearch}
                view={gameView}
                onViewChange={setGameView}
                placeholder="Pesquisar título, plataforma ou género"
              />
              {filteredGames.length === 0
                ? <EmptyState title="Não encontrámos resultados" message="Experimenta pesquisar por outro título, plataforma ou género." />
                : <div className={`admin-game-list${gameView === 'grid' ? ' is-grid' : ''}`}>
              {filteredGames.map((game) => (
                <article className="admin-game-row" key={game.id}>
                  <GameArtwork game={game} />
                  <div className="admin-game-info">
                    <span className={`admin-status${game.isActive ? '' : ' is-inactive'}`}>{game.isActive ? 'Activo' : 'Inactivo'}</span>
                    <h3>{game.title}</h3>
                    <p>{game.platform}{game.genre ? ` · ${game.genre}` : ''}</p>
                    <small>{formatPrice(game.priceCents)} · {game.purchaseCount ?? 0} aquisições</small>
                  </div>
                  <div className="admin-game-actions">
                    <label className={`button button-outline button-small${busy ? ' is-disabled' : ''}`}>
                      <Camera size={15} /> Capa
                      <input type="file" accept="image/png,image/jpeg,image/webp" disabled={busy} onChange={(event) => handleCoverChange(event, game)} />
                    </label>
                    <button className="button button-outline button-small" type="button" disabled={busy} onClick={() => startEditing(game)}><Edit3 size={15} /> Editar</button>
                    <button className="button button-danger button-small" type="button" disabled={busy || (game.purchaseCount ?? 0) > 0} title={(game.purchaseCount ?? 0) > 0 ? 'Desactiva o jogo para preservar aquisições existentes.' : 'Apagar jogo'} onClick={() => handleDelete(game)}><Trash2 size={15} /> Apagar</button>
                  </div>
                </article>
              ))}
                </div>}
            </>
          )}
        </div>
      )}

      {tab === 'team' && (
        <div className="admin-section">
          <div className="admin-section-heading">
            <div><h2>Página da equipa</h2><p>Adiciona, edita ou remove as pessoas apresentadas na página pública.</p></div>
            <button className="button button-accent" type="button" disabled={busy} onClick={() => {
              resetTeamForm()
              setTeamFormOpen(true)
              setError('')
              setMessage('')
            }}>
              <Plus size={17} /> Novo membro
            </button>
          </div>
          {teamFormOpen && (
            <form className="admin-game-form" onSubmit={handleSaveTeamMember}>
              <div className="admin-form-heading">
                <h3>{editingTeamId === null ? 'Adicionar membro' : 'Editar membro'}</h3>
                <button className="icon-button" type="button" aria-label="Fechar formulário" onClick={resetTeamForm}><X size={18} /></button>
              </div>
              <div className="admin-form-grid">
                <label className="form-field">Nome
                  <input value={teamForm.name} onChange={(event) => setTeamForm({ ...teamForm, name: event.target.value })} maxLength={255} required />
                </label>
                <label className="form-field">Cargo ou função
                  <input value={teamForm.role} onChange={(event) => setTeamForm({ ...teamForm, role: event.target.value })} maxLength={150} required />
                </label>
                <label className="form-field">Caminho ou URL da fotografia
                  <input value={teamForm.imageUrl} onChange={(event) => setTeamForm({ ...teamForm, imageUrl: event.target.value })} maxLength={500} placeholder="/frontend/IMG/fotografia.jpg ou https://…" />
                  <small>Opcional. Aceita /frontend/IMG/ ou HTTPS público.</small>
                </label>
                <label className="form-field">Carregar fotografia
                  <input type="file" accept="image/png,image/jpeg,image/webp" disabled={busy} onChange={handleTeamImageSelection} />
                  <small>{teamImageFile ? `Nova fotografia: ${teamImageFile.name}` : 'JPG, PNG ou WEBP; máximo de 5 MB.'}</small>
                </label>
              </div>
              {teamForm.imageUrl && (
                <div className="admin-team-image-preview">
                  <img src={teamForm.imageUrl} alt="Fotografia actual do membro" />
                  <div><strong>Fotografia actual</strong><small>Será substituída se carregares uma nova imagem.</small></div>
                  <button className="button button-outline button-small" type="button" onClick={() => {
                    setTeamForm({ ...teamForm, imageUrl: '' })
                    setTeamImageFile(null)
                  }}>Limpar</button>
                </div>
              )}
              <div className="admin-form-options">
                <button className="button button-outline" type="button" disabled={busy} onClick={resetTeamForm}>Cancelar</button>
                <button className="button button-accent" type="submit" disabled={busy}><Save size={16} />{busy ? 'A guardar…' : 'Guardar membro'}</button>
              </div>
            </form>
          )}
          {team.length > 0 && (
            <GameViewControls query={teamSearch} onQueryChange={setTeamSearch} view={teamView} onViewChange={setTeamView} placeholder="Pesquisar membro ou função" />
          )}
          {team.length === 0
            ? <EmptyState title="A página da equipa está vazia" message="Adiciona o primeiro membro para o apresentar na página pública." />
            : filteredTeam.length === 0
              ? <EmptyState title="Não encontrámos resultados" message="Pesquisa por outro nome ou função." />
              : <div className={`admin-team-list${teamView === 'grid' ? ' is-grid' : ''}`}>
              {filteredTeam.map((member) => (
                <article className="admin-team-row" key={member.id}>
                  {member.imageUrl
                    ? <img src={member.imageUrl} alt="" loading="lazy" />
                    : <div className="team-avatar-placeholder" aria-hidden="true">{member.name.split(' ').map((part) => part[0]).slice(0, 2).join('')}</div>}
                  <div className="admin-game-info"><h3>{member.name}</h3><p>{member.role}</p></div>
                  <div className="admin-game-actions">
                    <button className="button button-outline button-small" type="button" disabled={busy} onClick={() => startEditingTeamMember(member)}><Edit3 size={15} /> Editar</button>
                    {member.imageUrl && <button className="button button-outline button-small" type="button" disabled={busy} onClick={() => handleRemoveTeamMemberImage(member)}><X size={15} /> Remover fotografia</button>}
                    <button className="button button-danger button-small" type="button" disabled={busy} onClick={() => handleDeleteTeamMember(member)}><Trash2 size={15} /> Remover</button>
                  </div>
                </article>
              ))}
              </div>}
        </div>
      )}

      {tab === 'users' && (
        <div className="admin-section">
          <div className="admin-section-heading">
            <div><h2>Utilizadores</h2><p>Só administradores podem alterar permissões. A última conta admin não pode ser removida nem despromovida.</p></div>
            <button className="button button-accent" type="button" disabled={busy} onClick={() => {
              resetUserForm()
              setUserFormOpen(true)
              setError('')
              setMessage('')
            }}>
              <Plus size={17} /> Novo utilizador
            </button>
          </div>
          {userFormOpen && (
            <form className="admin-game-form" onSubmit={handleSaveUser}>
              <div className="admin-form-heading">
                <h3>{editingUserId === null ? 'Criar utilizador' : 'Editar utilizador'}</h3>
                <button className="icon-button" type="button" aria-label="Cancelar edição" onClick={resetUserForm}><X size={18} /></button>
              </div>
              <div className="admin-form-grid">
                <label className="form-field">Nome de utilizador
                  <input value={userForm.username} onChange={(event) => setUserForm({ ...userForm, username: event.target.value })} minLength={2} maxLength={32} required />
                </label>
                <label className="form-field">E-mail
                  <input type="email" autoComplete="email" value={userForm.email} onChange={(event) => setUserForm({ ...userForm, email: event.target.value })} required />
                </label>
                <label className="form-field">Permissão
                  <select value={userForm.role} onChange={(event) => setUserForm({ ...userForm, role: event.target.value === 'admin' ? 'admin' : 'user' })}>
                    <option value="user">Utilizador</option>
                    <option value="admin">Administrador</option>
                  </select>
                </label>
                {editingUserId !== null && (
                  <label className="form-field">Estado da conta
                    <select
                      value={userForm.accountStatus}
                      onChange={(event) => setUserForm({ ...userForm, accountStatus: event.target.value === 'deactivated' ? 'deactivated' : 'active' })}
                    >
                      <option value="active">Activa</option>
                      <option value="deactivated">Desactivada</option>
                    </select>
                  </label>
                )}
                <label className="form-field">Senha {editingUserId !== null && '(opcional)'}
                  <PasswordInput
                    autoComplete="new-password"
                    value={userForm.password}
                    onChange={(event) => setUserForm({ ...userForm, password: event.target.value })}
                    minLength={8}
                    maxLength={128}
                    required={editingUserId === null}
                  />
                  <small>{editingUserId === null ? 'Usa entre 8 e 128 caracteres.' : 'Deixa em branco para manter a senha actual.'}</small>
                </label>
              </div>
              <div className="admin-form-options">
                <button className="button button-outline" type="button" disabled={busy} onClick={resetUserForm}>Cancelar</button>
                <button className="button button-accent" type="submit" disabled={busy}><Save size={16} />{busy ? 'A guardar…' : 'Guardar utilizador'}</button>
              </div>
            </form>
          )}
          {users.length > 0 && (
            <GameViewControls query={userSearch} onQueryChange={setUserSearch} view={userView} onViewChange={setUserView} placeholder="Pesquisar nome, utilizador ou e-mail" />
          )}
          {users.length === 0
            ? <EmptyState title="Sem utilizadores" message="Cria a primeira conta através do formulário." />
            : filteredUsers.length === 0
              ? <EmptyState title="Não encontrámos resultados" message="Pesquisa por outro nome, utilizador ou e-mail." />
              : userView === 'grid'
                ? <div className="admin-user-grid">
                    {filteredUsers.map((item) => (
                      <article className="admin-user-card" key={item.id}>
                        <div className="admin-user-card-heading">
                          {item.avatarUrl
                            ? <img src={item.avatarUrl} alt="" />
                            : <span aria-hidden="true">{item.name.split(' ').map((part) => part[0]).slice(0, 2).join('')}</span>}
                          <span className="admin-status">{item.role === 'admin' ? 'Administrador' : 'Utilizador'}</span>
                        </div>
                        <h3>{item.name}</h3>
                        <p>@{item.username}</p>
                        <p className="admin-user-email">{item.email}</p>
                        <span className={`admin-status${item.accountStatus === 'deactivated' ? ' is-inactive' : ''}`}>
                          Conta {item.accountStatus === 'active' ? 'activa' : 'desactivada'}
                        </span>
                        {item.deactivatedAt && <small className="admin-user-deactivated">Desactivada em {formatDate(item.deactivatedAt)}</small>}
                        <div className="admin-game-actions">
                          <button className="button button-outline button-small" type="button" disabled={busy} onClick={() => startEditingUser(item)}><Edit3 size={14} /> Editar</button>
                          <button className="button button-danger button-small" type="button" disabled={busy || item.id === currentUser?.id} title={item.id === currentUser?.id ? 'Não podes apagar a tua própria conta.' : 'Apagar esta conta e todos os dados associados.'} onClick={() => handleDeleteUser(item)}><Trash2 size={14} /> Apagar</button>
                        </div>
                      </article>
                    ))}
                  </div>
                : <div className="admin-table-wrap"><table className="admin-table">
                    <thead><tr><th>Nome</th><th>Utilizador</th><th>E-mail</th><th>Permissão</th><th>Estado da conta</th><th>Acções</th></tr></thead>
                    <tbody>{filteredUsers.map((item) => (
                      <tr key={item.id}>
                        <td>{item.name}</td>
                        <td>@{item.username}</td>
                        <td>{item.email}</td>
                        <td><span className="admin-status">{item.role === 'admin' ? 'Administrador' : 'Utilizador'}</span></td>
                        <td>
                          <span className={`admin-status${item.accountStatus === 'deactivated' ? ' is-inactive' : ''}`}>
                            {item.accountStatus === 'active' ? 'Activa' : 'Desactivada'}
                          </span>
                          {item.deactivatedAt && <small className="admin-user-deactivated">{formatDate(item.deactivatedAt)}</small>}
                        </td>
                        <td>
                          <div className="admin-user-actions">
                            <button className="button button-outline button-small" type="button" disabled={busy} onClick={() => startEditingUser(item)}><Edit3 size={14} /> Editar</button>
                            <button className="button button-danger button-small" type="button" disabled={busy || item.id === currentUser?.id} title={item.id === currentUser?.id ? 'Não podes apagar a tua própria conta.' : 'Apagar esta conta e todos os dados associados.'} onClick={() => handleDeleteUser(item)}><Trash2 size={14} /> Apagar</button>
                          </div>
                        </td>
                      </tr>
                    ))}</tbody>
                  </table></div>}
        </div>
      )}

      {tab === 'purchases' && (
        <div className="admin-section">
          <div className="admin-section-heading"><div><h2>Aquisições</h2><p>Consulta ou remove jogos das bibliotecas dos utilizadores.</p></div></div>
          {purchases.length > 0 && (
            <GameViewControls query={purchaseSearch} onQueryChange={setPurchaseSearch} view={purchaseView} onViewChange={setPurchaseView} placeholder="Pesquisar utilizador, jogo ou plataforma" />
          )}
          {purchases.length === 0
            ? <EmptyState title="Sem aquisições" message="As aquisições registadas aparecerão aqui." />
            : filteredPurchases.length === 0
              ? <EmptyState title="Não encontrámos resultados" message="Pesquisa por outro utilizador, jogo ou plataforma." />
              : purchaseView === 'grid'
                ? <div className="admin-purchase-grid">
                    {filteredPurchases.map((item) => (
                      <article className="admin-purchase-card" key={item.id}>
                        <div className="admin-purchase-card-heading">
                          <span className="admin-status">{formatPrice(item.priceCents)}</span>
                          <span>{formatDate(item.acquiredAt)}</span>
                        </div>
                        <h3>{item.gameTitle}</h3>
                        <p>Plataforma adquirida: <strong>{item.platform}</strong></p>
                        <div className="admin-purchase-user"><strong>{item.userName}</strong><span>{item.userEmail}</span></div>
                        <button className="button button-danger button-small" type="button" disabled={busy} onClick={() => handleDeletePurchase(item)}><Trash2 size={14} /> Remover</button>
                      </article>
                    ))}
                  </div>
                : <div className="admin-table-wrap"><table className="admin-table">
                    <thead><tr><th>Utilizador</th><th>Jogo</th><th>Preço</th><th>Data</th><th>Acção</th></tr></thead>
                    <tbody>{filteredPurchases.map((item) => (
                      <tr key={item.id}>
                        <td>{item.userName}<small>{item.userEmail}</small></td>
                        <td>{item.gameTitle}<small>Plataforma adquirida: {item.platform}</small></td>
                        <td>{formatPrice(item.priceCents)}</td>
                        <td>{formatDate(item.acquiredAt)}</td>
                        <td><button className="button button-danger button-small" type="button" disabled={busy} onClick={() => handleDeletePurchase(item)}><Trash2 size={14} /> Remover</button></td>
                      </tr>
                    ))}</tbody>
                  </table></div>}
        </div>
      )}

      {tab === 'analytics' && (
        <div className="admin-section">
          {analyticsError && <ErrorState message={analyticsError} />}
          {analytics ? <GameAnalyticsPanel summary={analytics} heading="Desempenho da loja" /> : !analyticsError && <LoadingState label="A carregar métricas…" />}
        </div>
      )}

      {tab === 'payments' && (
        <div className="admin-section admin-payment-settings">
          <div className="admin-section-heading">
            <div><h2>Moedas e checkout</h2><p>As taxas são introduzidas manualmente e usadas para apresentar preços. Não existe processamento de pagamentos reais.</p></div>
          </div>
          <div className="currency-rate-list">
            {currencyRates.map((rate) => (
              <form className="currency-rate-card" key={rate.currency} onSubmit={(event) => {
                event.preventDefault()
                void handleSaveCurrencyRate(rate.currency)
              }}>
                <div>
                  <strong>{rate.currency}</strong>
                  <p>{rate.currency === 'AOA' ? 'Moeda base; taxa fixa.' : `Quantos Kz correspondem a 1 ${rate.currency}.`}</p>
                  {rate.updatedAt && <small>Actualizada: {formatDate(rate.updatedAt)}</small>}
                </div>
                <label className="form-field">Taxa para AOA
                  <input
                    type="number"
                    min={rate.currency === 'AOA' ? 1 : 0.000001}
                    max="1000000000"
                    step="0.000001"
                    value={currencyRateDrafts[rate.currency]}
                    disabled={rate.currency === 'AOA' || busy}
                    onChange={(event) => setCurrencyRateDrafts((current) => ({ ...current, [rate.currency]: event.target.value }))}
                    required
                  />
                </label>
                <button className="button button-outline" type="submit" disabled={rate.currency === 'AOA' || busy || !currencyRateDrafts[rate.currency]}>
                  <Save size={16} /> Guardar taxa
                </button>
              </form>
            ))}
          </div>
          <div className="simulated-payment-methods">
            <h3>Métodos disponíveis no checkout simulado</h3>
            <p>Multicaixa Express, Referência Multicaixa / ATM, Unitel Money, Afrimoney, PayPay AO, Visa, Mastercard, PayPal e transferência bancária.</p>
            <small>O utilizador não fornece dados de cartão, referências bancárias nem credenciais de pagamento.</small>
          </div>
        </div>
      )}
    </section>
  )
}
