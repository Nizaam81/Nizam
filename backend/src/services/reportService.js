import PDFDocument from 'pdfkit'
import { DEFAULT_MEMBER_COST } from '../models/Trip.js'

const COLORS = {
  ink: '#24352E',
  muted: '#718078',
  green: '#245C48',
  greenDark: '#183E31',
  mint: '#EAF3EC',
  peach: '#FAF0E7',
  cream: '#F5F1E4',
  blue: '#EDF1F3',
  line: '#E5EAE5',
  white: '#FFFFFF',
}
const PAGE_MARGIN = 48
const PAGE_BOTTOM_GAP = 58

function formatMoney(amount) {
  return `Rs. ${Number(amount || 0).toFixed(2)}`
}

function formatDate(value) {
  return value
    ? new Date(value).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
    : '—'
}

export function createTripReport(res, data) {
  const { trip, members, totalCollected, totalExpenses, remainingBalance, categoryTotals, memberContributions, contributions, expenses } = data
  const doc = new PDFDocument({ margin: PAGE_MARGIN, size: 'A4', bufferPages: true })
  const pageWidth = doc.page.width
  const contentWidth = pageWidth - PAGE_MARGIN * 2
  const pageBottom = () => doc.page.height - PAGE_BOTTOM_GAP
  const memberPayments = new Map(memberContributions.map((item) => [item.memberId, item.amount]))
  const memberCost = Number(trip.memberCost ?? DEFAULT_MEMBER_COST)

  doc.info.Title = `${trip.name} - Trip Expense Report`
  doc.info.Author = "Nizam's Tracker"
  doc.info.Subject = 'Trip finances, member balances, and transaction history'
  doc.info.Creator = "Nizam's Tracker"
  res.setHeader('Content-Type', 'application/pdf')
  res.setHeader('Content-Disposition', `attachment; filename="${trip.name.replace(/[^a-z0-9-_]/gi, '-')}-report.pdf"`)
  res.setHeader('Cache-Control', 'private, no-store')
  doc.pipe(res)

  function addPage() {
    doc.addPage()
    doc.font('Helvetica-Bold').fontSize(8).fillColor(COLORS.green).text("NIZAM'S TRACKER", PAGE_MARGIN, 28)
    doc.font('Helvetica').fontSize(8).fillColor(COLORS.muted).text(trip.name, PAGE_MARGIN, 28, {
      width: contentWidth,
      align: 'right',
    })
    doc.moveTo(PAGE_MARGIN, 45).lineTo(pageWidth - PAGE_MARGIN, 45).strokeColor(COLORS.line).stroke()
    doc.y = 60
  }

  function ensureSpace(height) {
    if (doc.y + height > pageBottom()) addPage()
  }

  function addSectionHeading(title) {
    ensureSpace(70)
    const y = doc.y
    doc.font('Helvetica-Bold').fontSize(13).fillColor(COLORS.greenDark).text(title, PAGE_MARGIN, y)
    doc.y = y + 22
  }

  function addTable(title, columns, rows) {
    const columnWidths = columns.map((column) => contentWidth * column.ratio)
    function measureRow(row) {
      doc.font('Helvetica').fontSize(8.5)
      return Math.max(
        28,
        ...columns.map((column, index) => doc.heightOfString(String(row[column.key] ?? '—'), {
          width: columnWidths[index] - 16,
          lineGap: 1,
        }) + 12),
      )
    }

    ensureSpace(70 + (rows.length ? measureRow(rows[0]) : 28))
    addSectionHeading(title)

    function drawHeader() {
      const y = doc.y
      doc.roundedRect(PAGE_MARGIN, y, contentWidth, 25, 4).fill(COLORS.greenDark)
      let x = PAGE_MARGIN
      columns.forEach((column, index) => {
        doc.font('Helvetica-Bold').fontSize(8).fillColor(COLORS.white).text(column.label, x + 8, y + 8, {
          width: columnWidths[index] - 16,
          align: column.align || 'left',
        })
        x += columnWidths[index]
      })
      doc.y = y + 31
    }

    drawHeader()
    if (!rows.length) {
      const emptyY = doc.y
      doc.font('Helvetica').fontSize(9).fillColor(COLORS.muted).text('No records to display.', PAGE_MARGIN + 8, emptyY + 5)
      doc.y = emptyY + 28
      return
    }

    rows.forEach((row, rowIndex) => {
      const rowHeight = measureRow(row)
      if (doc.y + rowHeight > pageBottom()) {
        addPage()
        addSectionHeading(title)
        drawHeader()
      }

      const y = doc.y
      doc.rect(PAGE_MARGIN, y, contentWidth, rowHeight)
        .fill(rowIndex % 2 === 0 ? COLORS.white : '#F7F9F7')
      doc.moveTo(PAGE_MARGIN, y + rowHeight).lineTo(pageWidth - PAGE_MARGIN, y + rowHeight)
        .strokeColor(COLORS.line).stroke()
      let x = PAGE_MARGIN
      columns.forEach((column, index) => {
        doc.font('Helvetica').fontSize(8.5).fillColor(COLORS.ink).text(String(row[column.key] ?? '—'), x + 8, y + 6, {
          width: columnWidths[index] - 16,
          height: rowHeight - 10,
          align: column.align || 'left',
          lineGap: 1,
        })
        x += columnWidths[index]
      })
      doc.y = y + rowHeight
    })
    doc.y += 18
  }

  doc.font('Helvetica-Bold').fontSize(25)
  const titleHeight = doc.heightOfString(trip.name, { width: contentWidth })
  const bannerHeight = Math.max(178, titleHeight + 144)
  doc.rect(0, 0, pageWidth, bannerHeight).fill(COLORS.greenDark)
  doc.font('Helvetica-Bold').fontSize(9).fillColor('#BED4C2').text("NIZAM'S TRACKER", PAGE_MARGIN, 30)
  doc.font('Helvetica').fontSize(9).fillColor('#BED4C2').text('TRIP EXPENSE REPORT', PAGE_MARGIN, 50)
  doc.font('Helvetica-Bold').fontSize(25).fillColor(COLORS.white).text(trip.name, PAGE_MARGIN, 72, {
    width: contentWidth,
    height: titleHeight + 4,
  })
  const destinationY = 76 + titleHeight
  doc.font('Helvetica').fontSize(10).fillColor('#E0EBE1').text(
    `${trip.startingLocation ? `${trip.startingLocation} to ` : ''}${trip.destination}`,
    PAGE_MARGIN,
    destinationY,
    { width: contentWidth },
  )
  doc.fontSize(9).fillColor('#BED4C2').text(`${formatDate(trip.startDate)} - ${formatDate(trip.endDate)}`, PAGE_MARGIN, destinationY + 17)
  doc.y = bannerHeight + 22

  if (trip.description) {
    const descriptionY = doc.y
    doc.font('Helvetica').fontSize(9).fillColor(COLORS.muted).text(trip.description, PAGE_MARGIN, descriptionY, {
      width: contentWidth,
      lineGap: 2,
    })
    doc.y = descriptionY + doc.heightOfString(trip.description, { width: contentWidth, lineGap: 2 }) + 16
  }

  ensureSpace(125)
  addSectionHeading('Financial summary')
  const cards = [
    { label: 'FIXED COST TOTAL', value: formatMoney(memberCost * members.length), fill: COLORS.blue },
    { label: 'TOTAL COLLECTED', value: formatMoney(totalCollected), fill: COLORS.mint },
    { label: 'TOTAL EXPENSES', value: formatMoney(totalExpenses), fill: COLORS.peach },
    { label: 'REMAINING BALANCE', value: formatMoney(remainingBalance), fill: COLORS.cream },
    { label: 'TRIP MEMBERS', value: String(members.length), fill: COLORS.blue },
  ]
  const cardGap = 9
  const cardWidth = (contentWidth - cardGap * (cards.length - 1)) / cards.length
  const cardY = doc.y
  cards.forEach((card, index) => {
    const x = PAGE_MARGIN + index * (cardWidth + cardGap)
    doc.roundedRect(x, cardY, cardWidth, 67, 7).fill(card.fill)
    doc.font('Helvetica-Bold').fontSize(7).fillColor(COLORS.muted).text(card.label, x + 9, cardY + 11, {
      width: cardWidth - 18,
    })
    doc.font('Helvetica-Bold').fontSize(10).fillColor(COLORS.ink).text(card.value, x + 9, cardY + 32, {
      width: cardWidth - 18,
    })
  })
  doc.y = cardY + 84

  const memberRows = members.map((member) => {
    const paid = memberPayments.get(member.id) || 0
    return {
      name: member.name,
      paid: formatMoney(paid),
      target: formatMoney(memberCost),
      due: formatMoney(Math.max(memberCost - paid, 0)),
    }
  })
  addTable('Member balances', [
    { label: 'MEMBER', key: 'name', ratio: 0.38 },
    { label: 'PAID', key: 'paid', ratio: 0.2, align: 'right' },
    { label: 'TRIP COST', key: 'target', ratio: 0.2, align: 'right' },
    { label: 'REMAINING', key: 'due', ratio: 0.22, align: 'right' },
  ], memberRows)

  const categoryRows = Object.entries(categoryTotals)
    .sort((left, right) => right[1] - left[1])
    .map(([category, amount]) => ({ category, amount: formatMoney(amount) }))
  addTable('Spending by category', [
    { label: 'CATEGORY', key: 'category', ratio: 0.68 },
    { label: 'TOTAL', key: 'amount', ratio: 0.32, align: 'right' },
  ], categoryRows)

  const contributionRows = contributions.map((item) => ({
    date: formatDate(item.date),
    member: item.member?.name || 'Trip member',
    details: item.description || 'Contribution',
    amount: formatMoney(item.amount),
  }))
  addTable('Payment history', [
    { label: 'DATE', key: 'date', ratio: 0.18 },
    { label: 'MEMBER', key: 'member', ratio: 0.23 },
    { label: 'DETAILS', key: 'details', ratio: 0.39 },
    { label: 'AMOUNT', key: 'amount', ratio: 0.2, align: 'right' },
  ], contributionRows)

  const expenseRows = expenses.map((item) => ({
    date: formatDate(item.date),
    expense: item.title,
    category: item.category,
    paidBy: item.paidBy?.name || '—',
    amount: formatMoney(item.amount),
  }))
  addTable('Expense history', [
    { label: 'DATE', key: 'date', ratio: 0.17 },
    { label: 'EXPENSE', key: 'expense', ratio: 0.29 },
    { label: 'CATEGORY', key: 'category', ratio: 0.2 },
    { label: 'PAID BY', key: 'paidBy', ratio: 0.17 },
    { label: 'AMOUNT', key: 'amount', ratio: 0.17, align: 'right' },
  ], expenseRows)

  const pageRange = doc.bufferedPageRange()
  for (let index = 0; index < pageRange.count; index += 1) {
    doc.switchToPage(index)
    const footerY = doc.page.height - 35
    doc.moveTo(PAGE_MARGIN, footerY - 8).lineTo(pageWidth - PAGE_MARGIN, footerY - 8)
      .strokeColor(COLORS.line).stroke()
    doc.font('Helvetica').fontSize(8).fillColor(COLORS.muted)
      .text("Nizam's Tracker · Private trip report", PAGE_MARGIN, footerY, { lineBreak: false })
      .text(`Page ${index + 1} of ${pageRange.count}`, PAGE_MARGIN, footerY, {
        width: contentWidth,
        align: 'right',
        lineBreak: false,
      })
  }
  doc.end()
}
