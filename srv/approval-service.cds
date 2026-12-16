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
    };

  @readonly entity RequisitionItems   as projection on db.RequisitionItems;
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
  };
}
