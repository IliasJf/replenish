sap.ui.define([
  "replenish/app/controller/BaseController",
  "sap/ui/model/json/JSONModel",
  "sap/m/MessageBox",
  "replenish/app/model/formatter"
], function (BaseController, JSONModel, MessageBox, formatter) {
  "use strict";

  return BaseController.extend("replenish.app.controller.RequisitionDetail", {
    onInit: function () {
      this.getView().setModel(new JSONModel({ editable: false, today: new Date() }), "view");
      this.router().getRoute("requisition").attachPatternMatched(this._show, this);
    },

    _show: function (event) {
      var id = event.getParameter("arguments").id;
      this.getView().bindElement({
        path: "/Requisitions(" + id + ")",
        model: "request",
        parameters: { $expand: "store,assignedTo" },
        events: { dataReceived: this._statusChanged.bind(this), change: this._statusChanged.bind(this) }
      });
      this.byId("productSelect").setSelectedKey(null);
      this.byId("addQuantity").setValue(1);
    },

    /** A changed quantity is saved straight away; once the server has it, the totals are read again. */
    onQuantity: function () {
      this.model("request").submitBatch("$auto").then(this._refreshTotal.bind(this)).catch(this.showError.bind(this));
    },

    _context: function () { return this.getView().getBindingContext("request"); },

    _statusChanged: function () {
      var context = this._context();
      var view = this.getView().getModel("view");
      if (!context) return;
      context.requestProperty("status").then(function (status) { view.setProperty("/editable", status === "Draft"); });
    },

    _refreshTotal: function () {
      var context = this._context();
      if (context) context.requestSideEffects(["total", "items"]).catch(this.showError.bind(this));
    },

    onBack: function () { this.router().navTo("requisitions"); },

    onAddLine: function () {
      var product = this.byId("productSelect").getSelectedKey();
      var quantity = this.byId("addQuantity").getValue();
      if (!product) { MessageBox.information("Pick a product first."); return; }
      var created = this.byId("lines").getBinding("items").create({ product_ID: product, quantity: Number(quantity) });
      created.created().then(this._refreshTotal.bind(this)).catch(this.showError.bind(this));
      this.byId("productSelect").setSelectedKey(null);
      this.byId("addQuantity").setValue(1);
    },

    onRemoveLine: function (event) {
      event.getSource().getBindingContext("request").delete().then(this._refreshTotal.bind(this)).catch(this.showError.bind(this));
    },

    onSubmit: function () {
      var context = this._context();
      var action = this.model("request").bindContext("RequestService.submit(...)", context);
      var toast = this.toast.bind(this);
      action.invoke().then(function () {
        // The action returns the requisition, including who it was routed to.
        var routed = action.getBoundContext().getProperty("assignedTo_ID");
        toast(routed ? "Sent to " + formatter.person(routed) + " for approval" : "Sent for approval");
        return context.refresh();
      }).catch(this.showError.bind(this));
    },

    onRevise: function () {
      var context = this._context();
      var action = this.model("request").bindContext("RequestService.revise(...)", context);
      var toast = this.toast.bind(this);
      action.invoke().then(function () {
        toast("Back to draft: change it and submit again");
        return context.refresh();
      }).catch(this.showError.bind(this));
    },

    onDelete: function () {
      var context = this._context();
      var router = this.router();
      MessageBox.confirm("Delete this draft requisition?", {
        actions: ["Delete", MessageBox.Action.CANCEL],
        emphasizedAction: "Delete",
        onClose: function (choice) {
          if (choice !== "Delete") return;
          context.delete("$direct").then(function () { router.navTo("requisitions", {}, true); });
        }
      });
    }
  });
});
