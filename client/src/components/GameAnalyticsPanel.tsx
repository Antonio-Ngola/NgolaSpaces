import { Download, Eye, MessageCircle, ThumbsUp } from 'lucide-react'
import type { GameAnalyticsGame, GameAnalyticsSummary } from '../types'

interface GameAnalyticsPanelProps {
  summary: GameAnalyticsSummary
  heading?: string
}

const numberFormat = new Intl.NumberFormat('pt-AO')
const metrics = [
  { key: 'likeCount', title: 'Mais gostados', Icon: ThumbsUp, color: 'likes' },
  { key: 'downloadCount', title: 'Mais baixados', Icon: Download, color: 'downloads' },
  { key: 'commentCount', title: 'Mais comentados', Icon: MessageCircle, color: 'comments' },
  { key: 'viewCount', title: 'Visualizações por jogo', Icon: Eye, color: 'views' },
] as const

function metricValue(game: GameAnalyticsGame, key: typeof metrics[number]['key']) {
  return Number(game[key] ?? 0)
}

export default function GameAnalyticsPanel({ summary, heading = 'O que a comunidade prefere' }: GameAnalyticsPanelProps) {
  const totals = [
    { label: 'Gostos', value: summary.totals.likes, Icon: ThumbsUp, color: 'likes' },
    { label: 'Downloads', value: summary.totals.downloads, Icon: Download, color: 'downloads' },
    { label: 'Comentários', value: summary.totals.comments, Icon: MessageCircle, color: 'comments' },
    { label: 'Visualizações', value: summary.totals.views, Icon: Eye, color: 'views' },
  ].filter(({ value }) => Number(value) > 0)

  const charts = metrics.map(({ key, title, Icon, color }) => {
    const topGames = [...summary.games]
      .filter((game) => metricValue(game, key) > 0)
      .sort((left, right) => metricValue(right, key) - metricValue(left, key) || left.title.localeCompare(right.title))
      .slice(0, 3)
    return { key, title, Icon, color, topGames }
  }).filter(({ topGames }) => topGames.length > 0)

  if (totals.length === 0 && charts.length === 0) return null

  return (
    <section className="game-analytics-panel" aria-labelledby="game-analytics-title">
      <div className="section-heading analytics-heading">
        <div>
          <span className="eyebrow">RESUMO DA COMUNIDADE</span>
          <h2 id="game-analytics-title">{heading}</h2>
          <p>Gostos, downloads, comentários e visualizações em cada jogo activo.</p>
        </div>
      </div>
      <div className="analytics-summary-grid">
        {totals.map(({ label, value, Icon, color }) => (
          <article className={`analytics-total-card is-${color}`} key={label}>
            <Icon size={19} />
            <span>{label}</span>
            <strong>{numberFormat.format(Number(value) || 0)}</strong>
          </article>
        ))}
      </div>
      <div className="analytics-chart-grid">
        {charts.map(({ key, title, Icon, color, topGames }) => {
          const maxValue = Math.max(1, ...topGames.map((game) => metricValue(game, key)))
          return (
            <article className={`analytics-chart-card is-${color}`} key={key}>
              <h3><Icon size={17} />{title}</h3>
              <ol>
                {topGames.map((game, index) => {
                  const value = metricValue(game, key)
                  return <li key={game.id}>
                    <div className="analytics-game-label"><span className="analytics-rank">{index + 1}</span><span title={game.title}>{game.title}</span><strong>{numberFormat.format(value)}</strong></div>
                    <div className="analytics-bar-track" role="img" aria-label={`${game.title}: ${numberFormat.format(value)}`}>
                      <span style={{ width: `${Math.max(value > 0 ? 4 : 0, (value / maxValue) * 100)}%` }} />
                    </div>
                  </li>
                })}
              </ol>
            </article>
          )
        })}
      </div>
    </section>
  )
}
