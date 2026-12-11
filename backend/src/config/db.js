import mongoose from 'mongoose'

export async function connectDatabase() {
  const uri = process.env.MONGODB_URL
  if (!uri) {
    throw new Error('MONGODB_URL is required')
  }
  await mongoose.connect(uri)
  console.log('Connected to MongoDB')
}
