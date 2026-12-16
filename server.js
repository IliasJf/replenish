// Serves the built Fiori app next to the OData services, and opens it at "/".
const cds = require('@sap/cds')
const express = require('express')
const path = require('path')

cds.on('bootstrap', (app) => {
  const dist = path.join(__dirname, 'app/replenish/dist')
  // Only when the server runs with CAP's mocked users: the app then offers its demo user switch.
  // On SAP BTP sign-in goes through XSUAA, this file is absent and the app uses the real user.
  app.get('/replenish/demo.json', (_req, res) => {
    if (cds.env.requires.auth?.kind !== 'mocked') return res.sendStatus(404)
    res.json({ demo: true })
  })
  app.use('/replenish', express.static(dist))
  app.get('/', (_req, res) => res.redirect('/replenish/index.html'))
})

module.exports = cds.server
