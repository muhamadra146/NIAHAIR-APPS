const { Router }      = require("express");
const authenticate    = require("../../middlewares/auth.middleware");
const authorize       = require("../../middlewares/role.middleware");
const validate        = require("../../middlewares/validate.middleware");
const uploadDeposit   = require("../../middlewares/depositUpload.middleware");
const { ROLES }       = require("../../common/constants/role.constant");
const { requireRecordBranch, recordBranchLoader } = require("../../common/utils/branchAccess");
const { createDepositPaymentSchema } = require("./depositPayment.validation");
const {
  getAllController,
  getByDepositController,
  getByIdController,
  createController,
  deleteController,
  summaryController,
  resyncController,
} = require("./depositPayment.controller");

// mergeParams: true — inherits :depositId when mounted at
// app.use("/deposits/:depositId/payments", router)
const router = Router({ mergeParams: true });

// Isolasi cabang (Model B): pembayaran deposit mengikuti cabang deposit induknya.
const dpBranch = requireRecordBranch(recordBranchLoader("depositPayment", "deposit"), "id");

// Baca: role yang punya menu Pembayaran Deposit (POS + OFFICE/FINANCE lihat saja). INVENTORY tidak.
const READ_ROLES  = [ROLES.SUPER_ADMIN, ROLES.OWNER, ROLES.MANAGER, ROLES.CASHIER, ROLES.OFFICE, ROLES.FINANCE];

router.get("/",        authenticate, authorize(...READ_ROLES), getAllController);
router.get("/summary", authenticate, authorize(...READ_ROLES), summaryController);
router.get("/:id",     authenticate, authorize(...READ_ROLES), dpBranch, getByIdController);

router.post("/:id/resync", authenticate, authorize(ROLES.SUPER_ADMIN, ROLES.OWNER, ROLES.MANAGER), dpBranch, resyncController);

router.delete(
  "/:id",
  authenticate,
  authorize(ROLES.SUPER_ADMIN, ROLES.OWNER, ROLES.MANAGER),
  dpBranch,
  deleteController
);

router.post(
  "/",
  authenticate,
  authorize(ROLES.SUPER_ADMIN, ROLES.OWNER, ROLES.MANAGER, ROLES.CASHIER),
  uploadDeposit.single("transferProof"), // multer sebelum validate agar FormData ter-parse
  validate(createDepositPaymentSchema),
  createController
);

module.exports = router;
