import { createServiceClient, httpClients, makeRequest } from './http-client.js'
import { config } from '../../config.js'
import Wreck from '@hapi/wreck'
import * as hapiTracing from '@defra/hapi-tracing'

jest.mock('@defra/hapi-auth-oidc', () => ({
  WebIdentityTokenProvider: jest.fn(function () {
    this.getCredentials = jest.fn().mockResolvedValue('a-token')
  })
}))

jest.mock('@hapi/wreck', () => ({
  defaults: jest.fn().mockReturnValue({
    request: jest.fn().mockReturnValue({})
  }),
  read: jest.fn()
}))

describe('http-client', () => {
  describe('#makeRequest', () => {
    it('should create a client with the correct headers', async () => {
      const basicHeaders = { 'Content-Type': 'application/json' }
      const headers = {
        ...basicHeaders,
        'x-cdp-request-id': 'request-id-123'
      }
      const wreckDefaultsSpy = jest.spyOn(Wreck, 'defaults')

      jest.spyOn(hapiTracing, 'withTraceId').mockReturnValue(headers)

      await makeRequest({
        url: 'http://localhost:3000',
        method: 'POST',
        payload: { wasteTrackingId: 12 },
        headers: basicHeaders,
        retryCount: 0
      })

      expect(wreckDefaultsSpy).toHaveBeenCalledWith({
        timeout: 5000,
        headers,
        redirects: 3,
        maxBytes: 10485760,
        rejectUnauthorized: true
      })
    })
  })

  describe('#createServiceClient', () => {
    // The headers the client is created with, for each request
    const sentHeaders = () =>
      Wreck.defaults.mock.calls.map(([options]) => options.headers)

    beforeEach(() => {
      jest
        .spyOn(hapiTracing, 'withTraceId')
        .mockImplementation((_header, headers) => headers)
    })

    it('should use basic auth unless given another Authorization header', async () => {
      await createServiceClient('http://localhost:3000').get('/x')

      expect(sentHeaders()[0].Authorization).toMatch(/^Basic /)
    })

    it('should send the Authorization header it is given, for each request', async () => {
      const authHeader = jest.fn().mockResolvedValue('Bearer a-token')
      const client = createServiceClient(
        'http://localhost:3000',
        undefined,
        authHeader
      )

      await client.get('/x')
      await client.post('/x', {})
      await client.put('/x', {})

      expect(authHeader).toHaveBeenCalledTimes(3)
      expect(sentHeaders().map(({ Authorization }) => Authorization)).toEqual([
        'Bearer a-token',
        'Bearer a-token',
        'Bearer a-token'
      ])
    })
  })

  describe('#httpClients', () => {
    beforeEach(() => {
      jest
        .spyOn(hapiTracing, 'withTraceId')
        .mockImplementation((_header, headers) => headers)
      config.set('clientSyncAuth.stsAudience', 'dwt-client-sync')
    })

    afterEach(() => {
      config.set('clientSyncAuth.stsAudience', null)
    })

    it('should call DWT Client Sync with an STS token, and the other services with basic auth', async () => {
      await httpClients.softwareProviderDetails.get('/x')
      await httpClients.wasteTracking.get('/x')
      await httpClients.wasteMovement.get('/x')
      await httpClients.wasteOrganisation.get('/x')

      expect(
        Wreck.defaults.mock.calls.map(
          ([{ headers }]) => headers.Authorization.split(' ')[0]
        )
      ).toEqual(['Bearer', 'Basic', 'Basic', 'Basic'])
    })
  })
})
