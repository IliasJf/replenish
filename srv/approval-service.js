const cds = require('@sap/cds')
const { cents, nextNumber } = require('./lib/pricing')

const money = (n) => `€${Number(n).toLocaleString('en', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`

module.exports = class ApprovalService extends cds.ApplicationService {
  init() {
    const db = cds.entities('replenish')
    const { Requisitions } = this.entities

    /** The submitted requisition this user may decide on, or a clear refusal. */
    const decidable = async (req) => {
      const p = req.params[0]
      const id = typeof p === 'object' ? p.ID : p
      const row = await SELECT.one.from(db.Requisitions).where({ ID: id })
      if (!row) return req.reject(404, 'Requisition not found.')
      if (row.status !== 'Submitted') return req.reject(409, `This requisition is already ${row.status.toLowerCase()}.`)
      if (row.createdBy === req.user.id) return req.reject(403, 'You cannot decide on your own requisition.')
      return row
    }

    this.on('approve', Requisitions, async (req) => {
      const row = await decidable(req)
      if (!row) return
      const limit = Number(req.user.attr.limit ?? 0)
      if (Number(row.total) > limit) {
        return req.reject(403, `REQ-${row.number} is ${money(row.total)}, above your approval limit of ${money(limit)}.`)
      }
      // One purchase order per supplier, with the prices fixed on the requisition.
      const lines = await SELECT.from(db.RequisitionItems, (i) => {
        i.product_ID, i.quantity, i.unitPrice, i.lineTotal, i.product((p) => { p.supplier_ID })
      }).where({ parent_ID: row.ID })
      const bySupplier = new Map()
      for (const line of lines) {
        const supplier = line.product.supplier_ID
        if (!bySupplier.has(supplier)) bySupplier.set(supplier, [])
        bySupplier.get(supplier).push(line)
      }
      let number = await nextNumber(db.PurchaseOrders, 5001)
      for (const [supplier_ID, items] of bySupplier) {
        await INSERT.into(db.PurchaseOrders).entries({
          ID: cds.utils.uuid(), number: number++, requisition_ID: row.ID, supplier_ID, store_ID: row.store_ID,
          total: cents(items.reduce((sum, l) => sum + Number(l.lineTotal), 0)),
          items: items.map(({ product_ID, quantity, unitPrice, lineTotal }) => ({ product_ID, quantity, unitPrice, lineTotal })),
        })
      }
      await UPDATE(db.Requisitions, row.ID).with({ status: 'Approved', decidedBy: req.user.id, decidedAt: new Date().toISOString() })
      return SELECT.one.from(Requisitions, row.ID)
    })

    this.on('reject', Requisitions, async (req) => {
      const reason = String(req.data.reason ?? '').trim()
      if (!reason) return req.reject(400, 'Give a reason, so the store knows what to change.')
      const row = await decidable(req)
      if (!row) return
      await UPDATE(db.Requisitions, row.ID).with({
        status: 'Rejected', decidedBy: req.user.id, decidedAt: new Date().toISOString(), rejectionReason: reason,
      })
      return SELECT.one.from(Requisitions, row.ID)
    })

    this.on('inboxSummary', async (req) => {
      const row = await SELECT.one.from(db.Requisitions).columns('count(*) as waiting', 'sum(total) as waitingTotal').where({ status: 'Submitted' })
      return { waiting: Number(row?.waiting || 0), waitingTotal: cents(row?.waitingTotal || 0), myLimit: Number(req.user.attr.limit ?? 0) }
    })

    return super.init()
  }
}
