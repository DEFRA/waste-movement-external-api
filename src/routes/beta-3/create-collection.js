import { proxyWasteMovementApi } from '../../handlers/proxyWasteMovementBackend.js'

const createCollection = {
  method: 'POST',
  path: '/movements/{movementId}/collection',
  options: {
    tags: ['movements'],
    description: 'Endpoint to be used to create a waste collection event'
  },
  handler: proxyWasteMovementApi
}

export { createCollection }
