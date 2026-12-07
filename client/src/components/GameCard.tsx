import { ArrowUpRight } from 'lucide-react'
import { Link } from 'react-router-dom'
import PlatformIcon from './PlatformIcon'
import { useCurrency } from '../context/CurrencyContext'
import type { Game } from '../types'

export function GameArtwork({ game, className = '' }: { game: Game; className?: string }) {
  const artworkVariant = Math.abs(game.id % 6)
  return (
    <div className={`game-artwork${className ? ` ${className}` : ''}`}>
      {game.coverUrl ? (
        <>
          <img className="game-artwork-backdrop" src={game.coverUrl} alt="" aria-hidden="true" loading="lazy" />
          <img className="game-artwork-image" src={game.coverUrl} alt={`Capa de ${game.title}`} loading="lazy" />
        </>
      ) : (
        <div className={`artwork-placeholder artwork-variant-${artworkVariant}`} aria-label={`Capa indisponível para ${game.title}`}>
          <span className="artwork-kicker">NGOLASPACES · CATÁLOGO</span>
          <span className="artwork-title">{game.title}</span>
          <span className="artwork-platform"><PlatformIcon platform={game.platform} size={14} /> {game.platform}</span>
        </div>
      )}
      <span className="artwork-tag">{game.priceCents === 0 ? 'GRÁTIS' : 'PAGO'}</span>
    </div>
  )
}

export default function GameCard({ game }: { game: Game }) {
  const { formatPrice } = useCurrency()
  return (
    <article className="game-card">
      <Link to={`/store/games/${encodeURIComponent(game.slug)}`} className="game-card-link" aria-label={`Ver detalhes de ${game.title}`}>
        <GameArtwork game={game} />
        <div className="game-card-body">
          <div className="game-card-meta">
            <span className="game-card-platform"><PlatformIcon platform={game.platform} size={13} />{game.platform}</span>
            {game.genre && <span>{game.genre}</span>}
          </div>
          <div className="game-card-title-row">
            <h3>{game.title}</h3>
            <ArrowUpRight size={17} aria-hidden="true" />
          </div>
          <p className="game-card-price">{game.priceCents === 0 ? 'Grátis' : formatPrice(game.priceCents)}</p>
        </div>
      </Link>
    </article>
  )
}
