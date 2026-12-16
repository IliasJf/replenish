using { replenish as db } from '../db/schema';

/**
 * For approvers: the inbox of submitted requisitions across all stores, and the decisions.
 * Each approver has a spending limit ($user.limit) and can never approve their own request.
 */
@path: 'approval'
@requires: 'Approver'
service ApprovalService {

  @readonly
  entity Requisitions as projection on db.Requisitions
    where status <> 'Draft'
    actions {
      action approve() returns Requisitions;
      action reject(reason : String(500) not null) returns Requisitions;
      /** Hand it to another approver, with an optional note. */
      action forward(to : String(60) not null, note : String(500)) returns Requisitions;
      /** The store's monthly budget, what is already committed this month, and what would be left. */
      function budgetCheck() returns {
        budget         : Decimal(12, 2);
        committed      : Decimal(12, 2);
        thisRequest    : Decimal(12, 2);
        remainingAfter : Decimal(12, 2);
        overBudget     : Boolean;
      };
    };

  @readonly entity RequisitionItems   as projection on db.RequisitionItems;
  @readonly entity RequisitionHistory as projection on db.RequisitionHistory;
  @readonly entity Approvers          as projection on db.Approvers;
  @readonly entity Products           as projection on db.Products;
  @readonly entity Stores             as projection on db.Stores;
  @readonly entity Suppliers          as projection on db.Suppliers;
  @readonly entity PurchaseOrders     as projection on db.PurchaseOrders;
  @readonly entity PurchaseOrderItems as projection on db.PurchaseOrderItems;

  /** Numbers for the inbox tile: how many wait, and how much money they add up to. */
  function inboxSummary() returns {
    waiting      : Integer;
    waitingTotal : Decimal(12, 2);
    myLimit      : Decimal(12, 2);
    me           : String;
    mine         : Integer;          // waiting and assigned to me
  };
}
