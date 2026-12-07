import { Gamepad2 } from 'lucide-react'
import {
  FaAndroid,
  FaApple,
  FaAppStoreIos,
  FaPlaystation,
  FaSteam,
  FaWindows,
  FaXbox,
} from 'react-icons/fa6'
import { SiEpicgames, SiLinux } from 'react-icons/si'

interface PlatformIconProps {
  platform: string
  size?: number
}

export default function PlatformIcon({ platform, size = 16 }: PlatformIconProps) {
  const normalized = platform.trim().toLocaleLowerCase()
  const iconProps = { size, 'aria-hidden': true as const }

  if (normalized.includes('playstation') || /\bps\s?[345]\b/.test(normalized)) return <FaPlaystation {...iconProps} />
  if (normalized.includes('xbox')) return <FaXbox {...iconProps} />
  if (normalized.includes('nintendo') || normalized.includes('switch')) return <Gamepad2 {...iconProps} />
  if (normalized.includes('steam')) return <FaSteam {...iconProps} />
  if (normalized.includes('epic')) return <SiEpicgames {...iconProps} />
  if (normalized.includes('android')) return <FaAndroid {...iconProps} />
  if (normalized.includes('ios') || normalized.includes('iphone') || normalized.includes('ipad')) return <FaAppStoreIos {...iconProps} />
  if (normalized.includes('mac') || normalized.includes('apple')) return <FaApple {...iconProps} />
  if (normalized.includes('linux')) return <SiLinux {...iconProps} />
  if (normalized.includes('windows') || normalized === 'pc') return <FaWindows {...iconProps} />
  return <Gamepad2 {...iconProps} />
}
