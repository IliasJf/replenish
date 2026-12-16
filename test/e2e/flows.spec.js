// The Fiori app in a real browser: what a store manager and an approver do every day.
const { test, expect } = require('@playwright/test')

const APP = '/replenish/index.html'
const lines = (page) => page.locator("[id$='--lines'] tbody tr.sapMListTblRow")
const total = (page) => page.locator("[id$='--total']:visible")
const status = (page) => page.locator("[id$='--status']:visible").first()

async function start(page, username = 'amina') {
  await page.addInitScript((u) => { try { localStorage.setItem('replenish.user', u) } catch (e) {} }, username)
  await page.goto(APP)
  await expect(page.locator('.sapMGT').first()).toBeVisible()
}

async function signInAs(page, label) {
  await page.locator('.sapFShellBar .sapFAvatar, .sapFShellBar .sapMAvatar').first().click()
  await page.getByText(label).click()
  await expect(page.getByText('Hello,')).toBeVisible()
}

async function requisitionTitle(page) {
  const title = page.locator('.sapFDynamicPageTitle .sapMTitle:visible').first()
  await expect(title).toHaveText(/REQ-\d+/)
  return (await title.innerText()).match(/REQ-\d+/)[0]
}

test('a store manager orders what is low, adjusts it and submits it', async ({ page }) => {
  await start(page)
  await expect(page.locator("[id$='--numLow']")).toContainText('5')
  await page.getByText('Order what is low').first().click()

  await expect(lines(page)).toHaveCount(5)
  await expect(total(page)).toContainText('€285.60')
  const number = await requisitionTitle(page)
  expect(number).not.toMatch(/,/)

  // A changed quantity is saved and the total follows.
  const milk = page.locator("[id$='--lines'] .sapMStepInput input").first()
  await milk.fill('100')
  await milk.press('Enter')
  await expect(total(page)).toContainText('€271.20')

  await page.locator("[id$='--productSelect']").click()
  await page.getByRole('option', { name: 'Croissants × 6' }).click()
  await page.locator("[id$='--addLine']").click()
  await expect(lines(page)).toHaveCount(6)
  await expect(total(page)).toContainText('€273.40')

  await page.locator("[id$='--submit']").click()
  await expect(status(page)).toContainText('Submitted')
  await expect(page.locator("[id$='--submit']")).toBeHidden()        // no more changes once submitted
  await expect(page.locator("[id$='--addLine']")).toBeHidden()
})

test('an approver approves it and purchase orders are created per supplier', async ({ page }) => {
  await start(page)
  await page.getByText('Order what is low').first().click()
  const number = await requisitionTitle(page)
  await page.locator("[id$='--submit']").click()
  await expect(status(page)).toContainText('Submitted')

  await signInAs(page, 'Omar Laine · Approver')
  await page.getByText('Approvals inbox').click()
  await page.locator("[id$='--inbox'] tbody tr.sapMListTblRow", { hasText: number }).click()
  await expect(page.getByText('Amina Haddad, Riverside')).toBeVisible()
  await page.locator("[id$='--approve']").click()

  await expect(status(page)).toContainText('Approved')
  const orders = page.locator("[id$='--orders'] tbody tr.sapMListTblRow")
  await expect(orders).toHaveCount(4)                                 // dairy, beverages, bakery, household
  await expect(orders.first()).toContainText(/PO-\d+/)
})

test('above the limit the approver is told, and a rejection needs a reason the store then sees', async ({ page }) => {
  await start(page)
  await page.locator("[id$='--tileMine']").click()
  await page.locator("[id$='--newButton']").click()
  const number = await requisitionTitle(page)
  await page.locator("[id$='--productSelect']").click()
  await page.getByRole('option', { name: 'Cola 6 × 330 ml' }).click()
  const qty = page.locator("[id$='--addQuantity'] input")
  await qty.fill('2000')
  await qty.press('Tab')
  await page.locator("[id$='--addLine']").click()
  await expect(total(page)).toContainText('€5,900.00')
  await page.locator("[id$='--submit']").click()
  await expect(status(page)).toContainText('Submitted')

  await signInAs(page, 'Omar Laine · Approver')
  await page.getByText('Approvals inbox').click()
  // Routed to Sara, whose limit fits it; Omar finds it under All waiting.
  await expect(page.locator("[id$='--inbox'] tbody tr.sapMListTblRow", { hasText: number })).toHaveCount(0)
  await page.getByText('All waiting').click()
  await page.locator("[id$='--inbox'] tbody tr.sapMListTblRow", { hasText: number }).click()
  await expect(page.locator("[id$='--assignedTo']:visible")).toHaveText('Sara Kowalski')
  await expect(page.locator("[id$='--overLimit']")).toBeVisible()
  await page.locator("[id$='--approve']").click()
  await expect(page.getByText(/above your approval limit of €5,000.00/)).toBeVisible()
  await page.getByRole('button', { name: 'Close' }).click()

  await page.locator("[id$='--reject']").click()
  await page.getByRole('dialog').getByRole('button', { name: 'Reject' }).click()
  await expect(page.getByRole('dialog').locator('textarea')).toHaveAttribute('aria-invalid', 'true')   // no reason, no rejection
  await expect(status(page)).toContainText('Submitted')
  await page.getByRole('dialog').locator('textarea').fill('Too many for one store; order 500 this week.')
  await page.getByRole('dialog').getByRole('button', { name: 'Reject' }).click()
  await expect(status(page)).toContainText('Rejected')

  await signInAs(page, 'Amina Haddad · Store manager')
  await page.locator("[id$='--tileMine']").click()
  await page.locator("[id$='--table'] tbody tr.sapMListTblRow", { hasText: number }).click()
  await expect(page.locator("[id$='--rejected']")).toContainText('Too many for one store; order 500 this week.')

  // Rework: back to draft, change it, send it again; the history keeps every step.
  await page.locator("[id$='--revise']").click()
  await expect(status(page)).toContainText('Draft')
  const qtyInput = page.locator("[id$='--lines'] .sapMStepInput input").first()
  await qtyInput.fill('500')
  await qtyInput.press('Enter')
  await expect(total(page)).toContainText('€1,475.00')
  await page.locator("[id$='--submit']").click()
  await expect(status(page)).toContainText('Submitted')
  const history = page.locator("[id$='--history']:visible li.sapMLIB")
  await expect(history).toHaveCount(5)
  await expect(history.first()).toContainText('Submitted by Amina Haddad')
  await expect(history.nth(2)).toContainText('Rejected by Omar Laine')
})

test('an approver forwards with a note, sees the budget, and is warned about duplicates', async ({ page }) => {
  await start(page)
  await page.getByText('Order what is low').first().click()
  const first = await requisitionTitle(page)
  await page.locator("[id$='--submit']").click()
  await expect(status(page)).toContainText('Submitted')
  await page.goto(APP + '#/low-stock')
  await page.locator("[id$='--orderLow']").click()
  const second = await requisitionTitle(page)
  await page.locator("[id$='--submit']").click()
  await expect(status(page)).toContainText('Submitted')

  await signInAs(page, 'Omar Laine · Approver')
  await page.getByText('Approvals inbox').click()
  await page.locator("[id$='--inbox'] tbody tr.sapMListTblRow", { hasText: second }).click()
  await expect(page.locator("[id$='--duplicates']")).toContainText(new RegExp(`also in [^)]*${first}`))
  await expect(page.locator("[id$='--budgetBar']")).toBeVisible()
  await expect(page.locator("[id$='--budget']")).toContainText('Monthly budget of the store: €12,000.00')

  await page.locator("[id$='--forward']").click()
  await page.getByRole('dialog').locator('textarea').fill('You know this supplier better')
  await page.getByRole('dialog').getByRole('button', { name: 'Forward' }).click()
  await expect(page.locator("[id$='--assignedTo']:visible")).toHaveText('Sara Kowalski')
  await expect(page.locator("[id$='--history']:visible li.sapMLIB").first()).toContainText('Forwarded by Omar Laine')
  await expect(page.locator("[id$='--history']:visible li.sapMLIB").first()).toContainText('To Sara Kowalski: You know this supplier better')

  await signInAs(page, 'Sara Kowalski · Regional manager')
  await page.getByText('Approvals inbox').click()
  await expect(page.locator("[id$='--inbox'] tbody tr.sapMListTblRow", { hasText: second })).toHaveCount(1)
})
