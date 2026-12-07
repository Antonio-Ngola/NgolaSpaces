import { ArrowDown, ArrowRight, Gamepad2, ShieldCheck, Sparkles } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import GameCard from '../components/GameCard'
import { EmptyState, ErrorState, LoadingState } from '../components/Feedback'
import GameViewControls, { type GameViewMode } from '../components/GameViewControls'
import GameAnalyticsPanel from '../components/GameAnalyticsPanel'
import { api } from '../services/api'
import type { Game, GameAnalyticsSummary } from '../types'

export default function HomePage() {
  const [games, setGames] = useState<Game[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const [view, setView] = useState<GameViewMode>('grid')
  const [analytics, setAnalytics] = useState<GameAnalyticsSummary | null>(null)

  const visibleGames = useMemo(() => {
    const query = search.trim().toLocaleLowerCase()
    if (!query) return games.slice(0, 4)
    return games.filter((game) => `${game.title} ${game.platform} ${game.genre ?? ''}`.toLocaleLowerCase().includes(query))
  }, [games, search])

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

  useEffect(() => {
    const controller = new AbortController()
    api.analyticsSummary(controller.signal)
      .then(setAnalytics)
      .catch(() => {})
    return () => controller.abort()
  }, [])

  return (
    <>
      <section className="hero-section">
        <div className="hero-orbit hero-orbit-one" />
        <div className="hero-orbit hero-orbit-two" />
        <div className="hero-content page-container">
          <div className="eyebrow"><span className="eyebrow-dot" /> UMA NOVA FORMA DE JOGAR</div>
          <h1>O próximo universo<br /><span>começa contigo.</span></h1>
          <p>Descobre jogos, explora novas histórias e constrói a tua biblioteca num espaço feito para quem vive cada partida.</p>
          <div className="hero-actions">
            <Link className="button button-accent" to="/store">Explorar catálogo <ArrowRight size={17} /></Link>
            <Link className="text-link" to="/about">Conhecer a NgolaSpaces <ArrowDown size={15} /></Link>
          </div>
          <div className="hero-note"><span className="hero-note-line" /> Uma comunidade de jogadores em movimento</div>
        </div>
        <div className="hero-index" aria-hidden="true"><span>NS</span><i /></div>
      </section>

      <section className="trust-strip" aria-label="Destaques da plataforma">
        <div className="page-container trust-grid">
          <div><Gamepad2 /><span><strong>Descoberta simples</strong><small>Um catálogo para explorar</small></span></div>
          <div><ShieldCheck /><span><strong>A tua conta, a tua biblioteca</strong><small>Os jogos ficam associados ao teu perfil</small></span></div>
          <div><Sparkles /><span><strong>Sem custo no catálogo actual</strong><small>Os títulos disponíveis estão marcados como grátis</small></span></div>
        </div>
      </section>

      {analytics && <div className="page-container"><GameAnalyticsPanel summary={analytics} /></div>}

      <section className="section-block page-container">
        <div className="section-heading">
          <div>
            <span className="eyebrow">ESCOLHE A TUA PRÓXIMA AVENTURA</span>
            <h2>Do catálogo <span>NgolaSpaces</span></h2>
            <p>Os jogos apresentados vêm do catálogo guardado na plataforma.</p>
          </div>
          <Link className="text-link" to="/store">Ver todos <ArrowRight size={16} /></Link>
        </div>
        {loading && <LoadingState label="A carregar o catálogo…" />}
        {error && <ErrorState message={error} />}
        {!loading && !error && games.length === 0 && (
          <EmptyState title="O catálogo está vazio" message="Ainda não há jogos disponíveis para apresentar." />
        )}
        {!loading && !error && games.length > 0 && (
          <>
            <GameViewControls
              query={search}
              onQueryChange={setSearch}
              view={view}
              onViewChange={setView}
              placeholder="Pesquisar no catálogo"
            />
            {visibleGames.length === 0
              ? <EmptyState title="Não encontrámos esse jogo" message="Experimenta pesquisar por outro título, plataforma ou género." />
              : <div className={`game-grid${view === 'list' ? ' game-grid-list' : ''}`}>{visibleGames.map((game) => <GameCard key={game.id} game={game} />)}</div>}
          </>
        )}
      </section>

      <section className="community-panel page-container">
        <div className="community-mark" aria-hidden="true"><span>NS</span><i /><i /><i /></div>
        <div className="community-copy">
          <span className="eyebrow">JOGA AO TEU RITMO</span>
          <h2>Uma plataforma a crescer com a comunidade.</h2>
          <p>Cria a tua conta para guardar os jogos disponíveis e acompanhar a tua biblioteca.</p>
        </div>
        <Link className="button button-outline" to="/register">Criar conta <ArrowRight size={16} /></Link>
      </section>
    </>
  )
}
