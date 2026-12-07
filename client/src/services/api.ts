import type {
  AdminGame,
  AdminPurchase,
  AdminTeamMember,
  AdminUser,
  CartItem,
  CurrencyRate,
  Game,
  GameAnalyticsSummary,
  GameComment,
  GameScreenshot,
  User,
} from '../types'

const apiBaseUrl = import.meta.env.VITE_API_BASE_URL ?? ''

export class ApiError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly code?: string,
  ) {
    super(message)
    this.name = 'ApiError'
  }
}

export interface ProfileActivity {
  likedGames: (Game & { owned: boolean })[]
  commentedGames: (Game & { owned: boolean; lastCommentedAt: string })[]
  favoriteGames: (Game & { owned: boolean })[]
  cartCount: number
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers)
  if (init.body && !(init.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json')
  }

  const response = await fetch(`${apiBaseUrl}${path}`, {
    ...init,
    headers,
    credentials: 'include',
  })
  const contentType = response.headers.get('content-type') ?? ''
  const payload = contentType.includes('application/json')
    ? await response.json() as { message?: string; code?: string }
    : await response.text()

  if (!response.ok) {
    const message = typeof payload === 'object' && payload && 'message' in payload
      ? String(payload.message)
      : 'Não foi possível concluir o pedido.'
    const code = typeof payload === 'object' && payload && 'code' in payload
      ? String(payload.code)
      : undefined
    throw new ApiError(message, response.status, code)
  }

  return payload as T
}

export const api = {
  currentUser: (signal?: AbortSignal) => request<{ user: User }>('/api/auth/me', { signal }),
  oauthProviders: (signal?: AbortSignal) =>
    request<{ providers: { google: boolean; facebook: boolean; discord: boolean } }>('/api/auth/providers', { signal }),
  register: (data: { username: string; email: string; password: string }) =>
    request<{ success: boolean; user: User }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({ username: data.username, email: data.email, senha: data.password }),
    }),
  login: (email: string, password: string) =>
    request<{ success: boolean; user: User }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, senha: password }),
    }),
  logout: () => request<{ success: boolean }>('/api/auth/logout', { method: 'POST' }),
  games: (signal?: AbortSignal) =>
    request<{ games: Game[] }>('/api/games', { signal }),
  analyticsSummary: (signal?: AbortSignal) =>
    request<GameAnalyticsSummary>('/api/analytics/summary', { signal }),
  team: (signal?: AbortSignal) =>
    request<{ members: AdminTeamMember[] }>('/api/team', { signal }),
  game: (slug: string, signal?: AbortSignal) =>
    request<{ game: Game }>(`/api/games/${encodeURIComponent(slug)}`, { signal }),
  gameDownloadUrl: (slug: string, platform?: string) => {
    const query = platform ? `?platform=${encodeURIComponent(platform)}` : ''
    return `${apiBaseUrl}/api/games/${encodeURIComponent(slug)}/download${query}`
  },
  recordGameView: (slug: string) =>
    request<{ success: boolean; viewCount: number }>(`/api/games/${encodeURIComponent(slug)}/views`, { method: 'POST' }),
  gameComments: (slug: string, signal?: AbortSignal) =>
    request<{ comments: GameComment[] }>(`/api/games/${encodeURIComponent(slug)}/comments`, { signal }),
  addGameComment: (slug: string, body: string) =>
    request<{ success: boolean; comment: GameComment }>(`/api/games/${encodeURIComponent(slug)}/comments`, {
      method: 'POST',
      body: JSON.stringify({ body }),
    }),
  updateGameComment: (commentId: number, body: string) =>
    request<{ success: boolean; comment: GameComment }>(`/api/comments/${commentId}`, {
      method: 'PUT',
      body: JSON.stringify({ body }),
    }),
  deleteGameComment: (commentId: number) =>
    request<{ success: boolean }>(`/api/comments/${commentId}`, { method: 'DELETE' }),
  setGameLike: (slug: string, liked: boolean) =>
    request<{ success: boolean; liked: boolean; likeCount: number }>(`/api/games/${encodeURIComponent(slug)}/like`, {
      method: liked ? 'POST' : 'DELETE',
    }),
  setCommentReaction: (commentId: number, reaction: 'like' | 'dislike' | null) =>
    request<{ success: boolean; reaction: 'like' | 'dislike' | null; likeCount: number; dislikeCount: number }>(`/api/comments/${commentId}/reaction`, {
      method: 'PUT',
      body: JSON.stringify({ reaction }),
    }),
  setGameFavorite: (slug: string, favorited: boolean) =>
    request<{ success: boolean; favorited: boolean }>(`/api/games/${encodeURIComponent(slug)}/favorite`, {
      method: favorited ? 'POST' : 'DELETE',
    }),
  favorites: (signal?: AbortSignal) => request<{ games: Game[] }>('/api/favorites', { signal }),
  currencyRates: (signal?: AbortSignal) =>
    request<{ rates: CurrencyRate[] }>('/api/currency-rates', { signal }),
  adminCurrencyRates: (signal?: AbortSignal) =>
    request<{ rates: CurrencyRate[] }>('/api/admin/currency-rates', { signal }),
  updateCurrencyRate: (currency: CurrencyRate['currency'], rateToAoa: number) =>
    request<{ success: boolean; rate: CurrencyRate }>(`/api/admin/currency-rates/${currency}`, {
      method: 'PUT',
      body: JSON.stringify({ rateToAoa }),
    }),
  cart: (signal?: AbortSignal) => request<{ items: CartItem[] }>('/api/cart', { signal }),
  addToCart: (gameId: number, platform: string) =>
    request<{ success: boolean; cartItemId: number; game: Game }>('/api/cart', {
      method: 'POST',
      body: JSON.stringify({ gameId, platform }),
    }),
  removeCartItem: (cartItemId: number) =>
    request<{ success: boolean }>(`/api/cart/${cartItemId}`, { method: 'DELETE' }),
  checkout: (currency: CurrencyRate['currency'], paymentMethod: string, cartItemIds: number[]) =>
    request<{
      success: boolean
      order: { id: number; status: string; currency: CurrencyRate['currency']; totalCurrency: number | string; createdAt: string }
      itemCount: number
    }>('/api/cart/checkout', {
      method: 'POST',
      body: JSON.stringify({ currency, paymentMethod, cartItemIds }),
    }),
  library: (signal?: AbortSignal) =>
    request<{ games: Game[] }>('/api/library', { signal }),
  dashboard: (signal?: AbortSignal) =>
    request<{ user: User; gamesOwned: number }>('/api/dashboard', { signal }),
  profileActivity: (signal?: AbortSignal) =>
    request<ProfileActivity>('/api/profile/activity', { signal }),
  updateProfile: (data: {
    username: string
    email: string
    phoneNumber: string
    currentPassword: string
    newPassword: string
  }) =>
    request<{ success: boolean; user: User }>('/api/profile', {
      method: 'PUT',
      body: JSON.stringify(data),
    }),
  phoneCodeOptions: (signal?: AbortSignal) =>
    request<{ channels: { channel: AccountCodeChannel; destination: string }[] }>('/api/profile/phone-code-options', { signal }),
  requestPhoneCode: (channel: AccountCodeChannel) =>
    request<{ success: boolean; destination: string }>('/api/profile/phone-code', {
      method: 'POST',
      body: JSON.stringify({ channel }),
    }),
  verifyPhoneCode: (code: string) =>
    request<{ success: boolean; user: User }>('/api/profile/verify-phone', {
      method: 'POST',
      body: JSON.stringify({ code }),
    }),
  deactivateAccount: (password: string) =>
    request<{ success: boolean; expiresAt: string }>('/api/profile/deactivate', {
      method: 'POST',
      body: JSON.stringify({ password }),
    }),
  deleteOwnAccount: (password: string, confirmUsername: string) =>
    request<{ success: boolean }>('/api/profile', {
      method: 'DELETE',
      body: JSON.stringify({ password, confirmUsername }),
    }),
  reactivationOptions: (signal?: AbortSignal) =>
    request<{
      expiresAt: string
      channels: { channel: AccountCodeChannel; destination: string }[]
    }>('/api/account/reactivation-options', { signal }),
  reactivationProfile: (signal?: AbortSignal) =>
    request<{ user: User; expiresAt: string; gamesOwned: number; games: Game[] }>('/api/account/reactivation-profile', { signal }),
  requestReactivationCode: (channel: AccountCodeChannel) =>
    request<{ success: boolean; destination: string }>('/api/account/reactivation-code', {
      method: 'POST',
      body: JSON.stringify({ channel }),
    }),
  reactivateAccount: (code: string) =>
    request<{ success: boolean; user: User }>('/api/account/reactivate', {
      method: 'POST',
      body: JSON.stringify({ code }),
    }),
  updatePlatformAnimationPreference: (enabled: boolean) =>
    request<{ success: boolean; user: User }>('/api/profile/preferences', {
      method: 'PUT',
      body: JSON.stringify({ platformAnimationEnabled: enabled }),
    }),
  acquire: (gameId: number, platform: string) =>
    request<{ success: boolean; game: Game }>('/api/purchases', {
      method: 'POST',
      body: JSON.stringify({ gameId, platform }),
    }),
  removeFromLibrary: (acquisitionId: number) =>
    request<{ success: boolean }>(`/api/library/${acquisitionId}`, { method: 'DELETE' }),
  removeManyFromLibrary: (acquisitionIds: number[]) =>
    request<{ success: boolean; acquisitionIds: number[] }>('/api/library/remove-many', {
      method: 'POST',
      body: JSON.stringify({ acquisitionIds }),
    }),
  uploadAvatar: (file: File) => {
    const formData = new FormData()
    formData.append('avatar', file)
    return request<{ success: boolean; user: User }>('/api/profile/avatar', {
      method: 'POST',
      body: formData,
    })
  },
  adminGames: (signal?: AbortSignal) =>
    request<{ games: AdminGame[] }>('/api/admin/games', { signal }),
  adminAnalytics: (signal?: AbortSignal) =>
    request<GameAnalyticsSummary>('/api/admin/analytics', { signal }),
  adminTeam: (signal?: AbortSignal) =>
    request<{ members: AdminTeamMember[] }>('/api/admin/team', { signal }),
  createTeamMember: (data: Omit<AdminTeamMember, 'id' | 'displayOrder'>) =>
    request<{ success: boolean; member: AdminTeamMember; warning?: string | null }>('/api/admin/team', {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  updateTeamMember: (id: number, data: Omit<AdminTeamMember, 'id' | 'displayOrder'>) =>
    request<{ success: boolean; member: AdminTeamMember; warning?: string | null }>(`/api/admin/team/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    }),
  uploadTeamMemberImage: (id: number, file: File) => {
    const formData = new FormData()
    formData.append('image', file)
    return request<{ success: boolean; member: AdminTeamMember; warning: string | null }>(`/api/admin/team/${id}/image`, {
      method: 'POST',
      body: formData,
    })
  },
  removeTeamMemberImage: (id: number) =>
    request<{ success: boolean; member: AdminTeamMember; warning: string | null }>(`/api/admin/team/${id}/image`, { method: 'DELETE' }),
  deleteTeamMember: (id: number) =>
    request<{ success: boolean; warning?: string | null }>('/api/admin/team/' + id, { method: 'DELETE' }),
  adminUsers: (signal?: AbortSignal) =>
    request<{ users: AdminUser[] }>('/api/admin/users', { signal }),
  adminPurchases: (signal?: AbortSignal) =>
    request<{ purchases: AdminPurchase[] }>('/api/admin/purchases', { signal }),
  removeAdminPurchase: (id: number) =>
    request<{ success: boolean }>(`/api/admin/purchases/${id}`, { method: 'DELETE' }),
  createUser: (data: { name: string; username: string; email: string; password: string; role: AdminUser['role'] }) =>
    request<{ success: boolean; user: AdminUser }>('/api/admin/users', {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  updateUser: (id: number, data: { name: string; username: string; email: string; password?: string; role: AdminUser['role']; accountStatus: AdminUser['accountStatus'] }) =>
    request<{ success: boolean; user: AdminUser }>(`/api/admin/users/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    }),
  deleteUser: (id: number) =>
    request<{ success: boolean; warning: string | null }>(`/api/admin/users/${id}`, { method: 'DELETE' }),
  createGame: (data: Omit<AdminGame, 'id' | 'slug' | 'coverUrl' | 'purchaseCount' | 'screenshots' | 'viewCount' | 'likeCount' | 'commentCount' | 'likedByUser' | 'favoritedByUser'>) =>
    request<{ success: boolean; game: AdminGame }>('/api/admin/games', {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  updateGame: (id: number, data: Omit<AdminGame, 'id' | 'slug' | 'coverUrl' | 'purchaseCount' | 'screenshots' | 'viewCount' | 'likeCount' | 'commentCount' | 'likedByUser' | 'favoritedByUser'>) =>
    request<{ success: boolean; game: AdminGame }>(`/api/admin/games/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    }),
  deleteGame: (id: number) =>
    request<{ success: boolean }>(`/api/admin/games/${id}`, { method: 'DELETE' }),
  uploadGameCover: (id: number, file: File) => {
    const formData = new FormData()
    formData.append('cover', file)
    return request<{ success: boolean; game: Pick<AdminGame, 'id' | 'coverUrl'> }>(`/api/admin/games/${id}/cover`, {
      method: 'POST',
      body: formData,
    })
  },
  uploadGameScreenshots: (id: number, files: File[]) => {
    const formData = new FormData()
    files.forEach((file) => formData.append('screenshots', file))
    return request<{ success: boolean; screenshots: GameScreenshot[] }>(`/api/admin/games/${id}/screenshots`, {
      method: 'POST',
      body: formData,
    })
  },
  removeGameScreenshot: (gameId: number, screenshotId: number) =>
    request<{ success: boolean; warning: string | null }>(`/api/admin/games/${gameId}/screenshots/${screenshotId}`, {
      method: 'DELETE',
    }),
}

export type AccountCodeChannel = 'email' | 'sms' | 'whatsapp'
