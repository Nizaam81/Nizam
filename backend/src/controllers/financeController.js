import Contribution from '../models/Contribution.js'
import Expense from '../models/Expense.js'
import Member from '../models/Member.js'
import Trip from '../models/Trip.js'
import { EXPENSE_CATEGORIES } from '../models/Expense.js'
import { asyncHandler } from '../utils/asyncHandler.js'
import { getTripFinancials } from '../utils/finance.js'

const config = {
  expense: {
    Model: Expense,
    required: ['title', 'category', 'amount', 'date'],
    fields: ['title', 'category', 'amount', 'paidBy', 'date', 'description'],
  },
  contribution: {
    Model: Contribution,
    required: ['member', 'amount', 'date'],
    fields: ['member', 'amount', 'date', 'description'],
  },
}

async function validateRecord(type, tripId, body) {
  const settings = config[type]
  for (const field of settings.required) {
    if (body[field] === undefined || body[field] === '') {
      const error = new Error(`${field} is required`)
      error.status = 400
      throw error
    }
  }
  const amount = Number(body.amount)
  const date = new Date(body.date)
  if (!Number.isFinite(amount) || amount <= 0) {
    const error = new Error('Amount must be greater than zero')
    error.status = 400
    throw error
  }
  if (Number.isNaN(date.getTime())) {
    const error = new Error('A valid date is required')
    error.status = 400
    throw error
  }
  if (type === 'expense' && !EXPENSE_CATEGORIES.includes(body.category)) {
    const error = new Error('Choose a valid expense category')
    error.status = 400
    throw error
  }
  if (type === 'contribution' || body.paidBy) {
    const memberId = type === 'contribution' ? body.member : body.paidBy
    const member = await Member.exists({ _id: memberId, trip: tripId })
    if (!member) {
      const error = new Error('Choose a member from this trip')
      error.status = 400
      throw error
    }
  }
}

function makeHandlers(type) {
  const { Model, fields } = config[type]
  return {
    create: asyncHandler(async (req, res) => {
      if (!(await Trip.exists({ _id: req.params.tripId }))) {
        return res.status(404).json({ message: 'Trip not found' })
      }
      await validateRecord(type, req.params.tripId, req.body)
      const values = Object.fromEntries(
        fields.filter((field) => req.body[field] !== undefined).map((field) => [field, req.body[field]]),
      )
      if (type === 'expense' && !values.paidBy) values.paidBy = null
      const record = await Model.create({
        ...values,
        trip: req.params.tripId,
      })
      await record.populate(type === 'expense' ? 'paidBy' : 'member', 'name')
      res.status(201).json(record)
    }),
    update: asyncHandler(async (req, res) => {
      const record = await Model.findOne({ _id: req.params.recordId, trip: req.params.tripId })
      if (!record) return res.status(404).json({ message: 'Record not found' })
      const body = { ...record.toObject(), ...req.body }
      await validateRecord(type, req.params.tripId, body)
      for (const field of fields) {
        if (req.body[field] !== undefined) record[field] = req.body[field]
      }
      if (type === 'expense' && req.body.paidBy === '') record.paidBy = null
      await record.save()
      await record.populate(type === 'expense' ? 'paidBy' : 'member', 'name')
      res.json(record)
    }),
    remove: asyncHandler(async (req, res) => {
      const record = await Model.findOneAndDelete({ _id: req.params.recordId, trip: req.params.tripId })
      if (!record) return res.status(404).json({ message: 'Record not found' })
      res.json({ message: 'Record deleted' })
    }),
  }
}

export const expenseHandlers = makeHandlers('expense')
export const contributionHandlers = makeHandlers('contribution')

export const getAdminReportData = asyncHandler(async (req, res) => {
  const trip = await Trip.findById(req.params.tripId)
  if (!trip) return res.status(404).json({ message: 'Trip not found' })
  const [members, financials] = await Promise.all([
    Member.find({ trip: trip.id }).select('name'),
    getTripFinancials(trip.id),
  ])
  res.json({ trip, members, ...financials })
})
