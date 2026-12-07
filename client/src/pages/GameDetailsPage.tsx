import {
  ArrowDownToLine,
  ArrowLeft,
  ArrowRight,
  Check,
  Eye,
  HardDrive,
  Heart,
  LibraryBig,
  MessageCircle,
  Pencil,
  PlayCircle,
  Send,
  ShoppingCart,
  ThumbsDown,
  ThumbsUp,
  Trash2,
  X,
} from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import GameCard, { GameArtwork } from '../components/GameCard'
import { ErrorState, LoadingState } from '../components/Feedback'
import PlatformPicker from '../components/PlatformPicker'
import PlatformIcon from '../components/PlatformIcon'
import { useAuth } from '../context/AuthContext'
import { useCurrency } from '../context/CurrencyContext'
import { api } from '../services/api'
import type { CartItem, Game, GameComment } from '../types'
import { splitListValues } from '../utils/listValues'

const animationHintedUsers = new Set<number>()

function getGameplayEmbedUrl(value: string) {
  try {
    const url = new URL(value)
    if (['youtube.com', 'www.youtube.com'].includes(url.hostname)) {
      const id = url.searchParams.get('v')
        ?? url.pathname.match(/^\/embed\/([A-Za-z0-9_-]+)/)?.[1]
      return id ? `https://www.youtube-nocookie.com/embed/${encodeURIComponent(id)}` : null
    }
    if (['youtu.be', 'www.youtu.be'].includes(url.hostname)) {
      const id = url.pathname.slice(1)
      return id ? `https://www.youtube-nocookie.com/embed/${encodeURIComponent(id)}` : null
    }
    if (['vimeo.com', 'www.vimeo.com', 'player.vimeo.com'].includes(url.hostname)) {
      const id = url.pathname.match(/\/(?:video\/)?(\d+)/)?.[1]
      return id ? `https://player.vimeo.com/video/${id}` : null
    }
  } catch {
    return null
  }
  return null
}

function formatCommentDate(value: string) {
  return new Intl.DateTimeFormat('pt-AO', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value))
}

function recommendGames(currentGame: Game, games: Game[]) {
  const currentGenres = new Set(splitListValues(currentGame.genre).map((genre) => genre.toLocaleLowerCase()))
  const currentPlatforms = new Set(splitListValues(currentGame.platform).map((platform) => platform.toLocaleLowerCase()))

  const seenTitles = new Set<string>()
  return games
    .filter((game) => game.id !== currentGame.id && game.title.toLocaleLowerCase() !== currentGame.title.toLocaleLowerCase())
    .map((game) => {
      const sharedGenres = splitListValues(game.genre).filter((genre) => currentGenres.has(genre.toLocaleLowerCase())).length
      const sharedPlatforms = splitListValues(game.platform).filter((platform) => currentPlatforms.has(platform.toLocaleLowerCase())).length
      return { game, score: sharedGenres * 3 + sharedPlatforms * 2 + (game.featured ? 1 : 0) }
    })
    .sort((left, right) => right.score - left.score || left.game.title.localeCompare(right.game.title))
    .filter(({ game }) => {
      const title = game.title.toLocaleLowerCase()
      if (seenTitles.has(title)) return false
      seenTitles.add(title)
      return true
    })
    .slice(0, 4)
    .map(({ game }) => game)
}

export default function GameDetailsPage() {
  const { slug = '' } = useParams()
  const { user } = useAuth()
  const { currency, currencies, error: currencyError, formatPrice, setCurrency } = useCurrency()
  const location = useLocation()
  const navigate = useNavigate()
  const fromLibrary = location.pathname.startsWith('/library/games/')
  const backPath = fromLibrary ? '/library' : '/store'
  const [game, setGame] = useState<Game | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [selectedPlatform, setSelectedPlatform] = useState('')
  const [purchaseChoice, setPurchaseChoice] = useState<'buy' | 'cart' | null>(null)
  const [acquiringFree, setAcquiringFree] = useState(false)
  const [ownedAcquisitions, setOwnedAcquisitions] = useState<Game[]>([])
  const [downloadPlatform, setDownloadPlatform] = useState('')
  const [showAnimationHint, setShowAnimationHint] = useState(false)
  const [comments, setComments] = useState<GameComment[]>([])
  const [cartItems, setCartItems] = useState<CartItem[]>([])
  const [cartLoading, setCartLoading] = useState(false)
  const [cartError, setCartError] = useState('')
  const [actionPrompt, setActionPrompt] = useState<'cart' | 'favorites' | null>(null)
  const [actionPromptKey, setActionPromptKey] = useState(0)
  const [actionPromptCountdown, setActionPromptCountdown] = useState(5)
  const [recommendations, setRecommendations] = useState<Game[]>([])
  const [recommendationsError, setRecommendationsError] = useState('')
  const [commentDraft, setCommentDraft] = useState('')
  const [editingCommentId, setEditingCommentId] = useState<number | null>(null)
  const [commentEditDraft, setCommentEditDraft] = useState('')
  const [busy, setBusy] = useState(false)
  const [socialError, setSocialError] = useState('')
  const [socialMessage, setSocialMessage] = useState('')
  const [viewCount, setViewCount] = useState<number | null>(null)
  const viewRecordedFor = useRef('')

  useEffect(() => {
    const controller = new AbortController()
    setLoading(true)
    setError('')
    setSocialError('')
    setSocialMessage('')
    setViewCount(null)
    Promise.all([
      api.game(slug, controller.signal),
      user ? api.library(controller.signal) : Promise.resolve({ games: [] as Game[] }),
      api.gameComments(slug, controller.signal),
    ])
      .then(([{ game: result }, { games: libraryGames }, { comments: gameComments }]) => {
        setGame(result)
        setComments(gameComments)
        const acquisitions = libraryGames.filter((item) => item.id === result.id)
        setOwnedAcquisitions(acquisitions)
        setDownloadPlatform(acquisitions[0]?.platform ?? '')
        const availablePlatforms = splitListValues(result.platform)
        setSelectedPlatform(availablePlatforms.find((platform) =>
          !acquisitions.some((item) => item.platform === platform)
        ) ?? availablePlatforms[0] ?? '')
      })
      .catch((cause: unknown) => {
        if (cause instanceof DOMException && cause.name === 'AbortError') return
        setError(cause instanceof Error ? cause.message : 'Erro inesperado.')
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })
    return () => controller.abort()
  }, [slug, user?.id])

  useEffect(() => {
    if (!slug || viewRecordedFor.current === slug) return
    viewRecordedFor.current = slug
    api.recordGameView(slug)
      .then(({ viewCount: updatedCount }) => setViewCount(updatedCount))
      .catch((cause: unknown) => {
        setSocialError(cause instanceof Error
          ? `Não foi possível actualizar as visualizações: ${cause.message}`
          : 'Não foi possível actualizar as visualizações.')
      })
  }, [slug])

  useEffect(() => {
    if (!game) return
    const controller = new AbortController()
    setRecommendations([])
    setRecommendationsError('')
    api.games(controller.signal)
      .then(({ games }) => setRecommendations(recommendGames(game, games)))
      .catch((cause: unknown) => {
        if (cause instanceof DOMException && cause.name === 'AbortError') return
        setRecommendationsError(cause instanceof Error
          ? `Não foi possível carregar as recomendações: ${cause.message}`
          : 'Não foi possível carregar as recomendações.')
      })
    return () => controller.abort()
  }, [game?.id, game?.genre, game?.platform])

  useEffect(() => {
    if (!user) {
      setCartItems([])
      setCartLoading(false)
      setCartError('')
      return
    }
    const controller = new AbortController()
    setCartItems([])
    setCartLoading(true)
    setCartError('')
    api.cart(controller.signal)
      .then(({ items }) => setCartItems(items))
      .catch((cause: unknown) => {
        if (cause instanceof DOMException && cause.name === 'AbortError') return
        setCartError(cause instanceof Error ? cause.message : 'Não foi possível verificar o carrinho.')
      })
      .finally(() => {
        if (!controller.signal.aborted) setCartLoading(false)
      })
    return () => controller.abort()
  }, [user?.id])

  useEffect(() => {
    if (!game || cartLoading) return
    const existingCartItem = cartItems.find((item) => item.gameId === game.id)
    if (existingCartItem) setSelectedPlatform(existingCartItem.platform)
  }, [game?.id, cartItems, cartLoading])

  useEffect(() => {
    if (!actionPrompt) return
    setActionPromptCountdown(5)
    const countdown = window.setInterval(() => setActionPromptCountdown((current) => Math.max(0, current - 1)), 1000)
    const timeout = window.setTimeout(() => setActionPrompt(null), 5000)
    return () => {
      window.clearInterval(countdown)
      window.clearTimeout(timeout)
    }
  }, [actionPrompt, actionPromptKey])

  function showActionPrompt(prompt: 'cart' | 'favorites') {
    setActionPrompt(prompt)
    setActionPromptKey((current) => current + 1)
  }

  const availablePlatforms = game ? splitListValues(game.platform) : []
  const ownedPlatforms = [...new Set(ownedAcquisitions.map((acquisition) => acquisition.platform).filter(Boolean))]
  const isOwnedOnSelectedPlatform = ownedPlatforms.some((platform) => platform.toLocaleLowerCase() === selectedPlatform.toLocaleLowerCase())
  const selectedCartItem = cartItems.find((item) => item.gameId === game?.id && item.platform === selectedPlatform)
  const platformAnimationEnabled = user?.platformAnimationEnabled ?? true

  function requireLogin() {
    if (user) return true
    navigate('/login', { state: { from: location.pathname } })
    return false
  }

  function handlePlatformAnimationComplete() {
    if (!user || animationHintedUsers.has(user.id)) return
    animationHintedUsers.add(user.id)
    setShowAnimationHint(true)
  }

  async function handleAddToCart(): Promise<boolean> {
    if (!game || !requireLogin()) return false
    if (isOwnedOnSelectedPlatform && !selectedCartItem) {
      setSocialMessage(`Já tens este jogo para ${selectedPlatform} na tua biblioteca.`)
      return false
    }
    setBusy(true)
    setSocialError('')
    setSocialMessage('')
    try {
      if (selectedCartItem) {
        await api.removeCartItem(selectedCartItem.cartItemId)
        setCartItems((current) => current.filter((item) => item.cartItemId !== selectedCartItem.cartItemId))
        setSocialMessage(`${game.title} foi removido do carrinho.`)
        setActionPrompt(null)
      } else {
        const { cartItemId } = await api.addToCart(game.id, selectedPlatform)
        setCartItems((current) => [{
          cartItemId,
          id: game.id,
          gameId: game.id,
          slug: game.slug,
          title: game.title,
          platform: selectedPlatform,
          genre: game.genre,
          description: game.description,
          coverUrl: game.coverUrl,
          priceCents: game.priceCents,
          isActive: true,
        }, ...current])
        showActionPrompt('cart')
      }
      return !selectedCartItem
    } catch (cause) {
      setSocialError(cause instanceof Error ? cause.message : 'Não foi possível actualizar o carrinho.')
      return false
    } finally {
      setBusy(false)
    }
  }

  async function handleAcquireFreeGame() {
    if (!game) return
    if (!requireLogin()) return
    if (!selectedPlatform) return
    setBusy(true)
    setSocialError('')
    try {
      await api.acquire(game.id, selectedPlatform)
      setOwnedAcquisitions((items) => [...items, { ...game, platform: selectedPlatform }])
      setSocialMessage(`${game.title} foi adicionado à tua biblioteca para ${selectedPlatform}.`)
      setAcquiringFree(false)
    } catch (cause) {
      setSocialError(cause instanceof Error ? cause.message : 'Não foi possível adicionar o jogo à biblioteca.')
    } finally {
      setBusy(false)
    }
  }

  async function handleFavorite() {
    if (!game || !requireLogin()) return
    const favorited = !game.favoritedByUser
    setBusy(true)
    setSocialError('')
    setSocialMessage('')
    try {
      await api.setGameFavorite(game.slug, favorited)
      setGame((current) => current ? { ...current, favoritedByUser: favorited } : current)
      if (favorited) showActionPrompt('favorites')
      else {
        setActionPrompt(null)
        setSocialMessage(`${game.title} foi removido dos favoritos.`)
      }
    } catch (cause) {
      setSocialError(cause instanceof Error ? cause.message : 'Não foi possível actualizar os favoritos.')
    } finally {
      setBusy(false)
    }
  }

  async function handleGameLike() {
    if (!game || !requireLogin()) return
    setBusy(true)
    setSocialError('')
    try {
      const { liked, likeCount } = await api.setGameLike(game.slug, !game.likedByUser)
      setGame((current) => current ? { ...current, likedByUser: liked, likeCount } : current)
    } catch (cause) {
      setSocialError(cause instanceof Error ? cause.message : 'Não foi possível registar a reacção.')
    } finally {
      setBusy(false)
    }
  }

  async function handleCommentSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!game || !requireLogin()) return
    const body = commentDraft.trim()
    if (!body) return
    setBusy(true)
    setSocialError('')
    setSocialMessage('')
    try {
      const { comment } = await api.addGameComment(game.slug, body)
      setComments((current) => [comment, ...current])
      setCommentDraft('')
      setGame((current) => current ? { ...current, commentCount: (current.commentCount ?? 0) + 1 } : current)
    } catch (cause) {
      setSocialError(cause instanceof Error ? cause.message : 'Não foi possível publicar o comentário.')
    } finally {
      setBusy(false)
    }
  }

  async function handleCommentReaction(comment: GameComment, requestedReaction: 'like' | 'dislike') {
    if (!requireLogin()) return
    const currentReaction = comment.likedByUser ? 'like' : comment.dislikedByUser ? 'dislike' : null
    const reaction = currentReaction === requestedReaction ? null : requestedReaction
    setBusy(true)
    setSocialError('')
    try {
      const result = await api.setCommentReaction(comment.id, reaction)
      setComments((current) => current.map((item) => item.id === comment.id
        ? {
            ...item,
            likedByUser: result.reaction === 'like',
            dislikedByUser: result.reaction === 'dislike',
            likeCount: result.likeCount,
            dislikeCount: result.dislikeCount,
          }
        : item))
    } catch (cause) {
      setSocialError(cause instanceof Error ? cause.message : 'Não foi possível registar a reacção.')
    } finally {
      setBusy(false)
    }
  }

  async function handleCommentUpdate(commentId: number) {
    const body = commentEditDraft.trim()
    if (!body) return
    setBusy(true)
    setSocialError('')
    try {
      const { comment: updatedComment } = await api.updateGameComment(commentId, body)
      setComments((current) => current.map((comment) => comment.id === commentId
        ? { ...comment, body: updatedComment.body, updatedAt: updatedComment.updatedAt }
        : comment))
      setEditingCommentId(null)
      setCommentEditDraft('')
    } catch (cause) {
      setSocialError(cause instanceof Error ? cause.message : 'Não foi possível editar o comentário.')
    } finally {
      setBusy(false)
    }
  }

  async function handleCommentDelete(comment: GameComment) {
    if (!window.confirm('Queres mesmo remover este comentário?')) return
    setBusy(true)
    setSocialError('')
    try {
      await api.deleteGameComment(comment.id)
      setComments((current) => current.filter((item) => item.id !== comment.id))
      setGame((current) => current
        ? { ...current, commentCount: Math.max(0, (current.commentCount ?? comments.length) - 1) }
        : current)
      if (editingCommentId === comment.id) {
        setEditingCommentId(null)
        setCommentEditDraft('')
      }
    } catch (cause) {
      setSocialError(cause instanceof Error ? cause.message : 'Não foi possível remover o comentário.')
    } finally {
      setBusy(false)
    }
  }

  if (loading) return <section className="page-container page-section"><LoadingState label="A carregar os detalhes…" /></section>
  if (error && !game) return <section className="page-container page-section"><ErrorState message={error} /></section>
  if (!game) return null

  const gameplayEmbedUrl = game.gameplayVideoUrl ? getGameplayEmbedUrl(game.gameplayVideoUrl) : null

  return (
    <section className="page-container page-section game-details-page">
      {actionPrompt && (
        <div className="game-action-backdrop" onClick={() => setActionPrompt(null)}>
          <div className="game-action-prompt" role="dialog" aria-modal="true" aria-label="Abrir lista" onClick={(event) => event.stopPropagation()}>
          <button className="game-action-prompt-close" type="button" aria-label="Fechar" onClick={() => setActionPrompt(null)}><X size={15} /></button>
          <strong>{actionPrompt === 'cart' ? 'Adicionado ao carrinho.' : 'Adicionado aos favoritos.'}</strong>
          <span>Queres abrir {actionPrompt === 'cart' ? 'o teu carrinho' : 'os teus favoritos'}?</span>
          <small className="game-action-countdown">A fechar em {actionPromptCountdown} {actionPromptCountdown === 1 ? 'segundo' : 'segundos'}.</small>
          <div className="popup-progress" role="progressbar" aria-label="Tempo até fechar a notificação" aria-valuemin={0} aria-valuemax={5} aria-valuenow={5 - actionPromptCountdown}>
            <span style={{ width: `${(actionPromptCountdown / 5) * 100}%` }} />
          </div>
          <div className="game-action-buttons">
            <button className="button button-accent button-small" type="button" onClick={() => { setActionPrompt(null); navigate(actionPrompt === 'cart' ? '/cart' : '/favorites') }}>
              Sim, abrir
            </button>
            <button className="button button-outline button-small" type="button" onClick={() => setActionPrompt(null)}>Agora não</button>
          </div>
          </div>
        </div>
      )}
      <Link className="back-link" to={backPath}>
        <ArrowLeft size={16} />{fromLibrary ? 'Voltar à biblioteca' : 'Voltar ao catálogo'}
      </Link>
      {error && <ErrorState message={error} />}
      <div className="game-detail">
        <div className="game-detail-art"><GameArtwork game={game} /></div>
        <div className="game-detail-copy">
          <div className="game-title-block"><h1>{game.title}</h1></div>
          <div className="game-genre-pills">
            {splitListValues(game.genre).map((genre) => <span className="genre-pill" key={genre}>{genre}</span>)}
          </div>
          <div className="game-available-platforms">
            <span className="eyebrow">DISPONÍVEL PARA</span>
            <div className="game-platform-pills">
              {availablePlatforms.map((platform) => (
                <span className="game-platform-pill" key={platform}>
                  <PlatformIcon platform={platform} size={15} />{platform}
                </span>
              ))}
            </div>
          </div>
          <div className={`game-purchase-row${fromLibrary ? ' is-library' : ''}`}>
            {!fromLibrary && (
              <div className="game-acquisition-box">
                {game.priceCents === 0 ? (
                  isOwnedOnSelectedPlatform ? <>
                    {acquiringFree && availablePlatforms.length > 1 && <PlatformPicker label="Escolhe a plataforma para a biblioteca" platforms={availablePlatforms} value={selectedPlatform} animationEnabled={platformAnimationEnabled} onChange={setSelectedPlatform} onAnimationComplete={handlePlatformAnimationComplete} />}
                    <small className="game-owned-everywhere" role="status"><Check size={14} /> Já está na tua biblioteca para {selectedPlatform}.</small>
                  </> : (
                    <>
                      {acquiringFree && availablePlatforms.length > 1 && <PlatformPicker label="Escolhe a plataforma para a biblioteca" platforms={availablePlatforms} value={selectedPlatform} animationEnabled={platformAnimationEnabled} onChange={setSelectedPlatform} onAnimationComplete={handlePlatformAnimationComplete} />}
                      {acquiringFree && availablePlatforms.length === 1 && <div className="form-field">Plataforma<span className="library-single-platform"><PlatformIcon platform={availablePlatforms[0]} />{availablePlatforms[0]}</span></div>}
                      <button className="button button-accent" type="button" disabled={busy || !selectedPlatform} onClick={() => acquiringFree ? void handleAcquireFreeGame() : (requireLogin() && setAcquiringFree(true))}>
                        <LibraryBig size={17} />{busy ? 'A adicionar…' : acquiringFree ? 'Confirmar plataforma e adicionar' : 'Adicionar à biblioteca'}
                      </button>
                    </>
                  )
                ) : isOwnedOnSelectedPlatform ? (
                  <>
                    {purchaseChoice && availablePlatforms.length > 1 && <PlatformPicker label="Escolhe a plataforma" platforms={availablePlatforms} value={selectedPlatform} animationEnabled={platformAnimationEnabled} onChange={setSelectedPlatform} onAnimationComplete={handlePlatformAnimationComplete} />}
                    <small className="game-owned-everywhere" role="status">
                      <Check size={14} /> Já tens este jogo para {selectedPlatform} na tua biblioteca.
                    </small>
                    {selectedCartItem && (
                      <button className="button button-outline" type="button" onClick={handleAddToCart} disabled={busy || cartLoading}>
                        <X size={17} />Remover do carrinho
                      </button>
                    )}
                  </>
                ) : (
                  <>
                    {purchaseChoice && availablePlatforms.length > 1 ? (
                      <PlatformPicker
                        label="Escolhe a plataforma"
                        platforms={availablePlatforms}
                        value={selectedPlatform}
                        animationEnabled={platformAnimationEnabled}
                        onChange={setSelectedPlatform}
                        onAnimationComplete={handlePlatformAnimationComplete}
                      />
                    ) : purchaseChoice && availablePlatforms.length === 1 ? (
                      <div className="form-field">Plataforma escolhida
                        <span className="library-single-platform">
                          <PlatformIcon platform={availablePlatforms[0]} />
                          {availablePlatforms[0]}
                        </span>
                      </div>
                    ) : null}
                    {purchaseChoice ? <button className="button button-accent" type="button" onClick={() => { void handleAddToCart().then((added) => { if (added && purchaseChoice === 'buy') navigate('/cart') }) }} disabled={busy || cartLoading || !selectedPlatform}>
                      {purchaseChoice === 'buy' ? <ArrowRight size={17} /> : <ShoppingCart size={17} />}
                      {cartLoading
                        ? 'A carregar carrinho…'
                        : busy
                        ? 'A actualizar…'
                        : selectedCartItem
                          ? 'Remover do carrinho'
                          : purchaseChoice === 'buy' ? 'Continuar para comprar' : user ? 'Adicionar ao carrinho' : 'Entrar para comprar'}
                    </button> : <div className="game-purchase-choices"><button className="button button-accent" type="button" onClick={() => { if (requireLogin()) setPurchaseChoice('buy') }}>Comprar</button><button className="button button-outline" type="button" onClick={() => { if (requireLogin()) setPurchaseChoice('cart') }}><ShoppingCart size={16} />Adicionar ao carrinho</button></div>}
                  </>
                )}
                {cartError && <small className="form-error">{cartError}</small>}
              </div>
            )}
            <div className="game-price-card">
              <span className="eyebrow">PREÇO</span>
              <strong>{game.priceCents === 0 ? 'Grátis' : formatPrice(game.priceCents)}</strong>
              {game.priceCents > 0 && (
                <label className="currency-select">Moeda
                  <select value={currency} onChange={(event) => setCurrency(event.target.value as typeof currency)}>
                    {currencies.map((rate) => <option value={rate.currency} key={rate.currency}>{rate.currency}</option>)}
                  </select>
                </label>
              )}
            </div>
          </div>
          {game.priceCents > 0 && currencyError && <p className="form-error">{currencyError}</p>}
          {socialMessage && <div className="inline-success" role="status"><Check size={16} />{socialMessage}</div>}
          <div className="game-stat-row" aria-label="Estatísticas do jogo">
            <span><Eye size={16} />{viewCount ?? Number(game.viewCount ?? 0)} visualizações</span>
            <span><Heart size={16} />{game.likeCount ?? 0} gostos</span>
            <span><MessageCircle size={16} />{game.commentCount ?? comments.length} comentários</span>
            <span><ArrowDownToLine size={16} />{Number(game.downloadCount ?? 0)} downloads</span>
            {game.fileSize && <span><HardDrive size={16} />{game.fileSize}</span>}
          </div>
          <p className="detail-description">{game.description || 'Ainda não foi fornecida uma descrição para este jogo.'}</p>
          <section className="game-requirements" aria-labelledby="game-requirements-title">
            <h2 id="game-requirements-title">Requisitos do sistema</h2>
            <div className="game-requirements-grid">
              <article className="game-requirement-card"><h3>Mínimos</h3><p>{game.minimumRequirements || 'Os requisitos mínimos ainda não foram informados.'}</p></article>
              <article className="game-requirement-card"><h3>Recomendados</h3><p>{game.recommendedRequirements || 'Os requisitos recomendados ainda não foram informados.'}</p></article>
            </div>
          </section>
          {showAnimationHint && (
            <div className="animation-preference-notice" role="status">
              <span>Podes desactivar esta animação no teu perfil.</span>
              <Link to="/dashboard#preferences">Preferências</Link>
              <button type="button" aria-label="Fechar aviso" onClick={() => setShowAnimationHint(false)}><X size={15} /></button>
            </div>
          )}
          {ownedAcquisitions.length > 0 && fromLibrary && (
            <div className="game-download-options">
              <span className="eyebrow">DOWNLOAD</span>
              {ownedPlatforms.length > 1 && (
                <PlatformPicker
                  label="Plataforma do download"
                  platforms={ownedPlatforms}
                  value={downloadPlatform}
                  animationEnabled={platformAnimationEnabled}
                  onChange={setDownloadPlatform}
                  onAnimationComplete={handlePlatformAnimationComplete}
                />
              )}
              {game.downloadAvailable ? (
                <a
                  className="button button-accent"
                  href={api.gameDownloadUrl(game.slug, downloadPlatform || undefined)}
                  target="_blank"
                  rel="noreferrer"
                >
                  <ArrowDownToLine size={17} />Download do jogo
                </a>
              ) : (
                <Link className="button button-accent" to="/404">
                  <ArrowDownToLine size={17} />Download do jogo
                </Link>
              )}
            </div>
          )}
          {ownedAcquisitions.length > 0 && !fromLibrary && (
            <div className="game-download-options">
              <Link className="button button-accent" to={`/library/games/${encodeURIComponent(game.slug)}`}>
                <LibraryBig size={17} />Ver na biblioteca
              </Link>
            </div>
          )}
        </div>
      </div>

      <div className="game-community-actions">
        <button className={`button button-outline${game.likedByUser ? ' is-active' : ''}`} type="button" onClick={handleGameLike} disabled={busy}>
          <Heart size={17} fill={game.likedByUser ? 'currentColor' : 'none'} />Adoro <span>{game.likeCount ?? 0}</span>
        </button>
        <button className={`button button-outline${game.favoritedByUser ? ' is-active' : ''}`} type="button" onClick={handleFavorite} disabled={busy}>
          <Heart size={17} />{game.favoritedByUser ? 'Nos favoritos' : 'Adicionar aos favoritos'}
        </button>
      </div>
      {socialError && <ErrorState message={socialError} />}

      {game.installationGuide && (
        <details className="game-installation-guide">
          <summary><ArrowRight size={16} /> Guia de instalação</summary>
          <p>{game.installationGuide}</p>
        </details>
      )}

      {game.screenshots && game.screenshots.length > 0 && (
        <section className="game-media-section" aria-labelledby="game-screenshots-title">
          <h2 id="game-screenshots-title">Capturas de ecrã</h2>
          <div className="game-screenshot-grid">
            {game.screenshots.map((screenshot) => (
              <a href={screenshot.imageUrl} target="_blank" rel="noreferrer" key={screenshot.id}>
                <img src={screenshot.imageUrl} alt={`Captura de ecrã de ${game.title}`} loading="lazy" />
              </a>
            ))}
          </div>
        </section>
      )}

      {game.gameplayVideoUrl && (
        <section className="game-media-section" aria-labelledby="gameplay-title">
          <h2 id="gameplay-title"><PlayCircle size={20} /> Vídeo de gameplay</h2>
          {gameplayEmbedUrl
            ? <div className="game-video-frame"><iframe src={gameplayEmbedUrl} title={`Gameplay de ${game.title}`} loading="lazy" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" allowFullScreen /></div>
            : <p className="muted-copy">O URL do vídeo não tem um formato de YouTube ou Vimeo suportado.</p>}
        </section>
      )}

      {recommendations.length > 0 && (
        <section className="game-recommendations" aria-labelledby="game-recommendations-title">
          <div className="game-recommendations-heading">
            <div><span className="eyebrow">DESCOBRE MAIS</span><h2 id="game-recommendations-title">Também poderás gostar</h2></div>
            <Link to="/store">Explorar catálogo <ArrowRight size={15} /></Link>
          </div>
          <div className="game-grid">
            {recommendations.map((recommendedGame) => <GameCard game={recommendedGame} key={recommendedGame.id} />)}
          </div>
        </section>
      )}
      {recommendationsError && <p className="game-recommendations-error" role="status">{recommendationsError}</p>}

      <section className="game-comments-section" aria-labelledby="game-comments-title">
        <div className="game-comments-heading">
          <div><span className="eyebrow">COMUNIDADE</span><h2 id="game-comments-title">Comentários <span>{comments.length}</span></h2></div>
          <p>Partilha a tua experiência com a comunidade.</p>
        </div>
        {user ? (
          <form className="game-comment-composer" onSubmit={handleCommentSubmit}>
            {user.avatarUrl ? <img src={user.avatarUrl} alt="" /> : <span className="comment-avatar-fallback">{user.name.slice(0, 1).toUpperCase()}</span>}
            <textarea value={commentDraft} onChange={(event) => setCommentDraft(event.target.value)} maxLength={2000} rows={3} placeholder="Escreve um comentário…" aria-label="Escreve um comentário" required />
            <button className="button button-accent" type="submit" disabled={busy || !commentDraft.trim()}><Send size={16} />Publicar</button>
          </form>
        ) : (
          <div className="game-comment-login">Inicia sessão para comentar ou deixar uma reacção. <Link to="/login" state={{ from: location.pathname }}>Entrar</Link></div>
        )}
        {comments.length === 0 ? (
          <p className="game-comments-empty">Ainda não há comentários. Sê a primeira pessoa a partilhar uma opinião.</p>
        ) : (
          <div className="game-comment-list">
            {comments.map((comment) => (
              <article className="game-comment-card" key={comment.id}>
                {comment.avatarUrl
                  ? <img className="comment-avatar" src={comment.avatarUrl} alt="" loading="lazy" />
                  : <span className="comment-avatar comment-avatar-fallback">{comment.userName.slice(0, 1).toUpperCase()}</span>}
                <div className="game-comment-body">
                  <header>
                    <strong>{comment.userName}</strong><span>@{comment.username}</span>
                    <time dateTime={comment.updatedAt ?? comment.createdAt}>
                      {formatCommentDate(comment.createdAt)}{comment.updatedAt && comment.updatedAt !== comment.createdAt ? ' (editado)' : ''}
                    </time>
                  </header>
                  {editingCommentId === comment.id ? (
                    <form className="comment-edit-form" onSubmit={(event) => {
                      event.preventDefault()
                      void handleCommentUpdate(comment.id)
                    }}>
                      <textarea
                        value={commentEditDraft}
                        onChange={(event) => setCommentEditDraft(event.target.value)}
                        maxLength={2000}
                        rows={3}
                        aria-label="Editar comentário"
                        required
                      />
                      <div>
                        <button className="button button-accent button-small" type="submit" disabled={busy || !commentEditDraft.trim()}>
                          <Check size={14} />Guardar
                        </button>
                        <button className="button button-outline button-small" type="button" disabled={busy} onClick={() => {
                          setEditingCommentId(null)
                          setCommentEditDraft('')
                        }}>
                          Cancelar
                        </button>
                      </div>
                    </form>
                  ) : (
                    <p>{comment.body}</p>
                  )}
                  <div className="comment-actions">
                    <button className={`comment-like-button${comment.likedByUser ? ' is-active' : ''}`} type="button" onClick={() => handleCommentReaction(comment, 'like')} disabled={busy}>
                      <ThumbsUp size={15} />Gosto <span>{comment.likeCount}</span>
                    </button>
                    <button className={`comment-like-button comment-dislike-button${comment.dislikedByUser ? ' is-active' : ''}`} type="button" onClick={() => handleCommentReaction(comment, 'dislike')} disabled={busy}>
                      <ThumbsDown size={15} />Não gosto <span>{comment.dislikeCount}</span>
                    </button>
                    {user?.id === comment.userId && editingCommentId !== comment.id && (
                      <>
                        <button className="comment-management-button" type="button" onClick={() => {
                          setEditingCommentId(comment.id)
                          setCommentEditDraft(comment.body)
                        }} disabled={busy}>
                          <Pencil size={14} />Editar
                        </button>
                        <button className="comment-management-button is-danger" type="button" onClick={() => void handleCommentDelete(comment)} disabled={busy}>
                          <Trash2 size={14} />Remover
                        </button>
                      </>
                    )}
                    {user?.role === 'admin' && user.id !== comment.userId && (
                      <button className="comment-management-button is-danger" type="button" onClick={() => void handleCommentDelete(comment)} disabled={busy}>
                        <Trash2 size={14} />Apagar
                      </button>
                    )}
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </section>
  )
}
