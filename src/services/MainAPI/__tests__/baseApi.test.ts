const {
    axiosCreateMock,
    axiosInstanceMock,
    requestUseMock,
    responseUseMock,
    getAccessTokenMock,
    getStoredUserMock,
    refreshAccessTokenMock,
} = vi.hoisted(() => {
    const requestUseMock = vi.fn()
    const responseUseMock = vi.fn()
    const axiosInstanceMock = Object.assign(vi.fn(), {
        interceptors: {
            request: { use: requestUseMock },
            response: { use: responseUseMock },
        },
        get: vi.fn(),
        post: vi.fn(),
        put: vi.fn(),
        patch: vi.fn(),
        delete: vi.fn(),
    })

    return {
        axiosCreateMock: vi.fn(() => axiosInstanceMock),
        axiosInstanceMock,
        requestUseMock,
        responseUseMock,
        getAccessTokenMock: vi.fn(),
        getStoredUserMock: vi.fn(),
        refreshAccessTokenMock: vi.fn(),
    }
})

vi.mock('axios', () => ({
    default: {
        create: axiosCreateMock,
    },
    create: axiosCreateMock,
}))

vi.mock('@/services/auth/authSession', () => ({
    getAccessToken: getAccessTokenMock,
    getStoredUser: getStoredUserMock,
    refreshAccessToken: refreshAccessTokenMock,
}))

class TestApi extends (await import('@/services/MainAPI/baseApi')).BaseApi {}

describe('Staff login transport', () => {
    const credentials = { email: 'staff@example.test', password: 'fixture' }
    const session = { data: { token: 'session' } }

    beforeEach(() => {
        localStorage.removeItem('staff_trusted_browser')
        axiosInstanceMock.post.mockReset()
        axiosInstanceMock.delete.mockReset()
    })

    it('uses the panel for enrollment and subsequent sign-ins on the opted-in browser', async () => {
        const { authApi } = await import('@/services/MainAPI/authApi')
        axiosInstanceMock.post.mockResolvedValue(session)

        await authApi.login(credentials)
        await authApi.login({ email: credentials.email, mfaId: 'challenge', mfaCodeId: 'code', mfaCode: '123456', trustDevice: true })
        await authApi.login(credentials)
        await authApi.login({ ...credentials, recoveryCode: 'fixture' })
        axiosInstanceMock.delete.mockResolvedValue({ status: 204 })
        await authApi.revokeTrustedDevices()
        await authApi.login(credentials)

        expect(axiosInstanceMock.post.mock.calls.map(([, , config]) => config.baseURL))
            .toEqual([undefined, '/', '/', undefined, undefined])
    })

    it('allows ordinary sign-in when the panel proxy is rate limited', async () => {
        const { authApi } = await import('@/services/MainAPI/authApi')
        localStorage.setItem('staff_trusted_browser', '1')
        const challenge = { mfa: { id: 'challenge' } }
        axiosInstanceMock.post.mockRejectedValueOnce({ response: { status: 429 } })
            .mockResolvedValueOnce({ data: challenge })
            .mockResolvedValueOnce(session)

        await expect(authApi.login(credentials)).resolves.toEqual(challenge)
        await authApi.login(credentials)
        expect(axiosInstanceMock.post.mock.calls.map(([, , config]) => config.baseURL))
            .toEqual(['/', undefined, undefined])
    })
})

describe('BaseApi interceptors', () => {
    beforeEach(() => {
        axiosCreateMock.mockClear()
        axiosInstanceMock.mockClear()
        axiosInstanceMock.get.mockReset()
        axiosInstanceMock.post.mockReset()
        axiosInstanceMock.put.mockReset()
        axiosInstanceMock.patch.mockReset()
        axiosInstanceMock.delete.mockReset()
        requestUseMock.mockClear()
        responseUseMock.mockClear()
        getAccessTokenMock.mockReset()
        getStoredUserMock.mockReset()
        refreshAccessTokenMock.mockReset()
    })

    it('adds the bearer token to outgoing requests', async () => {
        getAccessTokenMock.mockReturnValue('session-token')
        new TestApi()

        const onRequest = requestUseMock.mock.calls[0][0]
        const config = await onRequest({ headers: {} })

        expect(config.headers.Authorization).toBe('Bearer session-token')
    })

    it('retries a 401 request with a refreshed token', async () => {
        refreshAccessTokenMock.mockResolvedValue('new-token')
        axiosInstanceMock.mockResolvedValue({ data: { ok: true } })

        new TestApi()

        const onResponseError = responseUseMock.mock.calls[0][1]
        const originalRequest = { url: '/orders', headers: { Authorization: 'Bearer old-token' } }

        const response = await onResponseError({
            config: originalRequest,
            response: { status: 401 },
        })

        expect(refreshAccessTokenMock).toHaveBeenCalledExactlyOnceWith('old-token')
        expect(originalRequest.headers.Authorization).toBe('Bearer new-token')
        expect(axiosInstanceMock).toHaveBeenCalledWith(originalRequest)
        expect(response).toEqual({ data: { ok: true } })
    })

    it('does not retry login and refresh endpoints', async () => {
        new TestApi()

        const onResponseError = responseUseMock.mock.calls[0][1]
        const error = {
            config: { url: '/auth/login', headers: {} },
            response: { status: 401 },
        }

        await expect(onResponseError(error)).rejects.toBe(error)
        expect(refreshAccessTokenMock).not.toHaveBeenCalled()
        expect(axiosInstanceMock).not.toHaveBeenCalled()
    })

    it('preserves the API message when the errors array is empty', async () => {
        const api = new TestApi()
        axiosInstanceMock.get.mockRejectedValue({
            response: {
                status: 400,
                statusText: 'Bad Request',
                data: {
                    isSuccess: false,
                    message: 'La cuota de OpenAI fue agotada.',
                    errors: [],
                },
            },
        })

        await expect(api.get('/connection-test')).rejects.toThrow(
            'La cuota de OpenAI fue agotada.',
        )
    })

    it.each(['get', 'post', 'put', 'patch', 'delete'] as const)('preserves cancellation identity for %s', async method => {
        const api = new TestApi()
        const canceled = Object.assign(new Error('request canceled'), { code: 'ERR_CANCELED', __CANCEL__: true })
        axiosInstanceMock[method].mockRejectedValue(canceled)

        await expect(api[method]('/orders')).rejects.toBe(canceled)
        expect(refreshAccessTokenMock).not.toHaveBeenCalled()
    })

    it('shows populated validation errors before the generic API message', async () => {
        const api = new TestApi()
        axiosInstanceMock.get.mockRejectedValue({
            response: {
                status: 400,
                statusText: 'Bad Request',
                data: {
                    message: 'Solicitud invalida.',
                    errors: ['El modelo no soporta herramientas.'],
                },
            },
        })

        await expect(api.get('/connection-test')).rejects.toThrow(
            'El modelo no soporta herramientas.',
        )
    })

    it('keeps unique field errors on separate lines for modal forms', async () => {
        const api = new TestApi()
        axiosInstanceMock.post.mockRejectedValue({
            response: { status: 400, data: { message: 'Errores de validación', errors: {
                Name: ['Quita los emojis del nombre.', ''],
                Phone1: ['Escribe los 10 dígitos del teléfono.', 'Quita los emojis del nombre.'],
            } } },
        })
        await expect(api.post('/customers', {})).rejects.toThrow(
            'Quita los emojis del nombre.\nEscribe los 10 dígitos del teléfono.',
        )
    })

    it('offers a Spanish next step when the API returns an empty error', async () => {
        const api = new TestApi()
        axiosInstanceMock.put.mockRejectedValue({ response: { status: 403, statusText: 'Forbidden' } })
        await expect(api.put('/orders/1/status', {})).rejects.toThrow('Tu cuenta no tiene permiso para hacer este cambio.')
    })
})
