import 'dotenv/config'
import bcrypt from 'bcryptjs'
import mongoose from 'mongoose'
import User from '../models/User.js'

try {
  const { MONGODB_URL, ADMIN_EMAIL, ADMIN_PASSWORD } = process.env
  if (!MONGODB_URL || !ADMIN_EMAIL || !ADMIN_PASSWORD) {
    throw new Error('MONGODB_URL, ADMIN_EMAIL, and ADMIN_PASSWORD must be set')
  }
  if (ADMIN_PASSWORD.length < 12) {
    throw new Error('ADMIN_PASSWORD must be at least 12 characters')
  }
  await mongoose.connect(MONGODB_URL)
  const email = ADMIN_EMAIL.trim().toLowerCase()
  const existingAdmin = await User.findOne({ isAdmin: true })
  if (existingAdmin) {
    if (existingAdmin.email !== email) {
      throw new Error('An admin already exists; refusing to create a second admin')
    }
    console.log(`Admin account ${email} already exists`)
  } else {
    const password = await bcrypt.hash(ADMIN_PASSWORD, 12)
    await User.create({ email, password, isAdmin: true })
    console.log(`Created admin account ${email}`)
  }
} catch (error) {
  console.error(error.message)
  process.exitCode = 1
} finally {
  await mongoose.disconnect()
}
