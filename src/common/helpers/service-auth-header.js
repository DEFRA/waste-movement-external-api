import { config } from '../../config.js'

/**
 * Generates Basic auth header from service credentials
 * @returns {string} Basic auth header value
 */
export function generateAuthHeader() {
  const username = config.get('serviceAuth.username')
  const password = config.get('serviceAuth.password')
  const credentials = `${username}:${password}`
  return `Basic ${Buffer.from(credentials).toString('base64')}`
}
