import { Heart, Trash2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { EmptyState, ErrorState, LoadingState } from '../components/Feedback'
import { GameArtwork } from '../components/GameCard'
import { useCurrency } from '../context/CurrencyContext'
import { api } from '../services/api'
import type { Game } from '../types'

export default function FavoritesPage() {
  const { formatPrice } = useCurrency()
  const [games, setGames] = useState<Game[]>([])
  const [loading, setLoading] = useState(true)
  const [busyId, setBusyId] = useState<number | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    const controller = new AbortController()
    api.favorites(controller.signal)
      .then(({ games: favorites }) => setGames(favorites))
      .catch((cause: unknown) => {
        if (cause instanceof DOMException && cause.name === 'AbortError') return
        setError(cause instanceof Error ? cause.message : 'Não foi possível carregar os favoritos.')
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })
    return () => controller.abort()
  }, [])

  async function removeFavorite(game: Game) {
    setBusyId(game.id)
    setError('')
    try {
      await api.setGameFavorite(game.slug, false)
      setGames((current) => current.filter((item) => item.id !== game.id))
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Não foi possível remover o favorito.')
    } finally {
      setBusyId(null)
    }
  }

  if (loading) return <section className="page-container page-section"><LoadingState label="A carregar os favoritos…" /></section>

  return (
    <section className="page-container page-section favorites-page">
      <div className="page-intro">
        <span className="eyebrow"><Heart size={14} /> A TUA COLECÇÃO</span>
        <h1>Favoritos<span>.</span></h1>
        <p>Jogos que guardaste para encontrar mais tarde.</p>
      </div>
      {error && <ErrorState message={error} />}
      {games.length === 0 ? (
        <EmptyState title="Ainda não guardaste favoritos" message="Abre um jogo no catálogo e selecciona “Adicionar aos favoritos”." />
      ) : (
        <div className="game-grid">
          {games.map((game) => {
            const gamePath = `${game.owned ? '/library/games/' : '/store/games/'}${encodeURIComponent(game.slug)}`
            return <article className="favorite-game-card" key={game.id}>
              <Link to={gamePath}><GameArtwork game={game} /></Link>
              <div className="favorite-game-copy">
                <h2><Link to={gamePath}>{game.title}</Link></h2>
                <span>{game.platform}</span>
                <strong>{game.priceCents === 0 ? 'Gr\u00e1tis' : formatPrice(game.priceCents)}</strong>
                <button className="button button-outline button-small" type="button" disabled={busyId === game.id} onClick={() => removeFavorite(game)}>
                  <Trash2 size={15} />{busyId === game.id ? 'A remover...' : 'Remover dos favoritos'}
                </button>
              </div>
            </article>
          })}
        </div>
      )}
    </section>
  )
}
