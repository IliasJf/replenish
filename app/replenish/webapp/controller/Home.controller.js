sap.ui.define([
  "replenish/app/controller/BaseController",
  "sap/ui/model/json/JSONModel"
], function (BaseController, JSONModel) {
  "use strict";

  return BaseController.extend("replenish.app.controller.Home", {
    onInit: function () {
      this.getView().setModel(new JSONModel({}), "home");
      this.router().getRoute("home").attachPatternMatched(this.refreshCounts, this);
      this.getOwnerComponent().getEventBus().subscribe("session", "changed", this.refreshCounts, this);
    },

    go: function (route) { this.router().navTo(route); },

    /** The numbers on the tiles, fresh each time the home page shows. */
    refreshCounts: function () {
      var counts = this.getView().getModel("home");
      var who = this.session();
      var fmt = this.formatter;
      if (who.isRequester) {
        var request = this.model("request");
        this._count(request, "/Requisitions", "status eq 'Submitted'").then(function (n) { counts.setProperty("/waiting", String(n)); });
        this._count(request, "/StockLevels", "belowReorderPoint eq true").then(function (n) { counts.setProperty("/low", String(n)); });
      }
      if (who.isApprover) {
        this.model("approval").bindContext("/inboxSummary()").requestObject().then(function (s) {
          var limit = Number(s.myLimit);
          counts.setData(Object.assign(counts.getData(), {
            inbox: String(s.waiting),
            waitingTotal: Number(s.waitingTotal),
            waitingTotalText: fmt.money(s.waitingTotal),
            limitShort: String(limit >= 1000 ? limit / 1000 : limit),
            limitScale: limit >= 1000 ? "k€" : "€"
          }));
        }).catch(this.showError.bind(this));
      }
    },

    _count: function (model, path, filter) {
      var binding = model.bindList(path, null, null, null, { $count: true, $filter: filter });
      return binding.requestContexts(0, 1).then(function () { return binding.getCount() || 0; });
    },

    onFromLowStock: function () {
      var router = this.router();
      var action = this.model("request").bindContext("/createFromLowStock(...)");
      action.invoke().then(function () {
        return action.getBoundContext().requestObject("ID");
      }).then(function (id) {
        router.navTo("requisition", { id: id });
      }).catch(this.showError.bind(this));
    }
  });
});
