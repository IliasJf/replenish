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
      var view = this;
      this.model("approval").bindContext("/inboxSummary()").requestObject().then(function (s) {
        summary.setData(s);
        view._applyTab(view.byId("tabs").getSelectedKey() || "mine");
      }).catch(this.showError.bind(this));
    },

    /** Assigned to me (the default), all waiting, or already decided. */
    _applyTab: function (key) {
      var me = this.getView().getModel("summary").getProperty("/me");
      var binding = this.byId("inbox").getBinding("items");
      var filters = {
        mine: [new Filter("status", "EQ", "Submitted"), new Filter("assignedTo_ID", "EQ", me)],
        waiting: [new Filter("status", "EQ", "Submitted")],
        decided: [new Filter("status", "NE", "Submitted")]
      }[key];
      binding.filter(new Filter({ filters: filters, and: true }));
      binding.changeParameters({ $orderby: key === "decided" ? "decidedAt desc" : "submittedAt" });
      if (binding.isSuspended()) binding.resume(); else binding.refresh();
      this.byId("inbox").setNoDataText({ mine: "Nothing assigned to you. Well done.", waiting: "Nothing waiting.", decided: "No decisions yet." }[key]);
    },

    onBack: function () { this.router().navTo("home"); },

    onTab: function (event) { this._applyTab(event.getParameter("key")); },

    onOpen: function (event) {
      this.router().navTo("approval", { id: event.getSource().getBindingContext("approval").getProperty("ID") });
    }
  });
});
