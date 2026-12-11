import { Router } from 'express'
import {
  addMember,
  createTrip,
  deleteMember,
  deleteTrip,
  generateShareLink,
  getTrip,
  listTrips,
  revokeShareLink,
  updateMember,
  updateTrip,
} from '../controllers/tripController.js'
import { expenseHandlers, contributionHandlers } from '../controllers/financeController.js'
import { downloadReport } from '../controllers/reportController.js'

const router = Router()

router.get('/', listTrips)
router.post('/', createTrip)
router.get('/:tripId', getTrip)
router.patch('/:tripId', updateTrip)
router.delete('/:tripId', deleteTrip)
router.post('/:tripId/members', addMember)
router.patch('/:tripId/members/:memberId', updateMember)
router.delete('/:tripId/members/:memberId', deleteMember)
router.post('/:tripId/expenses', expenseHandlers.create)
router.patch('/:tripId/expenses/:recordId', expenseHandlers.update)
router.delete('/:tripId/expenses/:recordId', expenseHandlers.remove)
router.post('/:tripId/contributions', contributionHandlers.create)
router.patch('/:tripId/contributions/:recordId', contributionHandlers.update)
router.delete('/:tripId/contributions/:recordId', contributionHandlers.remove)
router.post('/:tripId/share-link', generateShareLink)
router.delete('/:tripId/share-link', revokeShareLink)
router.get('/:tripId/report.pdf', downloadReport)

export default router
