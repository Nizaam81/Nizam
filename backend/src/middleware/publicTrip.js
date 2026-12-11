import { asyncHandler } from '../utils/asyncHandler.js'
import { findTripByShareToken } from '../utils/shareTokens.js'

export const requirePublicTrip = asyncHandler(async (req, res, next) => {
  const trip = await findTripByShareToken(req.params.token)
  if (!trip) return res.status(404).json({ message: 'This trip link is invalid or has been revoked' })
  req.tripId = trip.id
  next()
})
