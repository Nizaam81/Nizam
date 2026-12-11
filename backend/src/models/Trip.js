import mongoose from 'mongoose'

const tripSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 120 },
    destination: { type: String, required: true, trim: true, maxlength: 120 },
    startingLocation: { type: String, trim: true, maxlength: 120, default: '' },
    startDate: { type: Date, required: true },
    endDate: { type: Date, required: true },
    description: { type: String, trim: true, maxlength: 2000, default: '' },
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
