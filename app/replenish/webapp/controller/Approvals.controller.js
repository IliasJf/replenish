sap.ui.define([
  "replenish/app/controller/BaseController",
  "sap/ui/model/json/JSONModel",
  "sap/ui/model/Filter"
], function (BaseController, JSONModel, Filter) {
  "use strict";

  return BaseController.extend("replenish.app.controller.Approvals", {
    onInit: function () {
      this.getView().setModel(new JSONModel({}), "summary");
      this.router().getRoute("approvals").attachPatternMatched(this._refresh, this);
    },

    _refresh: function () {
      var summary = this.getView().getModel("summary");
      this.model("approval").bindContext("/inboxSummary()").requestObject().then(function (s) {
        summary.setData(s);
      }).catch(this.showError.bind(this));
      this.byId("inbox").getBinding("items").refresh();
    },

    onBack: function () { this.router().navTo("home"); },

    onTab: function (event) {
      var decided = event.getParameter("key") === "decided";
      var binding = this.byId("inbox").getBinding("items");
      binding.filter(decided ? new Filter("status", "NE", "Submitted") : new Filter("status", "EQ", "Submitted"));
      binding.changeParameters({ $orderby: decided ? "decidedAt desc" : "submittedAt" });
      this.byId("inbox").setNoDataText(decided ? "No decisions yet." : "Nothing waiting for you.");
    },

    onOpen: function (event) {
      this.router().navTo("approval", { id: event.getSource().getBindingContext("approval").getProperty("ID") });
    }
  });
});
