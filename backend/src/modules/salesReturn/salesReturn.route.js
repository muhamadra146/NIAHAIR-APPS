'use strict';

const { Router }   = require("express");
const authenticate = require("../../middlewares/auth.middleware");
const authorize    = require("../../middlewares/role.middleware");
const validate     = require("../../middlewares/validate.middleware");
const { ROLES }    = require("../../common/constants/role.constant");
const { createSalesReturnSchema, cancelSalesReturnSchema, commissionReviewSchema } = require("./salesReturn.validation");
const ctrl = require("./salesReturn.controller");

const router = Router();

// Baca retur: sama dengan yang bisa membuka invoice (invoice.route INVOICE_READ_ROLES)
const READ_ROLES   = [
  ROLES.SUPER_ADMIN, ROLES.OWNER, ROLES.MANAGER, ROLES.CASHIER,
  ROLES.FINANCE, ROLES.OFFICE, ROLES.STAFF_OPERASIONAL,
];
// FIN-042 (keputusan owner 2026-12-05, 27e): retur = uang keluar → Super Admin, Owner, Manager (Kasir tidak)
const CREATE_ROLES = [ROLES.SUPER_ADMIN, ROLES.OWNER, ROLES.MANAGER];
const CANCEL_ROLES = [ROLES.SUPER_ADMIN, ROLES.OWNER];
// Tinjauan komisi retur (27f B): peran yang menghitung komisi (COM-010)
const COMMISSION_ROLES = [ROLES.SUPER_ADMIN, ROLES.OWNER, ROLES.FINANCE];

// Literal path sebelum /:id
router.get("/",                           authenticate, authorize(...READ_ROLES),   ctrl.listController);
router.get("/commission-review",         authenticate, authorize(...COMMISSION_ROLES), ctrl.commissionReviewListController);
router.get("/invoice/:invoiceId",         authenticate, authorize(...READ_ROLES),   ctrl.listByInvoiceController);
router.get("/invoice/:invoiceId/returnable", authenticate, authorize(...CREATE_ROLES), ctrl.returnableController);
router.post("/invoice/:invoiceId",        authenticate, authorize(...CREATE_ROLES), validate(createSalesReturnSchema), ctrl.createController);
router.get("/:id",                        authenticate, authorize(...READ_ROLES),   ctrl.getController);
router.post("/:id/retry",                 authenticate, authorize(...CREATE_ROLES), ctrl.retryController);
router.post("/:id/cancel",                authenticate, authorize(...CANCEL_ROLES), validate(cancelSalesReturnSchema), ctrl.cancelController);
router.post("/:id/commission-review",     authenticate, authorize(...COMMISSION_ROLES), validate(commissionReviewSchema), ctrl.commissionReviewDoneController);

module.exports = router;
