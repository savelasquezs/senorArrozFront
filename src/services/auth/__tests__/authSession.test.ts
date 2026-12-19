import type { LoginResponse, User } from '@/types/auth'

const { axiosCreateMock, redirectToLoginMock } = vi.hoisted(() => ({
    axiosCreateMock: vi.fn(),
    redirectToLoginMock: vi.fn(),
}))

vi.mock('axios', () => ({
    default: {
        create: axiosCreateMock,
    },
    create: axiosCreateMock,
}))

vi.mock('@/services/auth/authNavigation', () => ({
    redirectToLogin: redirectToLoginMock,
}))

describe('authSession', () => {
    const user: User = {
        id: 7,
        name: 'Santiago',
        email: 'santiago@example.com',
        phone: '3001234567',
        active: true,
        role: 'Admin',
        branchId: 1,
        branchName: 'Centro',
    }

    const loginResponse: LoginResponse = {
        token: 'access-token',
        refreshToken: 'refresh-token',
        expiresAt: '2026-12-31T00:00:00Z',
        user,
    }

    beforeEach(() => {
        localStorage.clear()
        axiosCreateMock.mockReset()
        redirectToLoginMock.mockReset()
    })

    it('persists and clears the stored session', async () => {
        const authSession = await import('@/services/auth/authSession')

        authSession.persistSession(loginResponse)

        expect(authSession.getSessionSnapshot()).toEqual({
            token: 'access-token',
            refreshToken: 'refresh-token',
            user,
        })
        expect(authSession.hasAccessToken()).toBe(true)

        authSession.clearSession()

        expect(authSession.getSessionSnapshot()).toEqual({
            token: null,
            refreshToken: null,
            user: null,
        })
        expect(authSession.hasAccessToken()).toBe(false)
    })

    it('refreshes the session using the expired access token and updates stored tokens', async () => {
        vi.resetModules()

        const refreshClient = {
            post: vi.fn().mockResolvedValue({
                data: {
                    token: 'new-access-token',
                    refreshToken: 'new-refresh-token',
                    user,
                },
            }),
        }
        axiosCreateMock.mockReturnValue(refreshClient)

        const authSession = await import('@/services/auth/authSession')
        localStorage.setItem('auth_token', 'expired-access-token')
        localStorage.setItem('refresh_token', 'stale-refresh-token')

        const token = await authSession.refreshAccessToken()

        expect(token).toBe('new-access-token')
        expect(axiosCreateMock).toHaveBeenCalledWith(expect.objectContaining({
            headers: expect.objectContaining({
                Authorization: 'Bearer expired-access-token',
            }),
        }))
        expect(refreshClient.post).toHaveBeenCalledWith('/auth/refresh', {
            refreshToken: 'stale-refresh-token',
        })
        expect(authSession.getSessionSnapshot()).toEqual({
            token: 'new-access-token',
            refreshToken: 'new-refresh-token',
            user,
        })
        expect(redirectToLoginMock).not.toHaveBeenCalled()
    })

    it.each([undefined, 429, 503])('preserves the session after a temporary refresh failure (%s)', async (status) => {
        vi.resetModules()
        const refreshClient = {
            post: vi.fn().mockRejectedValue(status ? { response: { status } } : new Error('offline')),
        }
        axiosCreateMock.mockReturnValue(refreshClient)
        const authSession = await import('@/services/auth/authSession')
        authSession.persistSession(loginResponse)

        expect(await authSession.refreshAccessToken()).toBeNull()
        expect(authSession.getSessionSnapshot()).toEqual({
            token: loginResponse.token, refreshToken: loginResponse.refreshToken, user,
        })
        expect(redirectToLoginMock).not.toHaveBeenCalled()
        authSession.clearSession()
    })

    it('retries a transient refresh error without asking the user to sign in again', async () => {
        vi.resetModules()
        vi.useFakeTimers()
        try {
            const refreshClient = {
                post: vi.fn().mockRejectedValueOnce({ response: { status: 503 } })
                    .mockResolvedValue({ data: { token: 'renewed', refreshToken: 'renewed-refresh' } }),
            }
            axiosCreateMock.mockReturnValue(refreshClient)
            const authSession = await import('@/services/auth/authSession')
            const token = `header.${btoa(JSON.stringify({ exp: Math.floor(Date.now() / 1000) + 600, session_id: 'current' }))}.signature`
            authSession.persistSession({ ...loginResponse, token })

            expect(await authSession.refreshAccessToken()).toBeNull()
            await vi.advanceTimersByTimeAsync(30_000)
            expect(authSession.getAccessToken()).toBe('renewed')
            expect(authSession.getRefreshToken()).toBe('renewed-refresh')
            expect(redirectToLoginMock).not.toHaveBeenCalled()
            authSession.clearSession()
        } finally {
            vi.useRealTimers()
        }
    })

    it('uses the newer token already refreshed by another tab for a request rejected with the stale token', async () => {
        vi.resetModules()
        const authSession = await import('@/services/auth/authSession')
        const token = (jti: string) => `header.${btoa(JSON.stringify({ jti, session_id: 'current' }))}.signature`
        authSession.persistSession({ ...loginResponse, token: token('new') })

        expect(await authSession.refreshAccessToken(token('old'))).toBe(token('new'))
        expect(axiosCreateMock).not.toHaveBeenCalled()
    })

    it('does not overwrite a newer login after an older refresh request fails', async () => {
        vi.resetModules()
        let rejectRefresh: (error: unknown) => void = () => {}
        const refreshClient = {
            post: vi.fn(() => new Promise((_resolve, reject) => { rejectRefresh = reject })),
        }
        axiosCreateMock.mockReturnValue(refreshClient)
        const authSession = await import('@/services/auth/authSession')
        authSession.persistSession(loginResponse)
        const refresh = authSession.refreshAccessToken()
        await vi.waitFor(() => expect(refreshClient.post).toHaveBeenCalled())
        const newLogin = { ...loginResponse, token: 'other-session', refreshToken: 'other-refresh' }
        authSession.persistSession(newLogin)
        rejectRefresh({ response: { status: 401 } })

        expect(await refresh).toBeNull()
        expect(authSession.getAccessToken()).toBe(newLogin.token)
        expect(authSession.getRefreshToken()).toBe(newLogin.refreshToken)
        expect(redirectToLoginMock).not.toHaveBeenCalled()
    })

    it('clears the session and redirects when refresh is rejected by the API', async () => {
        vi.resetModules()

        const refreshClient = {
            post: vi.fn().mockRejectedValue({ response: { status: 401 } }),
        }
        axiosCreateMock.mockReturnValue(refreshClient)

        const authSession = await import('@/services/auth/authSession')
        authSession.persistSession(loginResponse)

        const token = await authSession.refreshAccessToken()

        expect(token).toBeNull()
        expect(authSession.getSessionSnapshot()).toEqual({
            token: null,
            refreshToken: null,
            user: null,
        })
        expect(redirectToLoginMock).toHaveBeenCalledTimes(1)
    })
})
