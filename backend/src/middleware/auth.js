import jwt from 'jsonwebtoken'
import User from '../models/User.js'
import { asyncHandler } from '../utils/asyncHandler.js'

export const requireAdmin = asyncHandler(async (req, res, next) => {
  const authorization = req.headers.authorization
  if (!authorization?.startsWith('Bearer ')) {
    return res.status(401).json({ message: 'Authentication required' })
  }
  const token = authorization.slice(7)
  let payload
  try {
    payload = jwt.verify(token, process.env.JWT_SECRET)
  } catch {
    return res.status(401).json({ message: 'Invalid or expired token' })
  }
  const user = await User.findById(payload.sub).select('_id email isAdmin')
  if (!user?.isAdmin) {
    return res.status(403).json({ message: 'Admin access required' })
  }
  req.admin = user
  next()
})
