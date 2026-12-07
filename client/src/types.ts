export interface User {
  id: number
  name: string
  username: string
  email: string
  phoneNumber: string | null
  phoneVerified: boolean
  avatarUrl: string | null
  role: 'user' | 'admin'
  platformAnimationEnabled: boolean
  hasPassword: boolean
  accountStatus: 'active' | 'deactivated'
  deactivatedAt: string | null
}

export interface Game {
  id: number
  owned?: boolean
  acquisitionId?: number
  slug: string
  title: string
  platform: string
  genre: string | null
  description: string | null
  minimumRequirements?: string | null
  recommendedRequirements?: string | null
  fileSize?: string | null
  installationGuide?: string | null
  gameplayVideoUrl?: string | null
  downloadUrl?: string | null
  downloadAvailable?: boolean
  screenshots?: GameScreenshot[]
  viewCount?: number | string
  downloadCount?: number | string
  likeCount?: number
  commentCount?: number
  likedByUser?: boolean
  favoritedByUser?: boolean
  coverUrl: string | null
  priceCents: number
  featured?: boolean
  acquiredAt?: string
}

export interface GameScreenshot {
  id: number
  imageUrl: string
}

export interface GameComment {
  id: number
  body: string
  createdAt: string
  updatedAt?: string
  userId: number
  userName: string
  username: string
  avatarUrl: string | null
  likeCount: number
  dislikeCount: number
  likedByUser: boolean
  dislikedByUser: boolean
}

export interface CartItem {
  cartItemId: number
  id: number
  gameId: number
  slug: string
  title: string
  platform: string
  genre: string | null
  description: string | null
  coverUrl: string | null
  priceCents: number
  isActive: boolean
}

export interface CurrencyRate {
  currency: 'AOA' | 'USD' | 'EUR'
  rateToAoa: number | string | null
  updatedAt?: string
}

export interface GameAnalyticsGame {
  id: number
  title: string
  likeCount: number
  downloadCount: number | string
  commentCount: number
  viewCount: number
}

export interface GameAnalyticsSummary {
  totals: { likes: number; downloads: number; comments: number; views: number }
  games: GameAnalyticsGame[]
}

export interface AdminGame extends Game {
  featured: boolean
  isActive: boolean
  purchaseCount?: number
}

export interface AdminUser {
  id: number
  name: string
  username: string
  email: string
  avatarUrl: string | null
  role: 'user' | 'admin'
  accountStatus: 'active' | 'deactivated'
  deactivatedAt: string | null
}

export interface AdminTeamMember {
  id: number
  name: string
  role: string
  imageUrl: string | null
  displayOrder: number
}

export interface AdminPurchase {
  id: number
  gameId: number
  userName: string
  userEmail: string
  gameTitle: string
  platform: string
  priceCents: number
  acquiredAt: string
}
