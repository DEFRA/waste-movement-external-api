import { config } from '../../config.js'

/**
 * Generates Basic auth header from service credentials
 * @returns {string} Basic auth header value
 */
export function generateAuthHeader() {
  const username = config.get('serviceAuth.username')
  const password = config.get('serviceAuth.password')
  return `Basic ${Buffer.from(`${username}:${password}`).toString('base64')}`
}
