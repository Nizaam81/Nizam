import mongoose from 'mongoose'

const contributionSchema = new mongoose.Schema(
  {
    trip: { type: mongoose.Schema.Types.ObjectId, ref: 'Trip', required: true, index: true },
    member: { type: mongoose.Schema.Types.ObjectId, ref: 'Member', required: true },
    amount: { type: Number, required: true, min: 0.01 },
    date: { type: Date, required: true },
    description: { type: String, trim: true, maxlength: 1000, default: '' },
  },
  { timestamps: true },
)

contributionSchema.index({ trip: 1, member: 1, date: -1 })

export default mongoose.model('Contribution', contributionSchema)
