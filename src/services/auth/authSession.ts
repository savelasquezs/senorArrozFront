import { purgeMedia } from '@/helpers/whatsappPendingMedia'
import axios from 'axios'
import type { LoginResponse, User } from '@/types/auth'
import { redirectToLogin } from './authNavigation'
import { WEB_CLIENT_HEADER, WEB_CLIENT_HEADER_VALUE } from '@/constants/deliveryApp'

const ACCESS_TOKEN_KEY = 'auth_token'
const REFRESH_TOKEN_KEY = 'refresh_token'
const USER_DATA_KEY = 'user_data'
const DEFAULT_API_URL = 'http://localhost:8080/api'

type RefreshResponse = Pick<LoginResponse, 'token'> &
    Partial<Pick<LoginResponse, 'refreshToken' | 'user'>>

interface SessionSnapshot {
    token: string | null
    refreshToken: string | null
    user: User | null
}

let refreshPromise: Promise<string | null> | null = null
let refreshTimer: ReturnType<typeof setTimeout> | null = null
const TOKEN_REFRESH_LEEWAY_SECONDS = 120
const REFRESH_RETRY_MS = 30_000
const REFRESH_LOCK = 'senorarroz-auth-refresh'

function getApiBaseUrl(): string {
    return import.meta.env.VITE_API_URL || DEFAULT_API_URL
}

function parseStoredUser(raw: string | null): User | null {
    if (!raw) {
        return null
    }

    try {
        return JSON.parse(raw) as User
    } catch {
        clearSession()
        return null
    }
}

export function getSessionSnapshot(): SessionSnapshot {
    return {
        token: localStorage.getItem(ACCESS_TOKEN_KEY),
        refreshToken: localStorage.getItem(REFRESH_TOKEN_KEY),
        user: parseStoredUser(localStorage.getItem(USER_DATA_KEY)),
    }
}

export function getAccessToken(): string | null {
    return localStorage.getItem(ACCESS_TOKEN_KEY)
}

export function hasAccessToken(): boolean {
    return !!getAccessToken()
}

export function getRefreshToken(): string | null {
    return localStorage.getItem(REFRESH_TOKEN_KEY)
}

export function getStoredUser(): User | null {
    return parseStoredUser(localStorage.getItem(USER_DATA_KEY))
}

export function persistSession(data: LoginResponse): void {
    localStorage.setItem(REFRESH_TOKEN_KEY, data.refreshToken)
    localStorage.setItem(USER_DATA_KEY, JSON.stringify(data.user))
    localStorage.setItem(ACCESS_TOKEN_KEY, data.token)
    scheduleTokenRefresh(data.token)
}

export function updateSessionTokens(data: RefreshResponse): void {
    if (data.refreshToken) {
        localStorage.setItem(REFRESH_TOKEN_KEY, data.refreshToken)
    }

    if (data.user) {
        localStorage.setItem(USER_DATA_KEY, JSON.stringify(data.user))
    }

    localStorage.setItem(ACCESS_TOKEN_KEY, data.token)
    scheduleTokenRefresh(data.token)
}

export function updateStoredUser(user: User): void {
    localStorage.setItem(USER_DATA_KEY, JSON.stringify(user))
}

export function clearSession(): void {
    purgeMedia(true)
    try {
        for (const key of Object.keys(sessionStorage)) if (key.startsWith('whatsapp:text-queue:')) sessionStorage.removeItem(key)
    } catch {}
    if (refreshTimer) {
        clearTimeout(refreshTimer)
        refreshTimer = null
    }
    localStorage.removeItem(ACCESS_TOKEN_KEY)
    localStorage.removeItem(REFRESH_TOKEN_KEY)
    localStorage.removeItem(USER_DATA_KEY)
}

function readTokenClaims(token: string | null): { exp?: number; session_id?: string } | null {
    if (!token) return null
    try {
        const payload = token.split('.')[1]
        if (!payload) return null
        const normalized = payload.replace(/-/g, '+').replace(/_/g, '/')
        return JSON.parse(atob(normalized.padEnd(normalized.length + (4 - normalized.length % 4) % 4, '=')))
    } catch {
        return null
    }
}

function readTokenExpiration(token: string | null): number | null {
    const exp = readTokenClaims(token)?.exp
    return typeof exp === 'number' ? exp : null
}

function sameSession(left: string | null, right: string | null): boolean {
    if (!left || !right) return false
    if (left === right) return true
    const session = readTokenClaims(left)?.session_id
    return !!session && session === readTokenClaims(right)?.session_id
}

function scheduleTokenRefresh(token: string | null, retry = false): void {
    if (refreshTimer) {
        clearTimeout(refreshTimer)
        refreshTimer = null
    }

    const expiresAt = readTokenExpiration(token)
    if (!expiresAt) return

    const delay = retry ? REFRESH_RETRY_MS :
        Math.max(1000, (expiresAt - Math.floor(Date.now() / 1000) - TOKEN_REFRESH_LEEWAY_SECONDS) * 1000)
    refreshTimer = setTimeout(() => {
        refreshTimer = null
        void refreshAccessToken()
    }, delay)
}

export async function getValidAccessToken(): Promise<string | null> {
    const token = getAccessToken()
    const expiresAt = readTokenExpiration(token)
    if (!token || !expiresAt) return token

    const secondsRemaining = expiresAt - Math.floor(Date.now() / 1000)
    if (secondsRemaining <= TOKEN_REFRESH_LEEWAY_SECONDS) {
        const refreshed = await refreshAccessToken(token)
        const current = getAccessToken()
        return refreshed ?? (sameSession(current, token) && expiresAt > Math.floor(Date.now() / 1000) ? current : null)
    }

    return token
}

async function renewSession(expectedAccessToken: string): Promise<string | null> {
    const accessToken = getAccessToken()
    const refreshToken = getRefreshToken()
    if (!accessToken || !refreshToken || !sameSession(accessToken, expectedAccessToken)) return null
    if (accessToken !== expectedAccessToken) return accessToken

    const refreshClient = axios.create({
        baseURL: getApiBaseUrl(),
        timeout: 10000,
        headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${accessToken}`,
            [WEB_CLIENT_HEADER]: WEB_CLIENT_HEADER_VALUE,
        },
    })

    try {
        const { data } = await refreshClient.post<RefreshResponse>('/auth/refresh', { refreshToken })
        const current = getAccessToken()
        if (current !== accessToken || getRefreshToken() !== refreshToken) {
            return sameSession(current, accessToken) ? current : null
        }
        updateSessionTokens({
            token: data.token,
            refreshToken: data.refreshToken ?? refreshToken,
            user: data.user,
        })
        return data.token
    } catch (error) {
        const current = getAccessToken()
        if (current !== accessToken || getRefreshToken() !== refreshToken) {
            return sameSession(current, accessToken) ? current : null
        }

        const status = (error as { response?: { status?: number } })?.response?.status
        if (status === 400 || status === 401 || status === 403 || status === 426) {
            clearSession()
            redirectToLogin()
        } else {
            scheduleTokenRefresh(accessToken, true)
        }
        return null
    }
}

export async function refreshAccessToken(expectedAccessToken = getAccessToken()): Promise<string | null> {
    if (!expectedAccessToken) return null
    const current = getAccessToken()
    if (!sameSession(current, expectedAccessToken)) return null
    if (current !== expectedAccessToken) return current
    if (refreshPromise) return refreshPromise

    const renew = () => renewSession(expectedAccessToken)
    refreshPromise = (navigator.locks
        ? navigator.locks.request(REFRESH_LOCK, renew)
        : renew()
    ).finally(() => {
        refreshPromise = null
    })

    return refreshPromise
}

window.addEventListener('storage', (event) => {
    if (event.key === ACCESS_TOKEN_KEY) {
        scheduleTokenRefresh(getAccessToken())
        if (!getAccessToken() && event.oldValue) redirectToLogin()
    }
})

scheduleTokenRefresh(getAccessToken())
