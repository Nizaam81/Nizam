import { Router } from 'express'
import { getPublicTrip } from '../controllers/publicController.js'
import { downloadPublicReport } from '../controllers/reportController.js'
import { requirePublicTrip } from '../middleware/publicTrip.js'

const router = Router()

router.get('/:token', getPublicTrip)
router.get('/:token/report.pdf', requirePublicTrip, downloadPublicReport)

export default router
