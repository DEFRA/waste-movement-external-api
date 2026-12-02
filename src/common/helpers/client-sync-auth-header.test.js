const mockGetCredentials = jest.fn()

jest.mock('@defra/hapi-auth-oidc', () => ({
  WebIdentityTokenProvider: jest.fn(function () {
    this.getCredentials = mockGetCredentials
  })
}))

describe('#clientSyncAuthHeader', () => {
  let clientSyncAuthHeader
  let config
  let WebIdentityTokenProvider

  beforeEach(async () => {
    // Fresh modules each time, as the helper caches its token provider. Its
    // config is fresh too, so it's imported here to set it
    jest.resetModules()
    clientSyncAuthHeader = (await import('./client-sync-auth-header.js'))
      .clientSyncAuthHeader
    config = (await import('../../config.js')).config
    WebIdentityTokenProvider = (await import('@defra/hapi-auth-oidc'))
      .WebIdentityTokenProvider
  })

  it('should use basic auth when no STS audience is set', async () => {
    await expect(clientSyncAuthHeader()).resolves.toMatch(/^Basic /)
    expect(WebIdentityTokenProvider).not.toHaveBeenCalled()
  })

  describe('with an STS audience', () => {
    beforeEach(() => {
      config.set('clientSyncAuth.stsAudience', 'dwt-client-sync')
      mockGetCredentials.mockResolvedValue('a-token')
    })

    it('should send an STS token for that audience, renewed before it expires', async () => {
      await expect(clientSyncAuthHeader()).resolves.toBe('Bearer a-token')
      expect(WebIdentityTokenProvider).toHaveBeenCalledWith({
        audience: ['dwt-client-sync'],
        earlyRefreshMs: 30_000,
        stsClient: expect.anything()
      })
    })

    it('should give up on STS quickly, rather than hold up requests', async () => {
      await clientSyncAuthHeader()

      const [{ stsClient }] = WebIdentityTokenProvider.mock.calls[0]
      await expect(
        stsClient.config.requestHandler.configProvider
      ).resolves.toEqual(
        expect.objectContaining({
          requestTimeout: 3000,
          connectionTimeout: 1000
        })
      )
    })

    it('should reuse the token provider, which caches the token', async () => {
      await clientSyncAuthHeader()
      await clientSyncAuthHeader()

      expect(WebIdentityTokenProvider).toHaveBeenCalledTimes(1)
      expect(mockGetCredentials).toHaveBeenCalledTimes(2)
    })

    it('should fail when STS gives no token', async () => {
      mockGetCredentials.mockResolvedValue(null)

      await expect(clientSyncAuthHeader()).rejects.toThrow(
        'Failed to get an STS token for DWT Client Sync'
      )
    })
  })
})
