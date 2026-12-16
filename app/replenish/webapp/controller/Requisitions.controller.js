sap.ui.define(["replenish/app/controller/BaseController"], function (BaseController) {
  "use strict";

  return BaseController.extend("replenish.app.controller.Requisitions", {
    onInit: function () {
      this.router().getRoute("requisitions").attachPatternMatched(function () {
        this.byId("table").getBinding("items").refresh();
      }, this);
    },
    onBack: function () { this.router().navTo("home"); },
    onOpen: function (event) {
      var id = event.getSource().getBindingContext("request").getProperty("ID");
      this.router().navTo("requisition", { id: id });
    },
    onNew: function () {
      var router = this.router();
      var context = this.byId("table").getBinding("items").create({ note: "" });
      context.created().then(function () {
        router.navTo("requisition", { id: context.getProperty("ID") });
      }).catch(this.showError.bind(this));
    },
    onFromLowStock: function () {
      var router = this.router();
      var action = this.model("request").bindContext("/createFromLowStock(...)");
      action.invoke().then(function () {
        return action.getBoundContext().requestObject("ID");
      }).then(function (id) { router.navTo("requisition", { id: id }); }).catch(this.showError.bind(this));
    }
  });
});
