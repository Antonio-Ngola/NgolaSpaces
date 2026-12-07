import { MessageCircle, ThumbsUp } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { Link, Navigate, useParams } from 'react-router-dom'
import { EmptyState, ErrorState, LoadingState } from '../components/Feedback'
import { GameArtwork } from '../components/GameCard'
import { api, type ProfileActivity } from '../services/api'

export default function ActivityGamesPage() {
  const { type } = useParams<{ type: string }>()
  const [activity, setActivity] = useState<ProfileActivity | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const isComments = type === 'comments'

  useEffect(() => {
    const controller = new AbortController()
    api.profileActivity(controller.signal)
      .then(setActivity)
      .catch((cause: unknown) => {
        if (cause instanceof DOMException && cause.name === 'AbortError') return
        setError(cause instanceof Error ? cause.message : 'Não foi possível carregar a actividade.')
      })
      .finally(() => { if (!controller.signal.aborted) setLoading(false) })
    return () => controller.abort()
  }, [])

  const games = useMemo(() => isComments ? activity?.commentedGames ?? [] : activity?.likedGames ?? [], [activity, isComments])
  if (type !== 'likes' && type !== 'comments') return <Navigate to="/404" replace />

  const HeadingIcon = isComments ? MessageCircle : ThumbsUp
  const title = isComments ? 'Jogos comentados' : 'Jogos de que gosto'
  return (
    <section className="page-container page-section activity-games-page">
      <div className="page-intro">
        <span className="eyebrow"><HeadingIcon size={14} /> A TUA ACTIVIDADE</span>
        <h1>{title}<span>.</span></h1>
        <p>{games.length} {games.length === 1 ? 'jogo' : 'jogos'} nesta lista. Abre um jogo para continuar.</p>
      </div>
      {loading && <LoadingState label="A carregar os teus jogos…" />}
      {error && <ErrorState message={error} />}
      {!loading && !error && games.length === 0 && (
        <EmptyState
          title={isComments ? 'Ainda não comentaste jogos' : 'Ainda não gostaste de jogos'}
          message={isComments ? 'Os jogos que comentares vão aparecer aqui.' : 'Os jogos que marcares com gosto vão aparecer aqui.'}
        />
      )}
      {!loading && !error && games.length > 0 && (
        <div className="game-grid activity-games-grid">
          {games.map((game) => (
            <Link className="activity-game-card" key={game.id} to={`${game.owned ? '/library/games/' : '/store/games/'}${encodeURIComponent(game.slug)}`}>
              <GameArtwork game={game} />
              <span className="activity-game-copy">
                <strong>{game.title}</strong>
                <small>{game.owned ? 'Abrir na biblioteca' : 'Explorar jogo'}</small>
              </span>
            </Link>
          ))}
        </div>
      )}
    </section>
  )
}
