import bcrypt from 'bcryptjs'
import jwt from 'jsonwebtoken'
import User from '../models/User.js'
import { asyncHandler } from '../utils/asyncHandler.js'

export const login = asyncHandler(async (req, res) => {

  const email = String(req.body.email || '').trim().toLowerCase()
  const password = String(req.body.password || '')
  if (!email || !password) {
    return res.status(400).json({ message: 'Email and password are required' })
  }
  const user = await User.findOne({ email }).select('+password')
  const validPassword = user ? await bcrypt.compare(password, user.password) : false
  if (!user || !validPassword || user.isAdmin !== true) {
    return res.status(401).json({ message: 'Invalid admin credentials' })
  }
  if (!process.env.JWT_SECRET) {
    throw new Error('JWT_SECRET is required')
  }
  const token = jwt.sign({ sub: user.id }, process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRES_IN || '1d',
  })
  res.json({ token, admin: { id: user.id, email: user.email } })
})
