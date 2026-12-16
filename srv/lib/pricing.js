// Shared rules: prices always come from the product list, never from the client, and totals are
// computed on the server. Amounts are rounded to cents.
const cds = require('@sap/cds')

const cents = (n) => Math.round(Number(n) * 100) / 100

/** Fill unitPrice and lineTotal for each line from the product list; reject bad quantities. */
async function priceLines(req, lines) {
  if (!lines?.length) return lines
  const { Products } = cds.entities('replenish')
  const ids = [...new Set(lines.map((l) => l.product_ID))]
  const products = await SELECT.from(Products).columns('ID', 'unitPrice', 'supplier_ID').where({ ID: { in: ids } })
  const byId = new Map(products.map((p) => [p.ID, p]))
  for (const line of lines) {
    const product = byId.get(line.product_ID)
    if (!product) return req.reject(400, `Unknown product ${line.product_ID}.`)
    if (!Number.isInteger(line.quantity) || line.quantity <= 0) {
      return req.reject(400, `Enter a whole quantity above zero for ${line.product_ID}.`)
    }
    line.unitPrice = cents(product.unitPrice)
    line.lineTotal = cents(product.unitPrice * line.quantity)
  }
  return lines
}

/** Recompute a requisition's total from its lines. */
async function recomputeTotal(requisitionID) {
  const { Requisitions, RequisitionItems } = cds.entities('replenish')
  const lines = await SELECT.from(RequisitionItems).columns('lineTotal').where({ parent_ID: requisitionID })
  const total = cents(lines.reduce((sum, l) => sum + Number(l.lineTotal || 0), 0))
  await UPDATE(Requisitions, requisitionID).with({ total })
  return total
}

/** The next number in a series (1001, 1002… or 5001, 5002…). */
async function nextNumber(entity, start) {
  const row = await SELECT.one.from(entity).columns('max(number) as max')
  return Math.max(Number(row?.max || 0) + 1, start)
}

module.exports = { cents, priceLines, recomputeTotal, nextNumber }
