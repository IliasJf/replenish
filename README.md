# Replenish

**Purchase requisitions and approvals for store chains, built the SAP way:** a CAP back end with OData V4 services and a Fiori app in SAPUI5 (Horizon theme).

A store manager sees what is running low and orders it in one click. An approver decides within their own spending limit. Each approval turns into purchase orders, one per supplier.

![The approver's view: an approved requisition and the purchase orders it created](docs/screenshots/approved-purchase-orders.png)

[![Tests](https://github.com/IliasJf/replenish/actions/workflows/test.yml/badge.svg)](https://github.com/IliasJf/replenish/actions/workflows/test.yml)

## What it does

| Store manager (Amina) | Approver (Omar, Sara) |
|---|---|
| Sees her store's stock, with what is below its reorder point | **Mine**: what is routed to them, plus every waiting requisition and how long it has waited |
| **Order what is low**: a draft with every low product at its usual quantity | Approves within their own limit (Omar €5,000, Sara €50,000) |
| Adjusts quantities, adds products, sets a needed-by date, writes a note, submits | Sees the store's **monthly budget**: already committed, and what is left after this one |
| Sees who it is with, and its full history | A **duplicate warning** when the same products are already waiting for that store |
| After a rejection: **Revise and resend**, without retyping it | **Forwards** to a colleague with a note, or rejects with a reason the store then sees |
| Sees what was approved, by whom, and the purchase orders | Approval creates one purchase order per supplier |

## Why these features

Before building the workflow I looked at what people who run requisition approvals ask for, in procurement guides and in reviews of purchasing tools (SAP Ariba, Coupa, Procurify, Precoro, Zip). The same needs come back again and again, and each one is in Replenish:

| What people need | In Replenish |
|---|---|
| Approval routed by amount, so small orders don't wait for senior people | Each requisition goes to the approver with the lowest limit that covers it |
| One place to see what waits on me, and what is getting old | **Mine** tab, *Waiting* column turns amber after a day and red after three |
| A way to hand it on when someone is away or knows better | **Forward** with a note |
| An audit trail: who did what, when | History on every requisition: created, submitted, forwarded, approved, rejected, revised |
| Budget control at the moment of approving, not at month end | Budget check against the store's monthly budget |
| Catching duplicate orders | Warning when the same products are already waiting for the store |
| Not starting again after a rejection | Revise and resend keeps the lines |
| Knowing when it's needed | Needed-by date, shown in red when it is due and still waiting |

The rules live on the server, where nobody can get around them:

- **Prices come from the product list**, never from the browser; line totals, requisition totals and numbers (REQ-1001, PO-5001) are computed on the server.
- **A store manager only sees and orders for their own store** (a `$user.store` restriction).
- **Once submitted, a requisition can no longer be changed.** An empty one cannot be submitted.
- **An approver cannot approve above their limit, or their own requisition.** A rejection needs a reason.
- **Every step is written to the history on the server**, so the trail cannot be skipped. Only a rejected requisition can be revised, and a needed-by date cannot be in the past.

| | |
|---|---|
| ![Store manager's home](docs/screenshots/home-store-manager.png) | ![Stock in the store](docs/screenshots/low-stock.png) |
| ![A draft requisition](docs/screenshots/requisition-draft.png) | ![The approvals inbox](docs/screenshots/approvals-inbox.png) |
| ![Duplicate warning, budget and history](docs/screenshots/decision-checks.png) | ![Above the approver's limit](docs/screenshots/over-limit.png) |

## How it is built

| Layer | What |
|---|---|
| Data model | CDS (`db/schema.cds`): stores with budgets, approvers, suppliers, products, stock levels, requisitions with lines and history, purchase orders with lines; `cuid`, `managed`, enum status, compositions |
| Services | Two OData V4 services in CAP Node.js: `RequestService` for store managers and `ApprovalService` for approvers, each with its own role and `@restrict` rules; bound actions `submit`, `revise`, `approve`, `reject(reason)`, `forward(to, note)`, a bound function `budgetCheck()`, an unbound `createFromLowStock` and a function `inboxSummary()` |
| Logic | `srv/*.js`: event handlers (`before`/`on`/`after`) with CQL; pricing and numbering in `srv/lib/pricing.js`, routing and history in `srv/lib/workflow.js`; the approval runs in one transaction |
| UI | A freestyle SAPUI5 app (`app/replenish/webapp`): XML views, `sap.f.DynamicPage`, `sap.f.ShellBar`, generic tiles, OData V4 models with `autoExpandSelect`, bound actions and side effects, routing |
| Tests | 26 tests through the real OData services (`node --test` with `cds.test`) and 4 Playwright tests of the app in a browser |
| SAP BTP | `mta.yaml` with the CAP service, an HDI deployer for SAP HANA and the app router; `xs-security.json` with the Requester and Approver roles and the `store` and `limit` user attributes; production profile with HANA and XSUAA |

The app is written against SAPUI5 APIs and built here with OpenUI5, its open-source core, using UI5 Tooling. On SAP BTP it loads SAPUI5 from SAP's CDN.

## Run it

Requires Node.js 20 or newer.

```sh
npm install
npm run build:ui     # builds the SAPUI5 app (UI5 Tooling, OpenUI5 from npm)
npm start            # http://localhost:4004
```

The demo uses CAP's mocked users (password `demo`). Switch person with the round picture at the top right:

| User | Role | Can |
|---|---|---|
| `amina` | Requester, store S01 (Riverside, Lyon) | Raise requisitions for her store |
| `omar` | Approver, limit €5,000 | Approve, reject or forward |
| `sara` | Approver, limit €50,000 | Approve, reject or forward larger requisitions |

The OData services are at `/odata/v4/request` and `/odata/v4/approval`, for example
`curl -u amina:demo "http://localhost:4004/odata/v4/request/StockLevels?$filter=belowReorderPoint eq true"`.

## Test

```sh
npm test             # business rules through the OData services
npm run test:e2e     # the app in a browser (Playwright; run `npx playwright install chromium` once)
```

GitHub Actions runs both on every push, then the production build for SAP BTP.

## Deploy to SAP BTP

With a BTP subaccount (the free trial works), SAP HANA Cloud and the Cloud Foundry CLI with the MultiApps plugin:

```sh
npx mbt build
cf deploy mta_archives/replenish_1.0.0.mtar
```

Then assign the generated role collections (Requester, Approver) in the BTP cockpit and give each user their `store` or `limit` attribute.

## Licence

MIT
