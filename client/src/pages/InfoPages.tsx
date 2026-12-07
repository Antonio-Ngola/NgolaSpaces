import { ArrowRight, Compass, Globe2, Mail, ShieldCheck, Sparkles } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { EmptyState, ErrorState, LoadingState } from '../components/Feedback'
import { api } from '../services/api'
import type { AdminTeamMember } from '../types'

const historyChapters = [
  {
    number: '01',
    title: 'Uma ideia com ambição',
    text: 'A história institucional apresenta António Ngola, aluno do ITEL, com o sonho de criar uma distribuidora de jogos. A NgolaSpaces começa por dar nome e forma a essa vontade.',
  },
  {
    number: '02',
    title: 'O apoio de quem está por perto',
    text: 'Os textos originais destacam o apoio da família e de pessoas próximas. A iniciativa cresce com contributos de quem acredita que a ideia pode tornar-se algo concreto.',
  },
  {
    number: '03',
    title: 'Da ideia à plataforma',
    text: 'O projecto passa a ter uma presença digital própria. Em vez de ficar apenas na intenção, começa a reunir informação sobre jogos e a apresentar a identidade NgolaSpaces.',
  },
  {
    number: '04',
    title: 'O que já existe hoje',
    text: 'A versão actual inclui um catálogo ligado à base de dados, contas de utilizador, perfis e uma biblioteca pessoal. É uma base funcional para continuar a desenvolver o projecto.',
  },
  {
    number: '05',
    title: 'Um próximo capítulo em aberto',
    text: 'A visão é continuar a melhorar a plataforma e a acrescentar funcionalidades com responsabilidade. Pagamentos, downloads e outros serviços só serão anunciados quando estiverem realmente disponíveis.',
  },
]

export function AboutPage() {
  return (
    <section className="page-container page-section">
      <div className="page-intro">
        <span className="eyebrow">SOBRE A PLATAFORMA</span>
        <h1>Um espaço para <span>quem joga.</span></h1>
        <p>A NgolaSpaces nasceu da vontade de criar uma plataforma de jogos com raízes em Angola e espaço para crescer com a comunidade.</p>
      </div>
      <div className="values-grid">
        <article className="value-card"><Compass /><span className="eyebrow">DESCOBERTA</span><h2>Novas aventuras</h2><p>Um catálogo claro, onde cada título pode ser explorado sem promessas que a plataforma ainda não consegue cumprir.</p></article>
        <article className="value-card"><ShieldCheck /><span className="eyebrow">CONTA PESSOAL</span><h2>A tua biblioteca</h2><p>Os jogos adquiridos ficam associados à conta e podem ser consultados na área pessoal.</p></article>
        <article className="value-card"><Globe2 /><span className="eyebrow">IDENTIDADE</span><h2>Feita para evoluir</h2><p>Uma iniciativa angolana que pretende aproximar pessoas e experiências de jogo.</p></article>
      </div>
      <div className="story-callout">
        <Sparkles size={24} />
        <div><span className="eyebrow">A NOSSA HISTÓRIA</span><h2>Um projecto em construção, com uma visão própria.</h2><p>Conhece o percurso e as pessoas que fazem parte da história da NgolaSpaces.</p></div>
        <Link className="text-link" to="/history">Ler história <ArrowRight size={16} /></Link>
      </div>
    </section>
  )
}

export function HistoryPage() {
  return (
    <section className="page-container page-section history-page">
      <div className="page-intro history-intro">
        <span className="eyebrow">ORIGEM E PERCURSO</span>
        <h1>Uma ideia que <span>ganhou espaço.</span></h1>
        <p>Da vontade de criar uma distribuidora de jogos à construção de uma plataforma digital, a NgolaSpaces continua a desenvolver a sua própria história.</p>
      </div>
      <div className="timeline">
        {historyChapters.map((chapter) => (
          <article className="timeline-item" key={chapter.number}>
            <span>{chapter.number}</span>
            <div><h2>{chapter.title}</h2><p>{chapter.text}</p></div>
          </article>
        ))}
      </div>
      <section className="history-current" aria-labelledby="history-current-title">
        <span className="eyebrow">A PLATAFORMA HOJE</span>
        <h2 id="history-current-title">Uma base real para continuar a crescer.</h2>
        <p>A NgolaSpaces já permite explorar o catálogo, criar uma conta e consultar os jogos associados à biblioteca. O desenvolvimento continua por etapas, sem apresentar como disponíveis serviços que ainda não foram implementados.</p>
        <div className="history-highlights">
          <article><strong>Catálogo</strong><span>Jogos apresentados a partir da base de dados.</span></article>
          <article><strong>Conta</strong><span>Perfil pessoal e gestão de sessão.</span></article>
          <article><strong>Biblioteca</strong><span>Consulta dos jogos associados à conta.</span></article>
        </div>
      </section>
      <p className="content-disclaimer">Os capítulos não incluem datas, métricas ou resultados que não estejam confirmados nos conteúdos do projecto.</p>
    </section>
  )
}

export function TeamPage() {
  const [team, setTeam] = useState<AdminTeamMember[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    const controller = new AbortController()
    api.team(controller.signal)
      .then(({ members }) => setTeam(members))
      .catch((cause: unknown) => {
        if (cause instanceof DOMException && cause.name === 'AbortError') return
        setError(cause instanceof Error ? cause.message : 'Não foi possível carregar a equipa.')
      })
      .finally(() => setLoading(false))
    return () => controller.abort()
  }, [])

  return (
    <section className="page-container page-section team-page">
      <div className="page-intro team-page-intro">
        <span className="eyebrow">PESSOAS NGOLASPACES</span>
        <h1>Feita por pessoas, <span>para jogadores.</span></h1>
        <p>Conhece as pessoas que fazem parte da equipa NgolaSpaces.</p>
      </div>
      {loading && <LoadingState label="A carregar a equipa…" />}
      {error && <ErrorState message={error} />}
      {!loading && !error && team.length === 0 && <EmptyState title="A equipa ainda não foi apresentada" message="Volta mais tarde para conhecer a equipa NgolaSpaces." />}
      {!loading && !error && team.length > 0 && <div className="team-grid">
        {team.map((member) => (
          <article className="team-card" key={member.name}>
            {member.imageUrl
              ? <img src={member.imageUrl} alt={`Retrato de ${member.name}`} loading="lazy" />
              : <div className="team-avatar-placeholder" aria-hidden="true">{member.name.split(' ').map((part) => part[0]).slice(0, 2).join('')}</div>}
            <div><h2>{member.name}</h2><p>{member.role}</p></div>
          </article>
        ))}
      </div>}
    </section>
  )
}

export function ContactPage() {
  return (
    <section className="page-container page-section contact-layout">
      <div className="page-intro">
        <span className="eyebrow">CONTACTO</span>
        <h1>Estamos a preparar <span>novos canais.</span></h1>
        <p>Os ficheiros actuais não definem um endpoint ou endereço de contacto oficial. Por isso, não mostramos um formulário que não possa enviar mensagens.</p>
      </div>
      <div className="contact-notice">
        <Mail size={24} />
        <div><h2>Formulário ainda não ligado</h2><p>Quando existir um canal de contacto confirmado, será disponibilizado aqui.</p></div>
      </div>
    </section>
  )
}

export function NotFoundPage() {
  return (
    <section className="page-container page-section not-found">
      <span className="eyebrow">ERRO 404</span>
      <h1>Este caminho ainda não existe.</h1>
      <p>Volta ao início ou explora os jogos disponíveis.</p>
      <div><Link className="button button-accent" to="/">Página inicial <ArrowRight size={16} /></Link><Link className="text-link" to="/store">Abrir catálogo</Link></div>
    </section>
  )
}
