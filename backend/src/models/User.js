import mongoose from 'mongoose'

const userSchema = new mongoose.Schema(
  {
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    password: { type: String, required: true, select: false },
    isAdmin: { type: Boolean, default: false, required: true },
  },
  { timestamps: true },
)

userSchema.index({ isAdmin: 1 }, { unique: true, partialFilterExpression: { isAdmin: true } })

export default mongoose.model('User', userSchema)
