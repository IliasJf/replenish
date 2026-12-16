// Workflow helpers shared by both services: history entries and routing.
const cds = require('@sap/cds')

/** Add a line to a requisition's history. */
function record(requisitionID, action, actor, note = null) {
  const { RequisitionHistory } = cds.entities('replenish')
  return INSERT.into(RequisitionHistory).entries({ ID: cds.utils.uuid(), parent_ID: requisitionID, action, actor, note, at: new Date().toISOString() })
}

/** The approver whose limit fits the amount best: the lowest limit that covers it, else the highest limit. */
async function routeTo(amount) {
  const { Approvers } = cds.entities('replenish')
  const all = await SELECT.from(Approvers).orderBy('limit')
  return all.find((a) => Number(a.limit) >= Number(amount)) ?? all.at(-1) ?? null
}

/** An approver's limit: from the approver list, or the user attribute when they are not on it. */
async function limitOf(user) {
  const { Approvers } = cds.entities('replenish')
  const row = await SELECT.one.from(Approvers).where({ ID: user.id })
  return Number(row?.limit ?? user.attr?.limit ?? 0)
}

module.exports = { record, routeTo, limitOf }
