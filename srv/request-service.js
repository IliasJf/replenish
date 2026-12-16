const cds = require('@sap/cds')
const { priceLines, recomputeTotal, nextNumber, cents } = require('./lib/pricing')

/** The key of the parent requisition, from POST /Requisitions(ID)/items or from the line itself. */
const parentKey = (req) => {
  const p = req.params?.[0]
  return (p && typeof p === 'object' ? p.ID : p) ?? req.data.parent_ID
}

module.exports = class RequestService extends cds.ApplicationService {
  init() {
    const db = cds.entities('replenish')
    const { Requisitions, RequisitionItems } = this.entities

    const draftOnly = async (req, id) => {
      const row = await SELECT.one.from(db.Requisitions).columns('status', 'store_ID').where({ ID: id })
      if (!row || row.store_ID !== req.user.attr.store) return req.reject(404, 'Requisition not found.')
      if (row.status !== 'Draft') return req.reject(409, `This requisition is ${row.status.toLowerCase()} and can no longer be changed.`)
    }

    // --- Requisitions -------------------------------------------------------------
    this.before('CREATE', Requisitions, async (req) => {
      const store = req.user.attr.store
      if (!store) return req.reject(403, 'Your user has no store.')
      if (req.data.store_ID && req.data.store_ID !== store) return req.reject(403, 'You can only raise requisitions for your own store.')
      req.data.store_ID = store
      // Server-owned fields: whatever the client sent is replaced.
      Object.assign(req.data, { status: 'Draft', submittedAt: null, decidedBy: null, decidedAt: null, rejectionReason: null })
      req.data.number = await nextNumber(db.Requisitions, 1001)
      await priceLines(req, req.data.items)
      req.data.total = cents((req.data.items || []).reduce((sum, l) => sum + l.lineTotal, 0))
    })

    this.before('UPDATE', Requisitions, async (req) => {
      await draftOnly(req, req.data.ID ?? parentKey(req))
      for (const field of ['status', 'number', 'store_ID', 'total', 'submittedAt', 'decidedBy', 'decidedAt', 'rejectionReason']) delete req.data[field]
      if (req.data.items) await priceLines(req, req.data.items)
    })
    this.after('UPDATE', Requisitions, async (_, req) => { await recomputeTotal(req.data.ID ?? parentKey(req)) })

    this.before('DELETE', Requisitions, (req) => draftOnly(req, parentKey(req)))

    // --- Lines --------------------------------------------------------------------
    this.before('CREATE', RequisitionItems, async (req) => {
      const parent = parentKey(req)
      await draftOnly(req, parent)
      req.data.parent_ID = parent
      await priceLines(req, [req.data])
    })
    this.before(['UPDATE', 'DELETE'], RequisitionItems, async (req) => {
      const line = await SELECT.one.from(db.RequisitionItems).columns('parent_ID', 'product_ID').where({ ID: req.data.ID ?? req.params.at(-1)?.ID ?? req.params.at(-1) })
      if (!line) return req.reject(404, 'Line not found.')
      req._parent = line.parent_ID
      await draftOnly(req, line.parent_ID)
      if (req.event === 'UPDATE') {
        req.data.product_ID ??= line.product_ID
        await priceLines(req, [req.data])
      }
    })
    this.after(['CREATE', 'UPDATE', 'DELETE'], RequisitionItems, async (_, req) => {
      await recomputeTotal(req._parent ?? req.data.parent_ID ?? parentKey(req))
    })

    // --- Actions ------------------------------------------------------------------
    this.on('submit', Requisitions, async (req) => {
      const id = parentKey(req)
      await draftOnly(req, id)
      const { count } = await SELECT.one.from(db.RequisitionItems).columns('count(*) as count').where({ parent_ID: id })
      if (!count) return req.reject(400, 'Add at least one line before submitting.')
      await recomputeTotal(id)
      await UPDATE(db.Requisitions, id).with({ status: 'Submitted', submittedAt: new Date().toISOString() })
      return SELECT.one.from(Requisitions, id)
    })

    this.on('createFromLowStock', async (req) => {
      const store = req.user.attr.store
      const low = await SELECT.from(db.StockLevels).columns('product_ID', 'reorderQty')
        .where({ store_ID: store }).and('onHand < reorderPoint').orderBy('product_ID')
      if (!low.length) return req.reject(409, 'Nothing in your store is below its reorder point.')
      const items = low.map((s) => ({ product_ID: s.product_ID, quantity: s.reorderQty }))
      const ID = cds.utils.uuid()
      // Through this service, so the same pricing and numbering rules apply as for any new requisition.
      await this.run(INSERT.into(Requisitions).entries({ ID, store_ID: store, note: 'From low stock', items }))
      return SELECT.one.from(Requisitions, ID)
    })

    return super.init()
  }
}
