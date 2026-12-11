import crypto from 'node:crypto'
import Contribution from '../models/Contribution.js'
import Expense from '../models/Expense.js'
import Member from '../models/Member.js'
import Trip, { DEFAULT_MEMBER_COST } from '../models/Trip.js'
import { asyncHandler } from '../utils/asyncHandler.js'
import { getTripFinancials } from '../utils/finance.js'
import { hashShareToken } from '../utils/shareTokens.js'

function validateTripDates(startDate, endDate) {
  const start = new Date(startDate)
  const end = new Date(endDate)
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
    const error = new Error('Valid trip start and end dates are required')
    error.status = 400
    throw error
  }
  if (end < start) {
    const error = new Error('Trip end date cannot be before its start date')
    error.status = 400
    throw error
  }
}

function validateMemberCost(value) {
  const amount = Number(value)
  if (value === null || value === '' || !Number.isFinite(amount) || amount < 0.01) {
    const error = new Error('Fixed cost per member must be greater than zero')
    error.status = 400
    throw error
  }
  return amount
}

async function tripWithDashboard(trip) {
  const [members, financials] = await Promise.all([
    Member.find({ trip: trip.id }).select('name phone description createdAt').sort({ createdAt: 1 }),
    getTripFinancials(trip.id),
  ])
  return { ...trip.toObject(), members, ...financials }
}

export const listTrips = asyncHandler(async (req, res) => {
  const trips = await Trip.find().sort({ startDate: -1 })
  res.json(await Promise.all(trips.map(tripWithDashboard)))
})

export const getTrip = asyncHandler(async (req, res) => {
  const trip = await Trip.findById(req.params.tripId)
  if (!trip) return res.status(404).json({ message: 'Trip not found' })
  res.json(await tripWithDashboard(trip))
})

export const createTrip = asyncHandler(async (req, res) => {
  const { name, destination, startingLocation, startDate, endDate, description, members = [] } = req.body
  if (!name?.trim() || !destination?.trim()) {
    return res.status(400).json({ message: 'Trip name and destination are required' })
  }
  if (!Array.isArray(members)) {
    return res.status(400).json({ message: 'Members must be a list' })
  }
  validateTripDates(startDate, endDate)
  const memberCost = req.body.memberCost === undefined ? DEFAULT_MEMBER_COST : validateMemberCost(req.body.memberCost)
  const trip = await Trip.create({ name, destination, startingLocation, startDate, endDate, description, memberCost })
  const initialMembers = members
    .map((member) => ({ ...member, name: String(member.name || '').trim(), trip: trip.id }))
    .filter((member) => member.name)
  if (initialMembers.length) await Member.insertMany(initialMembers)
  res.status(201).json(await tripWithDashboard(trip))
})

export const updateTrip = asyncHandler(async (req, res) => {
  const trip = await Trip.findById(req.params.tripId)
  if (!trip) return res.status(404).json({ message: 'Trip not found' })
  const startDate = req.body.startDate ?? trip.startDate
  const endDate = req.body.endDate ?? trip.endDate
  validateTripDates(startDate, endDate)
  if (req.body.memberCost !== undefined) trip.memberCost = validateMemberCost(req.body.memberCost)
  const fields = ['name', 'destination', 'startingLocation', 'startDate', 'endDate', 'description']
  fields.forEach((field) => {
    if (req.body[field] !== undefined) trip[field] = req.body[field]
  })
  await trip.save()
  res.json(await tripWithDashboard(trip))
})

export const deleteTrip = asyncHandler(async (req, res) => {
  const trip = await Trip.findById(req.params.tripId)
  if (!trip) return res.status(404).json({ message: 'Trip not found' })
  await Promise.all([
    Member.deleteMany({ trip: trip.id }),
    Expense.deleteMany({ trip: trip.id }),
    Contribution.deleteMany({ trip: trip.id }),
    trip.deleteOne(),
  ])
  res.json({ message: 'Trip deleted' })
})

export const addMember = asyncHandler(async (req, res) => {
  const trip = await Trip.findById(req.params.tripId)
  if (!trip) return res.status(404).json({ message: 'Trip not found' })
  if (!req.body.name?.trim()) return res.status(400).json({ message: 'Member name is required' })
  const member = await Member.create({
    trip: trip.id,
    name: req.body.name,
    phone: req.body.phone,
    description: req.body.description,
  })
  res.status(201).json(member)
})

export const updateMember = asyncHandler(async (req, res) => {
  const member = await Member.findOne({ _id: req.params.memberId, trip: req.params.tripId })
  if (!member) return res.status(404).json({ message: 'Member not found' })
  for (const field of ['name', 'phone', 'description']) {
    if (req.body[field] !== undefined) member[field] = req.body[field]
  }
  await member.save()
  res.json(member)
})

export const deleteMember = asyncHandler(async (req, res) => {
  const member = await Member.findOne({ _id: req.params.memberId, trip: req.params.tripId })
  if (!member) return res.status(404).json({ message: 'Member not found' })
  const [contributionExists, expenseExists] = await Promise.all([
    Contribution.exists({ member: member.id }),
    Expense.exists({ paidBy: member.id }),
  ])
  if (contributionExists || expenseExists) {
    return res.status(409).json({
      message: 'This member has financial history. Remove or reassign their transactions before deleting them.',
    })
  }
  await member.deleteOne()
  res.json({ message: 'Member removed' })
})

export const generateShareLink = asyncHandler(async (req, res) => {
  const trip = await Trip.findById(req.params.tripId)
  if (!trip) return res.status(404).json({ message: 'Trip not found' })
  const token = crypto.randomBytes(32).toString('hex')
  const result = await Trip.updateOne(
    { _id: trip.id },
    { $addToSet: { sharedTokenHashes: hashShareToken(token) } },
  )
  if (!result.matchedCount) return res.status(404).json({ message: 'Trip not found' })
  const clientOrigin = process.env.CLIENT_ORIGIN || 'http://localhost:5173'
  res.json({ url: `${clientOrigin.replace(/\/$/, '')}/trip/${token}` })
})

export const revokeShareLink = asyncHandler(async (req, res) => {
  const trip = await Trip.findByIdAndUpdate(
    req.params.tripId,
    { $set: { sharedTokenHash: null, sharedTokenHashes: [] } },
  )
  if (!trip) return res.status(404).json({ message: 'Trip not found' })
  res.json({ message: 'Public link revoked' })
})
