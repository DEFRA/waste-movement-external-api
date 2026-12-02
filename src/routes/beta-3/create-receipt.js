import { proxyWasteMovementApi } from '../../handlers/proxyWasteMovementBackend.js'

const createReceipt = {
  method: 'POST',
  path: '/deliveries/{deliveryId}/receipt',
  options: {
    tags: ['deliveries'],
    description: 'Endpoint to be used to create a waste receipt event'
  },
  handler: proxyWasteMovementApi
}

const createUndeliveredReceipt = {
  method: 'POST',
  path: '/receipts',
  options: {
    tags: ['deliveries'],
    description:
      'Endpoint to be used to create a waste receipt event with no deliveryId'
  },
  handler: proxyWasteMovementApi
}

export { createReceipt, createUndeliveredReceipt }
