import mongoose from 'mongoose'

const memberSchema = new mongoose.Schema(
  {
    trip: { type: mongoose.Schema.Types.ObjectId, ref: 'Trip', required: true, index: true },
    name: { type: String, required: true, trim: true, maxlength: 100 },
    phone: { type: String, trim: true, maxlength: 30, default: '' },
    description: { type: String, trim: true, maxlength: 500, default: '' },
  },
  { timestamps: true },
)

export default mongoose.model('Member', memberSchema)
