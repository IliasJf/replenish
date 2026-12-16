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
      var component = this;
      // Demo (CAP mocked users): pick a person from the top bar. Otherwise the real signed-in
      // user is used, and the tiles follow what the services allow them to open.
      fetch("demo.json").then(function (r) { return r.ok; }).catch(function () { return false; }).then(function (demo) {
        component.demo = demo;
        if (demo) component.signIn(session.remembered());
        else component.useRealUser();
        component.getRouter().initialize();
      });
    },

    useRealUser: function () {
      var model = this.getModel("session");
      model.setData({ name: "", initials: "", role: "", detail: "", isRequester: false, isApprover: false });
      var allowed = function (url) { return fetch(url, { credentials: "same-origin" }).then(function (r) { return r.ok; }).catch(function () { return false; }); };
      Promise.all([allowed("/odata/v4/request/$metadata"), allowed("/odata/v4/approval/$metadata")]).then(function (can) {
        model.setProperty("/isRequester", can[0]);
        model.setProperty("/isApprover", can[1]);
        model.setProperty("/role", can[1] ? "Approver" : "Store manager");
        this.getEventBus().publish("session", "changed");
      }.bind(this));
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
