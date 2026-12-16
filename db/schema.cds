namespace replenish;

using { cuid, managed, Currency } from '@sap/cds/common';

/** A store in the chain. Requisitions are raised per store. */
entity Stores {
  key ID            : String(3);
      name          : String(80) not null;
      city          : String(60);
      monthlyBudget : Decimal(12, 2) default 0;   // spending the store may commit per month
}

/** People who approve requisitions, and up to what amount. Routing picks the one whose limit fits. */
entity Approvers {
  key ID    : String(60);                          // the user's sign-in name
      name  : String(80) not null;
      limit : Decimal(12, 2) not null;
}

entity Suppliers {
  key ID    : String(4);
      name  : String(80) not null;
      email : String(120);
}

entity Products {
  key ID        : String(8);
      name      : String(80) not null;
      category  : String(40);
      unitPrice : Decimal(10, 2) not null;   // purchase price from the supplier
      supplier  : Association to Suppliers not null;
}

/** On-hand stock per store and product, with the point at which to reorder. */
entity StockLevels {
  key store        : Association to Stores;
  key product      : Association to Products;
      onHand       : Integer not null default 0;
      reorderPoint : Integer not null default 0;
      reorderQty   : Integer not null default 0;   // usual quantity to order
}

type HistoryAction : String enum {
  Created;
  Submitted;
  Forwarded;
  Approved;
  Rejected;
  Revised;
}

type RequisitionStatus : String enum {
  Draft;
  Submitted;
  Approved;
  Rejected;
}

/** A store's request for stock. Approval turns it into purchase orders, one per supplier. */
entity Requisitions : cuid, managed {
  number          : Integer;                       // human-friendly number, REQ-1001
  store           : Association to Stores not null;
  status          : RequisitionStatus default 'Draft';
  note            : String(500);
  neededBy        : Date;                          // when the goods must be in the store
  total           : Decimal(12, 2) default 0;      // always computed on the server
  currency        : Currency default 'EUR';
  submittedAt     : Timestamp;
  assignedTo      : Association to Approvers;      // whose inbox it is in
  duplicates      : String(500);                   // products already waiting in another requisition of this store
  decidedBy       : String(60);
  decidedAt       : Timestamp;
  rejectionReason : String(500);
  items           : Composition of many RequisitionItems on items.parent = $self;
  history         : Composition of many RequisitionHistory on history.parent = $self;
  orders          : Association to many PurchaseOrders on orders.requisition = $self;
}

/** Who did what, when, and why: the audit trail of a requisition. */
entity RequisitionHistory : cuid {
  parent : Association to Requisitions not null;
  at     : Timestamp @cds.on.insert: $now;
  actor  : String(60);                            // who did it
  action : HistoryAction not null;
  note   : String(500);
}

entity RequisitionItems : cuid {
  parent    : Association to Requisitions not null;
  product   : Association to Products not null;
  quantity  : Integer not null;
  unitPrice : Decimal(10, 2);                     // copied from the product when the line is saved
  lineTotal : Decimal(12, 2);
}

entity PurchaseOrders : cuid, managed {
  number      : Integer;                          // PO-5001
  requisition : Association to Requisitions not null;
  supplier    : Association to Suppliers not null;
  store       : Association to Stores not null;
  total       : Decimal(12, 2);
  items       : Composition of many PurchaseOrderItems on items.parent = $self;
}

entity PurchaseOrderItems : cuid {
  parent    : Association to PurchaseOrders not null;
  product   : Association to Products not null;
  quantity  : Integer not null;
  unitPrice : Decimal(10, 2);
  lineTotal : Decimal(12, 2);
}
