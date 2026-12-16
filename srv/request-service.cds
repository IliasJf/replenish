using { replenish as db } from '../db/schema';

/**
 * For store managers: raise requisitions for their own store, add lines, submit them,
 * and start from the products that have fallen below their reorder point.
 */
@path: 'request'
@requires: 'Requester'
service RequestService {

  @restrict: [{ grant: '*', where: 'store_ID = $user.store' }]
  entity Requisitions as projection on db.Requisitions actions {
    /** Send a draft for approval. It must have at least one line. It goes to the approver whose limit fits. */
    action submit() returns Requisitions;
    /** Take a rejected requisition back to draft, to change it and send it again. */
    action revise() returns Requisitions;
  };

  entity RequisitionItems as projection on db.RequisitionItems;
  @readonly entity RequisitionHistory as projection on db.RequisitionHistory;
  @readonly entity Approvers as projection on db.Approvers;

  @readonly entity Products  as projection on db.Products;
  @readonly entity Stores    as projection on db.Stores;
  @readonly entity Suppliers as projection on db.Suppliers;

  /** The user's store: what is on hand, and what is below its reorder point. */
  @readonly
  @restrict: [{ grant: 'READ', where: 'store_ID = $user.store' }]
  entity StockLevels as projection on db.StockLevels {
    *,
    product.name     as productName,
    product.category as category,
    product.unitPrice as unitPrice,
    onHand < reorderPoint as belowReorderPoint : Boolean
  };

  @readonly
  @restrict: [{ grant: 'READ', where: 'store_ID = $user.store' }]
  entity PurchaseOrders as projection on db.PurchaseOrders;

  /** A new draft requisition with every product that is below its reorder point, at its usual quantity. */
  action createFromLowStock() returns Requisitions;
}
