import Trip from '../models/Trip.js'
import Member from '../models/Member.js'
import { asyncHandler } from '../utils/asyncHandler.js'
import { getTripFinancials } from '../utils/finance.js'
import { createTripReport } from '../services/reportService.js'

export const downloadReport = asyncHandler(async (req, res) => {
  const trip = await Trip.findById(req.params.tripId)
  if (!trip) return res.status(404).json({ message: 'Trip not found' })
  const [members, financials] = await Promise.all([
    Member.find({ trip: trip.id }).select('name'),
    getTripFinancials(trip.id),
  ])
  createTripReport(res, { trip, members, ...financials })
})

export const downloadPublicReport = asyncHandler(async (req, res) => {
  const trip = await Trip.findById(req.tripId)
  const [members, financials] = await Promise.all([
    Member.find({ trip: trip.id }).select('name'),
    getTripFinancials(trip.id),
  ])
  createTripReport(res, { trip, members, ...financials })
})
