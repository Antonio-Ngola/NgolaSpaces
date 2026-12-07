import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { GameArtwork } from '../components/GameCard'
import { EmptyState, ErrorState, LoadingState } from '../components/Feedback'
import GameViewControls, { type GameViewMode } from '../components/GameViewControls'
import { api } from '../services/api'
import type { Game } from '../types'

interface LibraryGroup {
  game: Game
  acquisitions: Game[]
}

export default function LibraryPage() {
  const [games, setGames] = useState<Game[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const [view, setView] = useState<GameViewMode>('grid')

  useEffect(() => {
    const controller = new AbortController()
    api.library(controller.signal)
      .then(({ games: ownedGames }) => setGames(ownedGames))
      .catch((cause: unknown) => {
        if (cause instanceof DOMException && cause.name === 'AbortError') return
        setError(cause instanceof Error ? cause.message : 'Erro inesperado.')
      })
      .finally(() => setLoading(false))
    return () => controller.abort()
  }, [])

  const libraryGroups = useMemo(() => {
    const groups = new Map<number, LibraryGroup>()
    for (const acquisition of games) {
      const current = groups.get(acquisition.id)
      if (current) current.acquisitions.push(acquisition)
      else groups.set(acquisition.id, { game: acquisition, acquisitions: [acquisition] })
    }
    return [...groups.values()]
  }, [games])
  const filteredGroups = useMemo(() => {
    const query = search.trim().toLocaleLowerCase()
    return libraryGroups.filter(({ game }) => !query || game.title.toLocaleLowerCase().includes(query))
  }, [libraryGroups, search])

  return (
    <section className="page-container page-section">
      <div className="page-intro">
        <span className="eyebrow">A TUA COLECÇÃO</span>
        <h1>Biblioteca <span>pessoal.</span></h1>
        <p>Abre um jogo para consultar os detalhes e as plataformas que adicionaste.</p>
      </div>
      {loading && <LoadingState label="A carregar a biblioteca…" />}
      {error && <ErrorState message={error} />}
      {!loading && !error && games.length === 0 && (
        <EmptyState title="A tua biblioteca ainda está vazia" message="Explora o catálogo e adiciona um jogo à tua conta." />
      )}
      {!loading && !error && libraryGroups.length > 0 && (
        <GameViewControls query={search} onQueryChange={setSearch} view={view} onViewChange={setView} placeholder="Pesquisar na biblioteca" />
      )}
      {!loading && !error && libraryGroups.length > 0 && filteredGroups.length === 0 && (
        <EmptyState title="Não encontrámos esse jogo" message="Experimenta pesquisar por outro título." />
      )}
      {!loading && !error && filteredGroups.length > 0 && (
        <div className={`game-grid library-game-grid${view === 'list' ? ' game-grid-list' : ''}`}>
          {filteredGroups.map(({ game }) => (
            <Link className="library-game-tile" key={game.id} to={`/library/games/${encodeURIComponent(game.slug)}`} aria-label={`Ver detalhes de ${game.title}`}>
              <GameArtwork game={game} />
              <span>{game.title}</span>
            </Link>
          ))}
        </div>
      )}
    </section>
  )
}
