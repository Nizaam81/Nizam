import mongoose from 'mongoose'

export const EXPENSE_CATEGORIES = [
  'Petrol',
  'Food',
  'Room / Accommodation',
  'Snacks',
  'Toll',
  'Parking',
  'Shopping',
  'Activities',
  'Other',
]

const expenseSchema = new mongoose.Schema(
  {
    trip: { type: mongoose.Schema.Types.ObjectId, ref: 'Trip', required: true, index: true },
    title: { type: String, required: true, trim: true, maxlength: 120 },
    category: { type: String, enum: EXPENSE_CATEGORIES, required: true },
    amount: { type: Number, required: true, min: 0.01 },
    paidBy: { type: mongoose.Schema.Types.ObjectId, ref: 'Member', default: null },
    date: { type: Date, required: true },
    description: { type: String, trim: true, maxlength: 1000, default: '' },
  },
  { timestamps: true },
)

expenseSchema.index({ trip: 1, date: -1 })

export default mongoose.model('Expense', expenseSchema)
