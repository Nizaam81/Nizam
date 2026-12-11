import mongoose from 'mongoose'

export const DEFAULT_MEMBER_COST = 300

const tripSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 120 },
    destination: { type: String, required: true, trim: true, maxlength: 120 },
    startingLocation: { type: String, trim: true, maxlength: 120, default: '' },
    startDate: { type: Date, required: true },
    endDate: { type: Date, required: true },
    description: { type: String, trim: true, maxlength: 2000, default: '' },
    memberCost: { type: Number, required: true, min: 0.01, default: DEFAULT_MEMBER_COST },
    sharedTokenHash: { type: String, default: null, select: false },
    sharedTokenHashes: { type: [String], default: [], select: false },
  },
  { timestamps: true },
)

tripSchema.index(
  { sharedTokenHash: 1 },
  { unique: true, partialFilterExpression: { sharedTokenHash: { $type: 'string' } } },
)
tripSchema.index({ sharedTokenHashes: 1 })

export default mongoose.model('Trip', tripSchema)
