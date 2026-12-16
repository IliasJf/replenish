// Business rules of Replenish, through the real OData services as each user would call them.
const { describe, it, beforeEach } = require('node:test')
const cds = require('@sap/cds')
const { GET, POST, PATCH, expect } = cds.test(__dirname + '/..')

const as = (username) => ({ auth: { username, password: 'demo' } })
const amina = as('amina')   // requester, store S01
const omar = as('omar')     // approver, limit 5,000
const sara = as('sara')     // approver, limit 50,000

const REQ = '/odata/v4/request'
const APP = '/odata/v4/approval'

async function draft(lines = [{ product_ID: 'P1001', quantity: 10 }], who = amina) {
  const { data } = await POST(`${REQ}/Requisitions`, { store_ID: 'S01', items: lines }, who)
  return data
}

async function submitted(lines) {
  const r = await draft(lines)
  await POST(`${REQ}/Requisitions(${r.ID})/submit`, {}, amina)
  return r
}

async function failure(promise) {
  try { await promise } catch (e) { return { status: e.response?.status ?? e.status, message: e.response?.data?.error?.message ?? e.message } }
  throw new Error('expected the request to fail')
}

describe('requisitions', () => {
  beforeEach(async () => {
    await cds.run(cds.ql.DELETE.from('replenish.PurchaseOrderItems'))
    await cds.run(cds.ql.DELETE.from('replenish.PurchaseOrders'))
    await cds.run(cds.ql.DELETE.from('replenish.RequisitionItems'))
    await cds.run(cds.ql.DELETE.from('replenish.Requisitions'))
  })

  it('prices lines from the product list and totals them on the server', async () => {
    const r = await draft([{ product_ID: 'P1001', quantity: 10, unitPrice: 0.01 }, { product_ID: 'P2003', quantity: 4 }])
    const { data } = await GET(`${REQ}/Requisitions(${r.ID})?$expand=items`, amina)
    const milk = data.items.find((i) => i.product_ID === 'P1001')
    expect(Number(milk.unitPrice)).to.equal(0.72)            // the client cannot set its own price
    expect(Number(milk.lineTotal)).to.equal(7.2)
    expect(Number(data.total)).to.equal(7.2 + 4 * 2.95)
    expect(data.status).to.equal('Draft')
    expect(data.number).to.be.greaterThanOrEqual(1001)
  })

  it('numbers requisitions one after another', async () => {
    const a = await draft(), b = await draft()
    expect(b.number).to.equal(a.number + 1)
  })

  it('refuses a quantity of zero or less', async () => {
    const e = await failure(draft([{ product_ID: 'P1001', quantity: 0 }]))
    expect(e.status).to.equal(400)
    expect(e.message).to.match(/quantity/i)
  })

  it('a store manager only sees and creates requisitions for their own store', async () => {
    const e = await failure(POST(`${REQ}/Requisitions`, { store_ID: 'S02', items: [{ product_ID: 'P1001', quantity: 1 }] }, amina))
    expect(e.status).to.be.oneOf([400, 403])
    await cds.run(cds.ql.INSERT.into('replenish.Requisitions').entries({ ID: cds.utils.uuid(), store_ID: 'S02', status: 'Draft', number: 1 }))
    const { data } = await GET(`${REQ}/Requisitions`, amina)
    expect(data.value.every((r) => r.store_ID === 'S01')).to.be.true
  })

  it('adding a line to a draft updates its total', async () => {
    const r = await draft()
    await POST(`${REQ}/Requisitions(${r.ID})/items`, { product_ID: 'P3001', quantity: 5 }, amina)
    const { data } = await GET(`${REQ}/Requisitions(${r.ID})`, amina)
    expect(Number(data.total)).to.equal(7.2 + 8)
  })

  it('cannot submit an empty requisition', async () => {
    const r = await draft([])
    const e = await failure(POST(`${REQ}/Requisitions(${r.ID})/submit`, {}, amina))
    expect(e.status).to.equal(400)
    expect(e.message).to.match(/at least one line/i)
  })

  it('a submitted requisition can no longer be changed', async () => {
    const r = await submitted()
    const e1 = await failure(PATCH(`${REQ}/Requisitions(${r.ID})`, { note: 'changed' }, amina))
    const e2 = await failure(POST(`${REQ}/Requisitions(${r.ID})/items`, { product_ID: 'P3001', quantity: 1 }, amina))
    expect(e1.status).to.equal(409)
    expect(e2.status).to.equal(409)
  })

  it('creates a draft from everything below its reorder point', async () => {
    const { data } = await POST(`${REQ}/createFromLowStock`, {}, amina)
    const { data: full } = await GET(`${REQ}/Requisitions(${data.ID})?$expand=items`, amina)
    const products = full.items.map((i) => i.product_ID).sort()
    expect(products).to.deep.equal(['P1001', 'P1003', 'P2002', 'P3001', 'P4001'])
    expect(full.items.find((i) => i.product_ID === 'P1001').quantity).to.equal(120)
  })

  it('shows the store manager what is below its reorder point', async () => {
    const { data } = await GET(`${REQ}/StockLevels?$filter=belowReorderPoint eq true`, amina)
    expect(data.value.length).to.equal(5)
    expect(data.value.every((s) => s.store_ID === 'S01')).to.be.true
  })
})

describe('approvals', () => {
  beforeEach(async () => {
    await cds.run(cds.ql.DELETE.from('replenish.PurchaseOrderItems'))
    await cds.run(cds.ql.DELETE.from('replenish.PurchaseOrders'))
    await cds.run(cds.ql.DELETE.from('replenish.RequisitionItems'))
    await cds.run(cds.ql.DELETE.from('replenish.Requisitions'))
  })

  it('approvers never see drafts', async () => {
    await draft()
    const s = await submitted()
    const { data } = await GET(`${APP}/Requisitions`, omar)
    expect(data.value.map((r) => r.ID)).to.deep.equal([s.ID])
  })

  it('approval creates one purchase order per supplier', async () => {
    const r = await submitted([{ product_ID: 'P1001', quantity: 10 }, { product_ID: 'P1003', quantity: 2 }, { product_ID: 'P2001', quantity: 24 }])
    const { data } = await POST(`${APP}/Requisitions(${r.ID})/approve`, {}, omar)
    expect(data.status).to.equal('Approved')
    expect(data.decidedBy).to.equal('omar')
    const { data: pos } = await GET(`${APP}/PurchaseOrders?$expand=items&$orderby=number`, omar)
    expect(pos.value.map((p) => p.supplier_ID).sort()).to.deep.equal(['SP01', 'SP02'])
    const dairy = pos.value.find((p) => p.supplier_ID === 'SP01')
    expect(dairy.items.length).to.equal(2)
    expect(Number(dairy.total)).to.equal(7.2 + 3.8)
    expect(pos.value[0].number).to.be.greaterThanOrEqual(5001)
  })

  it('an approver cannot approve above their limit', async () => {
    const r = await submitted([{ product_ID: 'P2003', quantity: 2000 }])   // 5,900
    const e = await failure(POST(`${APP}/Requisitions(${r.ID})/approve`, {}, omar))
    expect(e.status).to.equal(403)
    expect(e.message).to.match(/limit/i)
    const { data } = await POST(`${APP}/Requisitions(${r.ID})/approve`, {}, sara)
    expect(data.status).to.equal('Approved')
  })

  it('a rejection needs a reason, and is final', async () => {
    const r = await submitted()
    const e = await failure(POST(`${APP}/Requisitions(${r.ID})/reject`, { reason: '  ' }, omar))
    expect(e.status).to.equal(400)
    const { data } = await POST(`${APP}/Requisitions(${r.ID})/reject`, { reason: 'Already delivered on Monday' }, omar)
    expect([data.status, data.rejectionReason]).to.deep.equal(['Rejected', 'Already delivered on Monday'])
    const again = await failure(POST(`${APP}/Requisitions(${r.ID})/approve`, {}, sara))
    expect(again.status).to.equal(409)
  })

  it('nobody approves their own requisition', async () => {
    // sara raises one in the database under her own name, then tries to approve it
    const id = cds.utils.uuid()
    await cds.run(cds.ql.INSERT.into('replenish.Requisitions').entries({ ID: id, number: 9, store_ID: 'S01', status: 'Submitted', total: 10, createdBy: 'sara' }))
    const e = await failure(POST(`${APP}/Requisitions(${id})/approve`, {}, sara))
    expect(e.status).to.equal(403)
    expect(e.message).to.match(/own/i)
  })

  it('the inbox summary counts what waits and shows my limit', async () => {
    await submitted([{ product_ID: 'P1001', quantity: 10 }])
    await submitted([{ product_ID: 'P3001', quantity: 5 }])
    const { data } = await GET(`${APP}/inboxSummary()`, omar)
    expect(data.waiting).to.equal(2)
    expect(Number(data.waitingTotal)).to.equal(15.2)
    expect(Number(data.myLimit)).to.equal(5000)
  })

  it('a store manager cannot use the approval service', async () => {
    const e = await failure(GET(`${APP}/Requisitions`, amina))
    expect(e.status).to.equal(403)
  })
})
