// Serves the built Fiori app next to the OData services, and opens it at "/".
const cds = require('@sap/cds')
const express = require('express')
const path = require('path')

cds.on('bootstrap', (app) => {
  const dist = path.join(__dirname, 'app/replenish/dist')
  app.use('/replenish', express.static(dist))
  app.get('/', (_req, res) => res.redirect('/replenish/index.html'))
})

module.exports = cds.server
