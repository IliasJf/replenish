sap.ui.define(["replenish/app/model/session"], function (session) {
  "use strict";

  var euros = new Intl.NumberFormat("en-IE", { style: "currency", currency: "EUR" });
  var dateTime = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

  var api = {
    money: function (value) { return value === null || value === undefined ? "" : euros.format(Number(value)); },
    requisition: function (number) { return number ? "REQ-" + number : ""; },
    order: function (number) { return number ? "PO-" + number : ""; },
    when: function (value) { return value ? dateTime.format(new Date(value)) : ""; },
    statusState: function (status) {
      return { Draft: "Information", Submitted: "Warning", Approved: "Success", Rejected: "Error" }[status] || "None";
    },
    statusIcon: function (status) {
      return { Draft: "sap-icon://edit", Submitted: "sap-icon://pending", Approved: "sap-icon://accept", Rejected: "sap-icon://decline" }[status] || "";
    },
    person: function (username) {
      var user = session.users().find(function (u) { return u.username === username; });
      return user ? user.name : (username || "");
    },
    requester: function (username, store) {
      var user = session.users().find(function (u) { return u.username === username; });
      return (user ? user.name : (username || "")) + (store ? ", " + store : "");
    },
    approvedBy: function (username, target) {
      return "Approved by " + api.person(username) + ". " + target;
    },
    rejectedBy: function (username, reason) {
      return "Rejected by " + api.person(username) + ": " + (reason || "");
    },
    isDraft: function (status) { return status === "Draft"; },
    isSubmitted: function (status) { return status === "Submitted"; },
    stockState: function (below) { return below ? "Error" : "Success"; }
  };

  return api;
});
