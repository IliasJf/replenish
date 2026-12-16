sap.ui.define(["replenish/app/controller/BaseController"], function (BaseController) {
  "use strict";

  return BaseController.extend("replenish.app.controller.LowStock", {
    onInit: function () {
      this.router().getRoute("lowStock").attachPatternMatched(function () {
        this.byId("stock").getBinding("items").refresh();
      }, this);
    },
    onBack: function () { this.router().navTo("home"); },
    onFromLowStock: function () {
      var router = this.router();
      var action = this.model("request").bindContext("/createFromLowStock(...)");
      action.invoke().then(function () {
        return action.getBoundContext().requestObject("ID");
      }).then(function (id) { router.navTo("requisition", { id: id }); }).catch(this.showError.bind(this));
    }
  });
});
