sap.ui.define([
  "replenish/app/controller/BaseController",
  "sap/ui/model/json/JSONModel",
  "sap/m/Dialog",
  "sap/m/TextArea",
  "sap/m/Button",
  "sap/m/Label",
  "sap/m/Select",
  "sap/ui/core/Item"
], function (BaseController, JSONModel, Dialog, TextArea, Button, Label, Select, Item) {
  "use strict";

  return BaseController.extend("replenish.app.controller.ApprovalDetail", {
    onInit: function () {
      this.getView().setModel(new JSONModel({}), "summary");
      this.getView().setModel(new JSONModel({}), "budget");
      this.router().getRoute("approval").attachPatternMatched(this._show, this);
    },

    _show: function (event) {
      var summary = this.getView().getModel("summary");
      this.model("approval").bindContext("/inboxSummary()").requestObject().then(function (s) { summary.setData(s); }).catch(function () {});
      this.getView().bindElement({
        path: "/Requisitions(" + event.getParameter("arguments").id + ")",
        model: "approval",
        parameters: { $expand: "store,assignedTo" },
        events: { dataReceived: this._loadBudget.bind(this) }
      });
      this._loadBudget();
    },

    /** The store's month so far: budget, committed, and what would be left after this requisition. */
    _loadBudget: function () {
      var context = this._context();
      var budget = this.getView().getModel("budget");
      var fmt = this.formatter;
      if (!context) return;
      var check = this.model("approval").bindContext("ApprovalService.budgetCheck(...)", context);
      check.invoke().then(function () {
        var b = check.getBoundContext().getObject();
        var used = Number(b.committed) + Number(b.thisRequest);
        var percent = Number(b.budget) ? Math.min(100, Math.round((used / Number(b.budget)) * 100)) : 100;
        budget.setData({
          budgetText: fmt.money(b.budget), committedText: fmt.money(b.committed), remainingText: fmt.money(b.remainingAfter),
          percent: percent, percentText: percent + "% of the month's budget with this one",
          state: b.overBudget ? "Error" : percent >= 80 ? "Warning" : "Success"
        });
      }).catch(function () { budget.setData({}); });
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

    onForward: function () {
      var view = this;
      var me = this.getView().getModel("summary").getProperty("/me");
      var to = new Select({ width: "100%", forceSelection: true });
      this.model("approval").bindList("/Approvers", null, null, null, { $orderby: "limit" }).requestContexts().then(function (contexts) {
        contexts.forEach(function (c) {
          var a = c.getObject();
          if (a.ID !== me) to.addItem(new Item({ key: a.ID, text: a.name + " (up to " + view.formatter.money(a.limit) + ")" }));
        });
      });
      var note = new TextArea({ rows: 3, width: "100%", maxLength: 500, placeholder: "Optional: why you are passing it on" });
      var dialog = new Dialog({
        title: "Forward to a colleague",
        contentWidth: "28rem",
        content: [new Label({ text: "To", labelFor: to }), to, new Label({ text: "Note", labelFor: note }).addStyleClass("sapUiSmallMarginTop"), note],
        beginButton: new Button({
          text: "Forward", type: "Emphasized",
          press: function () {
            dialog.close();
            view._decide("forward", { to: to.getSelectedKey(), note: note.getValue().trim() }, "Forwarded to " + to.getSelectedItem().getText().replace(/ \(.*$/, ""));
          }
        }),
        endButton: new Button({ text: "Cancel", press: function () { dialog.close(); } }),
        afterClose: function () { dialog.destroy(); }
      }).addStyleClass("sapUiContentPadding");
      this.getView().addDependent(dialog);
      dialog.open();
    },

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
