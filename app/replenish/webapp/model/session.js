sap.ui.define([], function () {
  "use strict";

  // The demo users, matching cds.requires.auth.users in package.json.
  var USERS = [
    { username: "amina", name: "Amina Haddad", initials: "AH", role: "Store manager", detail: "Riverside store, Lyon", isRequester: true, isApprover: false },
    { username: "omar", name: "Omar Laine", initials: "OL", role: "Approver", detail: "Approves up to €5,000", isRequester: false, isApprover: true },
    { username: "sara", name: "Sara Kowalski", initials: "SK", role: "Regional manager", detail: "Approves up to €50,000", isRequester: false, isApprover: true }
  ];
  var KEY = "replenish.user";

  return {
    users: function () { return USERS; },
    find: function (username) {
      return Object.assign({}, USERS.find(function (u) { return u.username === username; }) || USERS[0]);
    },
    // Browser storage can be missing or blocked; the demo then simply starts as Amina.
    remembered: function () { try { return window.localStorage.getItem(KEY); } catch (e) { return null; } },
    remember: function (username) { try { window.localStorage.setItem(KEY, username); } catch (e) { /* not kept */ } }
  };
});
