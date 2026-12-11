import Member from '../models/Member.js'
import { asyncHandler } from '../utils/asyncHandler.js'
import { getTripFinancials } from '../utils/finance.js'
import { findTripByShareToken } from '../utils/shareTokens.js'

export const getPublicTrip = asyncHandler(async (req, res) => {
  const trip = await findTripByShareToken(req.params.token)
  if (!trip) return res.status(404).json({ message: 'This trip link is invalid or has been revoked' })
  const [members, financials] = await Promise.all([
    Member.find({ trip: trip.id }).select('name'),
    getTripFinancials(trip.id),
  ])
  res.json({ ...trip.toObject(), members, ...financials })
})
