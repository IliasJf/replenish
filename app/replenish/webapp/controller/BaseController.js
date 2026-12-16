sap.ui.define([
  "sap/ui/core/mvc/Controller",
  "sap/m/MessageBox",
  "sap/m/MessageToast",
  "replenish/app/model/formatter"
], function (Controller, MessageBox, MessageToast, formatter) {
  "use strict";

  return Controller.extend("replenish.app.controller.BaseController", {
    formatter: formatter,

    router: function () { return this.getOwnerComponent().getRouter(); },
    model: function (name) { return this.getOwnerComponent().getModel(name); },
    session: function () { return this.model("session").getData(); },

    navBack: function () {
      // In-app history when there is one, otherwise up one level.
      if (window.history.length > 1 && document.referrer === "" && this._cameFromApp) {
        window.history.back();
      } else {
        this.router().navTo(this._parentRoute || "home", {}, true);
      }
    },

    /** Show what the server said, in its own words. */
    showError: function (error) {
      var message = (error && (error.error && error.error.message)) || (error && error.message) || String(error);
      MessageBox.error(message);
    },

    toast: function (text) { MessageToast.show(text); }
  });
});
