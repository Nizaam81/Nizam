import bcrypt from 'bcryptjs'
import { createHash, createHmac } from 'node:crypto'
import jwt from 'jsonwebtoken'
import RefreshSession from '../models/RefreshSession.js'
import User from '../models/User.js'
import { asyncHandler } from '../utils/asyncHandler.js'

const REFRESH_COOKIE = 'trip_refresh'
const REFRESH_TTL_MS = 30 * 24 * 60 * 60 * 1000
const refreshCookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  sameSite: process.env.NODE_ENV === 'production' ? 'none' : 'lax',
  path: '/api/auth',
}

function refreshSecret() {
  return process.env.JWT_REFRESH_SECRET || createHmac('sha256', process.env.JWT_SECRET)
    .update('nizams-trip-tracker-refresh')
    .digest('hex')
}

function hashRefreshToken(token) {
  return createHash('sha256').update(token).digest('hex')
}

function refreshTokenFromRequest(req) {
  const cookie = req.headers.cookie?.split(';').map((part) => part.trim())
    .find((part) => part.startsWith(`${REFRESH_COOKIE}=`))
  return cookie ? cookie.slice(REFRESH_COOKIE.length + 1) : null
}

function setRefreshCookie(res, token) {
  res.cookie(REFRESH_COOKIE, token, { ...refreshCookieOptions, maxAge: REFRESH_TTL_MS })
}

function clearRefreshCookie(res) {
  res.clearCookie(REFRESH_COOKIE, refreshCookieOptions)
}

function createAccessToken(user) {
  return jwt.sign({ sub: user.id }, process.env.JWT_SECRET, { expiresIn: '15m' })
}

function createRefreshToken(user) {
  return jwt.sign({ sub: user.id }, refreshSecret(), { expiresIn: '30d' })
}

async function createRefreshSession(user, res) {
  const token = createRefreshToken(user)
  await RefreshSession.create({
    user: user._id,
    tokenHash: hashRefreshToken(token),
    expiresAt: new Date(Date.now() + REFRESH_TTL_MS),
  })
  setRefreshCookie(res, token)
}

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
  await createRefreshSession(user, res)
  res.json({
    accessToken: createAccessToken(user),
    admin: { id: user.id, email: user.email },
  })
})

export const refresh = asyncHandler(async (req, res) => {
  const token = refreshTokenFromRequest(req)
  if (!token) {
    return res.status(401).json({ message: 'Refresh session required' })
  }

  let payload
  try {
    payload = jwt.verify(token, refreshSecret())
  } catch {
    clearRefreshCookie(res)
    return res.status(401).json({ message: 'Refresh session expired or invalid' })
  }

  const oldHash = hashRefreshToken(token)
  const session = await RefreshSession.findOne({
    user: payload.sub,
    tokenHash: oldHash,
    expiresAt: { $gt: new Date() },
  })
  const user = session ? await User.findById(payload.sub).select('_id email isAdmin') : null
  if (!session || !user?.isAdmin) {
    clearRefreshCookie(res)
    return res.status(401).json({ message: 'Refresh session expired or invalid' })
  }

  const nextToken = createRefreshToken(user)
  const rotation = await RefreshSession.updateOne(
    { _id: session._id, tokenHash: oldHash, expiresAt: { $gt: new Date() } },
    {
      $set: {
        tokenHash: hashRefreshToken(nextToken),
        expiresAt: new Date(Date.now() + REFRESH_TTL_MS),
      },
    },
  )
  if (rotation.modifiedCount !== 1) {
    clearRefreshCookie(res)
    return res.status(401).json({ message: 'Refresh session has already been used' })
  }

  setRefreshCookie(res, nextToken)
  res.json({
    accessToken: createAccessToken(user),
    admin: { id: user.id, email: user.email },
  })
})

export const logout = asyncHandler(async (req, res) => {
  const token = refreshTokenFromRequest(req)
  if (token) await RefreshSession.deleteOne({ tokenHash: hashRefreshToken(token) })
  clearRefreshCookie(res)
  res.status(204).end()
})
