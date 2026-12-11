import { Router } from 'express'
import { rateLimit } from 'express-rate-limit'
import { login, logout, refresh } from '../controllers/authController.js'

const router = Router()
const allowedOrigin = process.env.CLIENT_ORIGIN || 'http://localhost:5173'
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
})

function requireClientOrigin(req, res, next) {
  const origin = req.get('origin')
  if (origin && origin !== allowedOrigin) {
    return res.status(403).json({ message: 'Request origin is not allowed' })
  }
  next()
}

router.post('/login', requireClientOrigin, loginLimiter, login)
router.post('/refresh', requireClientOrigin, refresh)
router.post('/logout', requireClientOrigin, logout)

export default router
