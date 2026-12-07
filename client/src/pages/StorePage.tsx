import { SlidersHorizontal } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import GameCard from '../components/GameCard'
import { EmptyState, ErrorState, LoadingState } from '../components/Feedback'
import GameViewControls, { type GameViewMode } from '../components/GameViewControls'
import { api } from '../services/api'
import type { Game } from '../types'
import { splitListValues } from '../utils/listValues'
import { useLocation } from 'react-router-dom'

export default function StorePage() {
  const location = useLocation()
  const [games, setGames] = useState<Game[]>([])
  const [search, setSearch] = useState('')
  const [platform, setPlatform] = useState('')
  const [genre, setGenre] = useState('')
  const [view, setView] = useState<GameViewMode>('grid')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    const controller = new AbortController()
    api.games(controller.signal)
      .then(({ games: catalog }) => setGames(catalog))
      .catch((cause: unknown) => {
        if (cause instanceof DOMException && cause.name === 'AbortError') return
        setError(cause instanceof Error ? cause.message : 'Erro inesperado.')
      })
      .finally(() => setLoading(false))
    return () => controller.abort()
  }, [])

  const platforms = useMemo(() => [...new Set(games.flatMap((game) => splitListValues(game.platform)))].sort(), [games])
  const genres = useMemo(() => [...new Set(games.flatMap((game) => splitListValues(game.genre)))].sort(), [games])
  const filteredGames = useMemo(() => {
    const query = search.trim().toLocaleLowerCase()
    return games.filter((game) => {
      const matchesSearch = !query || `${game.title} ${game.platform} ${game.genre ?? ''}`.toLocaleLowerCase().includes(query)
      const matchesPlatform = !platform || splitListValues(game.platform).includes(platform)
      const matchesGenre = !genre || splitListValues(game.genre).includes(genre)
      return matchesSearch && matchesPlatform && matchesGenre
    })
  }, [games, genre, platform, search])

  const featuredGames = useMemo(() => games.filter((game) => game.featured).slice(0, 4), [games])
  const showHighlights = !search.trim() && !platform && !genre && (featuredGames.length > 0 || location.hash === '#store-highlights')
  const highlightedIds = new Set(featuredGames.map((game) => game.id))
  const catalogGames = showHighlights ? filteredGames.filter((game) => !highlightedIds.has(game.id)) : filteredGames

  useEffect(() => {
    if (loading || location.hash !== '#store-highlights') return
    const frame = window.requestAnimationFrame(() => {
      document.getElementById('store-highlights')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    })
    return () => window.cancelAnimationFrame(frame)
  }, [loading, location.hash, featuredGames.length])

  return (
    <section className="page-container page-section">
      <div className="page-intro">
        <span className="eyebrow">CATÁLOGO NGOLASPACES</span>
        <h1>Encontra o teu <span>próximo jogo.</span></h1>
        <p>Pesquisa e filtra os títulos disponíveis. Os dados são carregados do catálogo da plataforma.</p>
      </div>

      {showHighlights && (
        <section className="store-highlights" id="store-highlights" aria-labelledby="store-highlights-title">
          <div className="store-highlights-heading">
            <span className="eyebrow">SELECÇÃO NGOLASPACES</span>
            <h2 id="store-highlights-title">Novos destaques da loja</h2>
            <p>Jogos seleccionados para descobrires primeiro.</p>
          </div>
          {featuredGames.length > 0
            ? <div className="game-grid">{featuredGames.map((game) => <GameCard key={game.id} game={game} />)}</div>
            : <EmptyState title="Ainda não há destaques" message="Os jogos em destaque vão aparecer aqui quando forem seleccionados pela equipa." />}
        </section>
      )}

      <div className="store-catalog-toolbar">
        <div className="catalog-tools">
          <label className="filter-field">
            <SlidersHorizontal size={17} aria-hidden="true" />
            <span className="sr-only">Filtrar por plataforma</span>
            <select value={platform} onChange={(event) => setPlatform(event.target.value)}>
              <option value="">Todas as plataformas</option>
              {platforms.map((item) => <option key={item} value={item}>{item}</option>)}
            </select>
          </label>
          <label className="filter-field">
            <span className="sr-only">Filtrar por género</span>
            <select value={genre} onChange={(event) => setGenre(event.target.value)}>
              <option value="">Todos os géneros</option>
              {genres.map((item) => <option key={item} value={item}>{item}</option>)}
            </select>
          </label>
        </div>
        <GameViewControls
          query={search}
          onQueryChange={setSearch}
          view={view}
          onViewChange={setView}
          placeholder="Pesquisar título, plataforma ou género"
          className="is-right"
        />
      </div>

      {!loading && !error && (
        <p className="catalog-count">{filteredGames.length} {filteredGames.length === 1 ? 'jogo disponível' : 'jogos disponíveis'}</p>
      )}
      {loading && <LoadingState label="A carregar os jogos…" />}
      {error && <ErrorState message={error} />}
      {!loading && !error && filteredGames.length === 0 && (
        <EmptyState
          title={games.length ? 'Não encontrámos resultados' : 'Ainda não há jogos no catálogo'}
          message={games.length ? 'Experimenta alterar a pesquisa ou os filtros.' : 'Os jogos serão apresentados aqui quando forem adicionados ao catálogo.'}
        />
      )}
      {!loading && !error && catalogGames.length > 0 && (
        <>
          {showHighlights && <h2 className="store-catalog-heading">Explorar o catálogo completo</h2>}
          <div className={`game-grid${view === 'list' ? ' game-grid-list' : ''}`}>{catalogGames.map((game) => <GameCard key={game.id} game={game} />)}</div>
        </>
      )}
    </section>
  )
}
