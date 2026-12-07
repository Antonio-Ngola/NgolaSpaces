import { ChevronDown, Grid2X2, List, Search } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { KeyboardEvent } from 'react'

export type GameViewMode = 'grid' | 'list'

interface GameViewControlsProps {
  query: string
  onQueryChange: (value: string) => void
  view: GameViewMode
  onViewChange: (view: GameViewMode) => void
  placeholder?: string
  className?: string
}

export default function GameViewControls({
  query,
  onQueryChange,
  view,
  onViewChange,
  placeholder = 'Pesquisar jogos',
  className = '',
}: GameViewControlsProps) {
  const [menuOpen, setMenuOpen] = useState(false)
  const menuRef = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    function closeOnOutsideClick(event: MouseEvent) {
      if (event.target instanceof Node && !menuRef.current?.contains(event.target)) setMenuOpen(false)
    }

    document.addEventListener('mousedown', closeOnOutsideClick)
    return () => document.removeEventListener('mousedown', closeOnOutsideClick)
  }, [])

  function handleMenuKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === 'Escape' && menuOpen) {
      setMenuOpen(false)
      triggerRef.current?.focus()
    }
  }

  return (
    <div className={`game-view-controls${className ? ` ${className}` : ''}`} onKeyDown={handleMenuKeyDown}>
      <label className="search-field game-list-search">
        <Search size={18} aria-hidden="true" />
        <span className="sr-only">{placeholder}</span>
        <input value={query} onChange={(event) => onQueryChange(event.target.value)} placeholder={placeholder} />
      </label>
      <div className="view-menu-wrap" ref={menuRef}>
        <button
          className="button button-outline view-menu-trigger"
          type="button"
          ref={triggerRef}
          aria-expanded={menuOpen}
          aria-haspopup="menu"
          onClick={() => setMenuOpen((open) => !open)}
        >
          Visualização <ChevronDown size={16} aria-hidden="true" />
        </button>
        {menuOpen && (
          <div className="view-mode-menu" role="menu" aria-label="Modo de visualização">
            <button type="button" role="menuitemradio" aria-checked={view === 'grid'} onClick={() => { onViewChange('grid'); setMenuOpen(false) }}>
              <Grid2X2 size={16} aria-hidden="true" /> Em blocos
            </button>
            <button type="button" role="menuitemradio" aria-checked={view === 'list'} onClick={() => { onViewChange('list'); setMenuOpen(false) }}>
              <List size={17} aria-hidden="true" /> Em lista
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
