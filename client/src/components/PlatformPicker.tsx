import { Check, ChevronDown, Monitor, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import PlatformIcon from './PlatformIcon'

interface PlatformPickerProps {
  label: string
  platforms: string[]
  value: string
  animationEnabled: boolean
  ownedPlatforms?: string[]
  disableOwned?: boolean
  disableUnowned?: boolean
  onChange: (platform: string) => void
  onAnimationComplete?: () => void
}

export default function PlatformPicker({
  label,
  platforms,
  value,
  animationEnabled,
  ownedPlatforms = [],
  disableOwned = false,
  disableUnowned = false,
  onChange,
  onAnimationComplete,
}: PlatformPickerProps) {
  const [open, setOpen] = useState(false)
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(
    () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
  )

  useEffect(() => {
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)')
    const updatePreference = () => setPrefersReducedMotion(preference.matches)
    preference.addEventListener('change', updatePreference)
    return () => preference.removeEventListener('change', updatePreference)
  }, [])

  useEffect(() => {
    if (!open) return
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false)
    }
    window.addEventListener('keydown', closeOnEscape)
    return () => window.removeEventListener('keydown', closeOnEscape)
  }, [open])

  const animate = animationEnabled && !prefersReducedMotion

  return (
    <div className="platform-picker">
      <span className="platform-picker-label">{label}</span>
      <button
        className="platform-picker-trigger"
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((current) => !current)}
      >
        <span className="platform-picker-current">{value ? <PlatformIcon platform={value} size={17} /> : <Monitor size={17} />}{value || 'Escolher plataforma'}</span>
        <ChevronDown className={open ? 'is-open' : ''} size={18} />
      </button>
      {open && (
        <div className="platform-picker-backdrop" onClick={() => setOpen(false)}>
        <div
          className={`platform-picker-panel${animate ? ' is-animated' : ''}`}
          role="dialog"
          aria-modal="true"
          aria-label={label}
          onClick={(event) => event.stopPropagation()}
          onAnimationEnd={(event) => {
            if (event.target === event.currentTarget && animate) onAnimationComplete?.()
          }}
        >
          <div className="platform-picker-heading">
            <span className="platform-picker-panel-title">Escolhe a plataforma</span>
            <button className="platform-picker-close" type="button" aria-label="Fechar" onClick={() => setOpen(false)}><X size={17} /></button>
          </div>
          <div className="platform-picker-options">
            {platforms.map((platform) => {
              const isOwned = ownedPlatforms.includes(platform)
              const isDisabled = (isOwned && disableOwned) || (!isOwned && disableUnowned)
              return (
                <button
                  className={`platform-picker-option${platform === value ? ' is-selected' : ''}${isOwned ? ' is-owned' : ''}${isDisabled ? ' is-disabled' : ''}${animate ? ' is-animated' : ''}`}
                  type="button"
                  key={platform}
                  aria-pressed={platform === value}
                  disabled={isDisabled}
                  onClick={() => {
                    onChange(platform)
                    setOpen(false)
                  }}
                >
                  <PlatformIcon platform={platform} size={19} />
                  <span>{platform}</span>
                  {isOwned
                    ? <span className="platform-picker-owned-badge"><Check size={13} /> Já tens</span>
                    : platform === value && <Check size={17} />}
                </button>
              )
            })}
          </div>
        </div>
        </div>
      )}
    </div>
  )
}
