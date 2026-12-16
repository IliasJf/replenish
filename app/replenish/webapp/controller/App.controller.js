sap.ui.define([
  "replenish/app/controller/BaseController",
  "sap/m/ActionSheet",
  "sap/m/Button",
  "replenish/app/model/session"
], function (BaseController, ActionSheet, Button, session) {
  "use strict";

  return BaseController.extend("replenish.app.controller.App", {
    onHome: function () { this.router().navTo("home"); },

    /** Demo user switch: the people a real company would sign in through SAP BTP. */
    onAvatar: function (event) {
      var component = this.getOwnerComponent();
      if (!component.demo) return;                 // real sign-in: nobody to switch to
      var router = this.router();
      if (!this._sheet) {
        this._sheet = new ActionSheet({ title: "Sign in as", placement: "Bottom" });
        session.users().forEach(function (user) {
          this._sheet.addButton(new Button({
            text: user.name + " · " + user.role,
            icon: "sap-icon://person-placeholder",
            press: function () { component.signIn(user.username); router.navTo("home"); }
          }));
        }, this);
        this.getView().addDependent(this._sheet);
      }
      this._sheet.openBy(event.getParameter("avatar") || event.getSource());
    }
  });
});
