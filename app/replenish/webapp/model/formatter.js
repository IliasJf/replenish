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
    day: function (value) {
      return value ? new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short" }).format(new Date(value + "T00:00:00")) : "";
    },
    dayOrNone: function (value) { return value ? api.day(value) : "No date"; },
    /** How long a submitted requisition has been waiting: "today", "1 day", "4 days". */
    waiting: function (submittedAt) {
      if (!submittedAt) return "";
      var days = Math.floor((Date.now() - new Date(submittedAt).getTime()) / 86400000);
      return days <= 0 ? "today" : days === 1 ? "1 day" : days + " days";
    },
    waitingState: function (submittedAt) {
      if (!submittedAt) return "None";
      var days = (Date.now() - new Date(submittedAt).getTime()) / 86400000;
      return days >= 3 ? "Error" : days >= 1 ? "Warning" : "None";
    },
    neededState: function (neededBy, status) {
      if (!neededBy || status !== "Submitted") return "None";
      var today = new Date().toISOString().slice(0, 10);
      return neededBy <= today ? "Error" : "None";
    },
    historyIcon: function (action) {
      return { Created: "sap-icon://create", Submitted: "sap-icon://paper-plane", Forwarded: "sap-icon://forward", Approved: "sap-icon://accept",
        Rejected: "sap-icon://decline", Revised: "sap-icon://edit" }[action] || "sap-icon://history";
    },
    historyTitle: function (action, actor) { return (action || "") + " by " + api.person(actor); },
    isDraft: function (status) { return status === "Draft"; },
    isSubmitted: function (status) { return status === "Submitted"; },
    stockState: function (below) { return below ? "Error" : "Success"; }
  };

  return api;
});
