import { STSClient } from '@aws-sdk/client-sts'
import { WebIdentityTokenProvider } from '@defra/hapi-auth-oidc'

import { config } from '../../config.js'
import { generateAuthHeader } from './service-auth-header.js'

// Renews the token a little before it expires, so a request doesn't arrive
// with one that has just run out
const earlyRefreshMs = 30_000

/** @type {WebIdentityTokenProvider | undefined} */
let tokenProvider

// Imported on first use, as the logger reads the log config when imported,
// which the modules that load this one don't always have (e.g. in tests), and
// importing it here would make an import cycle through client-context.js
/** @type {import('pino').Logger | undefined} */
let logger

/**
 * The Authorization header for calls to DWT Client Sync: an AWS STS token
 * when DWT_CLIENT_SYNC_STS_AUDIENCE is set (CDP's service-to-service auth),
 * and basic auth otherwise. The token is cached and renewed before it expires.
 * @returns {Promise<string>} The Authorization header value
 */
export async function clientSyncAuthHeader() {
  const audience = config.get('clientSyncAuth.stsAudience')

  if (!audience) {
    return generateAuthHeader()
  }

  tokenProvider ??= new WebIdentityTokenProvider({
    audience: [audience],
    earlyRefreshMs,
    // Gives up after two 3-second attempts, as requests needing a client name
    // wait on the token, and the HTTP client's timeout doesn't cover this call.
    // Without throwOnRequestTimeout, the SDK only logs a warning and waits on
    stsClient: new STSClient({
      maxAttempts: 2,
      requestHandler: {
        requestTimeout: 3000,
        connectionTimeout: 1000,
        throwOnRequestTimeout: true
      }
    })
  })
  logger ??= (await import('./logging/logger.js')).createLogger()

  const token = await tokenProvider.getCredentials(logger)

  // The provider logs why, and gives no token when it has never had one
  if (!token) {
    throw new Error('Failed to get an STS token for DWT Client Sync')
  }

  return `Bearer ${token}`
}
