sap.ui.define([
  "replenish/app/controller/BaseController",
  "sap/ui/model/json/JSONModel",
  "sap/m/Dialog",
  "sap/m/TextArea",
  "sap/m/Button",
  "sap/m/Label"
], function (BaseController, JSONModel, Dialog, TextArea, Button, Label) {
  "use strict";

  return BaseController.extend("replenish.app.controller.ApprovalDetail", {
    onInit: function () {
      this.getView().setModel(new JSONModel({}), "summary");
      this.router().getRoute("approval").attachPatternMatched(this._show, this);
    },

    _show: function (event) {
      var summary = this.getView().getModel("summary");
      this.model("approval").bindContext("/inboxSummary()").requestObject().then(function (s) { summary.setData(s); }).catch(function () {});
      this.getView().bindElement({
        path: "/Requisitions(" + event.getParameter("arguments").id + ")",
        model: "approval",
        parameters: { $expand: "store" }
      });
    },

    _context: function () { return this.getView().getBindingContext("approval"); },
    onBack: function () { this.router().navTo("approvals"); },

    _decide: function (action, parameters, done) {
      var context = this._context();
      var binding = this.model("approval").bindContext("ApprovalService." + action + "(...)", context);
      Object.keys(parameters || {}).forEach(function (name) { binding.setParameter(name, parameters[name]); });
      var toast = this.toast.bind(this);
      return binding.invoke().then(function () {
        toast(done);
        return context.refresh();
      }).catch(this.showError.bind(this));
    },

    onApprove: function () { this._decide("approve", {}, "Approved. Purchase orders created."); },

    onReject: function () {
      var view = this;
      var reason = new TextArea({ rows: 3, width: "100%", maxLength: 500, placeholder: "For example: already delivered on Monday" });
      var dialog = new Dialog({
        title: "Reject requisition",
        contentWidth: "28rem",
        content: [new Label({ text: "Why? The store sees this.", labelFor: reason }), reason],
        beginButton: new Button({
          text: "Reject", type: "Reject",
          press: function () {
            if (!reason.getValue().trim()) { reason.setValueState("Error").setValueStateText("Give a reason, so the store knows what to change."); return; }
            dialog.close();
            view._decide("reject", { reason: reason.getValue().trim() }, "Rejected. The store will see your reason.");
          }
        }),
        endButton: new Button({ text: "Cancel", press: function () { dialog.close(); } }),
        afterClose: function () { dialog.destroy(); }
      }).addStyleClass("sapUiContentPadding");
      this.getView().addDependent(dialog);
      dialog.open();
    }
  });
});
