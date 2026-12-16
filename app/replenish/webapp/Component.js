sap.ui.define([
  "sap/ui/core/UIComponent",
  "sap/ui/model/json/JSONModel",
  "replenish/app/model/session"
], function (UIComponent, JSONModel, session) {
  "use strict";

  return UIComponent.extend("replenish.app.Component", {
    metadata: { manifest: "json", interfaces: ["sap.ui.core.IAsyncContentCreation"] },

    init: function () {
      UIComponent.prototype.init.apply(this, arguments);
      this.setModel(new JSONModel({}), "session");
      this.signIn(session.remembered());
      this.getRouter().initialize();
    },

    /**
     * Demo sign-in. The back end uses CAP's mocked users, so the app sends their basic-auth
     * header. On SAP BTP the approuter and XSUAA sign people in instead, and no header is sent.
     */
    signIn: function (username) {
      var user = session.find(username);
      session.remember(user.username);
      this.getModel("session").setData(user);
      ["request", "approval"].forEach(function (name) {
        var model = this.getModel(name);
        model.changeHttpHeaders({ Authorization: "Basic " + btoa(user.username + ":demo") });
        // Read again only what this person may see; the other service would answer 403.
        if ((name === "request" && user.isRequester) || (name === "approval" && user.isApprover)) model.refresh();
      }, this);
      this.getEventBus().publish("session", "changed");
    }
  });
});
