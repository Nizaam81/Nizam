import 'dotenv/config'
import cors from 'cors'
import express from 'express'
import helmet from 'helmet'
import { connectDatabase } from './config/db.js'
import { requireAdmin } from './middleware/auth.js'
import { errorHandler, notFound } from './middleware/errors.js'
import authRoutes from './routes/authRoutes.js'
import publicRoutes from './routes/publicRoutes.js'
import tripRoutes from './routes/tripRoutes.js'

const app = express()
if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) {
  throw new Error('JWT_SECRET must be set to a random value of at least 32 characters')
}
app.use(helmet())
app.use(cors({
  origin: process.env.CLIENT_ORIGIN || 'http://localhost:5173',
  credentials: true,
  methods: ['GET', 'POST', 'PATCH', 'DELETE'],
}))
app.use(express.json({ limit: '1mb' }))
app.get('/api/health', (req, res) => res.json({ status: 'ok' }))
app.use('/api/auth', authRoutes)
app.use('/api/public/trips', publicRoutes)
app.use('/api/trips', requireAdmin, tripRoutes)
app.use(notFound)
app.use(errorHandler)

const port = Number(process.env.PORT) || 5000
connectDatabase()
  .then(() => app.listen(port, () => console.log(`Trip Expense API listening on port ${port}`)))
  .catch((error) => {
    console.error('Unable to start API:', error.message)
    process.exitCode = 1
  })
