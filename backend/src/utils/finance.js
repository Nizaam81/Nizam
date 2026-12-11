import Contribution from '../models/Contribution.js'
import Expense from '../models/Expense.js'

export async function getTripFinancials(tripId) {
  const [contributions, expenses] = await Promise.all([
    Contribution.find({ trip: tripId }).populate('member', 'name').sort({ date: -1 }),
    Expense.find({ trip: tripId }).populate('paidBy', 'name').sort({ date: -1 }),
  ])
  const totalCollected = contributions.reduce((sum, item) => sum + item.amount, 0)
  const totalExpenses = expenses.reduce((sum, item) => sum + item.amount, 0)
  const categoryTotals = expenses.reduce((totals, item) => {
    totals[item.category] = (totals[item.category] || 0) + item.amount
    return totals
  }, {})
  const contributionTotals = contributions.reduce((totals, item) => {
    const memberId = item.member?._id?.toString()
    if (memberId) {
      const current = totals.get(memberId) || { memberId, memberName: item.member.name, amount: 0 }
      current.amount += item.amount
      totals.set(memberId, current)
    }
    return totals
  }, new Map())

  return {
    totalCollected,
    totalExpenses,
    remainingBalance: totalCollected - totalExpenses,
    categoryTotals,
    memberContributions: [...contributionTotals.values()],
    contributions,
    expenses,
  }
}
