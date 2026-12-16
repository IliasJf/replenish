// The approval workflow companies expect: routing by amount, forwarding, history, rework,
// duplicate warnings, the store's monthly budget and needed-by dates.
const { describe, it, beforeEach } = require('node:test')
const cds = require('@sap/cds')
const { GET, POST, expect } = cds.test(__dirname + '/..')

const as = (username) => ({ auth: { username, password: 'demo' } })
const amina = as('amina'), omar = as('omar'), sara = as('sara')
const REQ = '/odata/v4/request', APP = '/odata/v4/approval'

async function failure(promise) {
  try { await promise } catch (e) { return { status: e.response?.status ?? e.status, message: e.response?.data?.error?.message ?? e.message } }
  throw new Error('expected the request to fail')
}
async function draft(lines = [{ product_ID: 'P1001', quantity: 10 }], extra = {}) {
  return (await POST(`${REQ}/Requisitions`, { items: lines, ...extra }, amina)).data
}
async function submit(id) { return (await POST(`${REQ}/Requisitions(${id})/submit`, {}, amina)).data }
async function history(id, who = amina, svc = REQ) {
  const { data } = await GET(`${svc}/Requisitions(${id})/history?$orderby=at,action`, who)
  return data.value.map((h) => [h.action, h.actor, h.note ?? null])
}

describe('workflow', () => {
  beforeEach(async () => {
    for (const e of ['PurchaseOrderItems', 'PurchaseOrders', 'RequisitionHistory', 'RequisitionItems', 'Requisitions']) {
      await cds.run(cds.ql.DELETE.from('replenish.' + e))
    }
  })

  it('routes a submitted requisition to the approver whose limit fits it', async () => {
    const small = await draft()
    const big = await draft([{ product_ID: 'P2003', quantity: 2000 }])   // 5,900
    expect((await submit(small.ID)).assignedTo_ID).to.equal('omar')
    expect((await submit(big.ID)).assignedTo_ID).to.equal('sara')
  })

  it('keeps a history of who did what, with notes', async () => {
    const r = await draft()
    await submit(r.ID)
    await POST(`${APP}/Requisitions(${r.ID})/reject`, { reason: 'Milk was delivered yesterday' }, omar)
    expect(await history(r.ID)).to.deep.equal([
      ['Created', 'amina', null],
      ['Submitted', 'amina', 'To Omar Laine'],
      ['Rejected', 'omar', 'Milk was delivered yesterday'],
    ])
  })

  it('an approver forwards to a colleague with a note, and it moves to their inbox', async () => {
    const r = await draft(); await submit(r.ID)
    const { data } = await POST(`${APP}/Requisitions(${r.ID})/forward`, { to: 'sara', note: 'You know this supplier better' }, omar)
    expect(data.assignedTo_ID).to.equal('sara')
    expect((await history(r.ID, sara, APP)).at(-1)).to.deep.equal(['Forwarded', 'omar', 'To Sara Kowalski: You know this supplier better'])
    const { data: summary } = await GET(`${APP}/inboxSummary()`, sara)
    expect([summary.me, summary.mine]).to.deep.equal(['sara', 1])
  })

  it('cannot forward to yourself, to someone who is not an approver, or once decided', async () => {
    const r = await draft(); await submit(r.ID)
    expect((await failure(POST(`${APP}/Requisitions(${r.ID})/forward`, { to: 'omar' }, omar))).status).to.equal(400)
    expect((await failure(POST(`${APP}/Requisitions(${r.ID})/forward`, { to: 'amina' }, omar))).status).to.equal(400)
    await POST(`${APP}/Requisitions(${r.ID})/approve`, {}, omar)
    expect((await failure(POST(`${APP}/Requisitions(${r.ID})/forward`, { to: 'sara' }, omar))).status).to.equal(409)
  })

  it('approval limits come from the approver list', async () => {
    await cds.run(cds.ql.UPDATE('replenish.Approvers', 'omar').with({ limit: 5 }))
    try {
      const r = await draft(); await submit(r.ID)                         // 7.20
      const e = await failure(POST(`${APP}/Requisitions(${r.ID})/approve`, {}, omar))
      expect(e.status).to.equal(403)
      expect(e.message).to.match(/€5\.00/)
    } finally {
      await cds.run(cds.ql.UPDATE('replenish.Approvers', 'omar').with({ limit: 5000 }))
    }
  })

  it('the store revises a rejected requisition and sends it again', async () => {
    const r = await draft(); await submit(r.ID)
    await POST(`${APP}/Requisitions(${r.ID})/reject`, { reason: 'Order 5, not 10' }, omar)
    const { data } = await POST(`${REQ}/Requisitions(${r.ID})/revise`, {}, amina)
    expect([data.status, data.decidedBy, data.rejectionReason, data.assignedTo_ID]).to.deep.equal(['Draft', null, null, null])
    const { data: full } = await GET(`${REQ}/Requisitions(${r.ID})?$expand=items`, amina)
    const line = full.items[0]
    await cds.run(cds.ql.UPDATE('replenish.RequisitionItems', line.ID).with({ quantity: 5, lineTotal: 3.6 }))
    expect((await submit(r.ID)).status).to.equal('Submitted')
    expect((await history(r.ID)).map((h) => h[0])).to.deep.equal(['Created', 'Submitted', 'Rejected', 'Revised', 'Submitted'])
  })

  it('only a rejected requisition can be revised', async () => {
    const r = await draft(); await submit(r.ID)
    expect((await failure(POST(`${REQ}/Requisitions(${r.ID})/revise`, {}, amina))).status).to.equal(409)
  })

  it('warns about products the store already has waiting in another requisition', async () => {
    const first = await draft([{ product_ID: 'P1001', quantity: 10 }, { product_ID: 'P3001', quantity: 5 }])
    await submit(first.ID)
    const second = await draft([{ product_ID: 'P1001', quantity: 20 }, { product_ID: 'P2001', quantity: 6 }])
    const submitted = await submit(second.ID)
    expect(submitted.duplicates).to.equal(`Whole milk 1 L (also in REQ-${first.number})`)
    const third = await draft([{ product_ID: 'P4002', quantity: 2 }])
    expect((await submit(third.ID)).duplicates).to.equal(null)
  })

  it('a needed-by date in the past cannot be submitted', async () => {
    const r = await draft(undefined, { neededBy: '2020-01-01' })
    const e = await failure(POST(`${REQ}/Requisitions(${r.ID})/submit`, {}, amina))
    expect(e.status).to.equal(400)
    expect(e.message).to.match(/needed-by date/i)
  })

  it("shows the store's monthly budget, what is committed and what is left", async () => {
    const approved = await draft([{ product_ID: 'P2003', quantity: 1000 }])   // 2,950
    await submit(approved.ID)
    await POST(`${APP}/Requisitions(${approved.ID})/approve`, {}, omar)
    const pending = await draft([{ product_ID: 'P1001', quantity: 10 }])      // 7.20
    await submit(pending.ID)
    const { data } = await GET(`${APP}/Requisitions(${pending.ID})/budgetCheck()`, omar)
    expect([Number(data.budget), Number(data.committed), Number(data.thisRequest), Number(data.remainingAfter), data.overBudget])
      .to.deep.equal([12000, 2950, 7.2, 9042.8, false])
  })
})
