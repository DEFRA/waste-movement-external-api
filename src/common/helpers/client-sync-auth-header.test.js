import { createServer } from 'node:net'
import { GetWebIdentityTokenCommand } from '@aws-sdk/client-sts'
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
          connectionTimeout: 1000,
          throwOnRequestTimeout: true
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

  describe('with an STS that never answers', () => {
    let server
    let sockets
    const saved = {}
    const env = {
      AWS_ENDPOINT_URL_STS: '',
      AWS_REGION: 'eu-west-2',
      AWS_ACCESS_KEY_ID: 'test',
      AWS_SECRET_ACCESS_KEY: 'test'
    }

    beforeEach(async () => {
      // Accepts connections but never answers, like a hung STS
      sockets = []
      server = createServer((socket) => sockets.push(socket))
      await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
      env.AWS_ENDPOINT_URL_STS = `http://127.0.0.1:${server.address().port}`
      Object.entries(env).forEach(([key, value]) => {
        saved[key] = process.env[key]
        process.env[key] = value
      })
    })

    afterEach(async () => {
      Object.keys(env).forEach((key) => {
        if (saved[key] === undefined) {
          delete process.env[key]
        } else {
          process.env[key] = saved[key]
        }
      })
      sockets.forEach((socket) => socket.destroy())
      await new Promise((resolve) => server.close(resolve))
    })

    it('should give up after two attempts rather than hold up requests', async () => {
      config.set('clientSyncAuth.stsAudience', 'dwt-client-sync')
      await clientSyncAuthHeader().catch(() => {})

      const [{ stsClient }] = WebIdentityTokenProvider.mock.calls[0]
      const startedAt = Date.now()

      await expect(
        stsClient.send(
          new GetWebIdentityTokenCommand({
            Audience: ['dwt-client-sync'],
            SigningAlgorithm: 'RS256'
          })
        )
      ).rejects.toThrow()

      expect(Date.now() - startedAt).toBeLessThan(8000)
      expect(sockets).toHaveLength(2)
    }, 15000)
  })
})
