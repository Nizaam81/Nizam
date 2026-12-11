import crypto from 'node:crypto'
import Trip from '../models/Trip.js'

export function hashShareToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex')
}

export function findTripByShareToken(token) {
  const tokenHash = hashShareToken(token)
  return Trip.findOne({
    $or: [
      { sharedTokenHash: tokenHash },
      { sharedTokenHashes: tokenHash },
    ],
  })
}
