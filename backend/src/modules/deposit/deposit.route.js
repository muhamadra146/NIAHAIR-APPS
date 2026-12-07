const { Router }   = require("express");
const authenticate  = require("../../middlewares/auth.middleware");
const authorize     = require("../../middlewares/role.middleware");
const validate      = require("../../middlewares/validate.middleware");
const requireBranch = require("../../middlewares/branch.middleware");
const { ROLES }    = require("../../common/constants/role.constant");
const { requireRecordBranch, recordBranchLoader } = require("../../common/utils/branchAccess");
const { createDepositSchema, updateDepositSchema, linkAppointmentSchema, refundDepositSchema } = require("./deposit.validation");
const {
  getAllController,
  getByIdController,
  createController,
  updateController,
  deleteController,
  refundController,
  cancelController,
  linkAppointmentController,
  summaryController,
  resyncController,
  previewOpeningController,
  pullOpeningController,
} = require("./deposit.controller");

// mergeParams: true — inherits :appointmentId when mounted at
// app.use("/appointments/:appointmentId/deposits", router)
const router = Router({ mergeParams: true });

// Isolasi cabang (Model B): peran terkunci-cabang hanya DP di cabangnya.
const depositBranch = requireRecordBranch(recordBranchLoader("deposit"));

// Hak akses mengikuti menu (sidebarNav): Deposit = POS + OFFICE/FINANCE (lihat saja).
// STAFF_OPERASIONAL ikut baca karena tab DP di Detail Booking (dibuka dari Booking Harian).
// INVENTORY tidak punya menu/layar yang memakai deposit.
const READ_ROLES    = [ROLES.SUPER_ADMIN, ROLES.OWNER, ROLES.MANAGER, ROLES.CASHIER, ROLES.OFFICE, ROLES.FINANCE, ROLES.STAFF_OPERASIONAL];
const SUMMARY_ROLES = [ROLES.SUPER_ADMIN, ROLES.OWNER, ROLES.MANAGER, ROLES.CASHIER, ROLES.OFFICE, ROLES.FINANCE];
// Tulis: POS saja — OFFICE & FINANCE view-only (FIN-012)
const WRITE_ROLES   = [ROLES.SUPER_ADMIN, ROLES.OWNER, ROLES.MANAGER, ROLES.CASHIER];

router.get("/",        authenticate, authorize(...READ_ROLES),    getAllController);
router.get("/summary", authenticate, authorize(...SUMMARY_ROLES), summaryController);
// Tarik Saldo DP dari Accurate (FIN-041) — Super Admin & Owner (seperti tombol Sync master, EMP-035).
// Dideklarasikan sebelum /:id agar tidak tertangkap sebagai id.
router.get("/opening-balance/preview", authenticate, authorize(ROLES.SUPER_ADMIN, ROLES.OWNER), previewOpeningController);
router.post("/opening-balance",        authenticate, authorize(ROLES.SUPER_ADMIN, ROLES.OWNER), pullOpeningController);
router.get("/:id",     authenticate, authorize(...READ_ROLES),    depositBranch, getByIdController);

router.post("/:id/resync", authenticate, authorize(ROLES.SUPER_ADMIN, ROLES.OWNER, ROLES.MANAGER), depositBranch, resyncController);

router.post(
  "/",
  authenticate,
  requireBranch,
  authorize(...WRITE_ROLES),
  validate(createDepositSchema),
  createController
);

router.patch(
  "/:id",
  authenticate,
  authorize(ROLES.SUPER_ADMIN, ROLES.OWNER, ROLES.MANAGER),
  depositBranch,
  validate(updateDepositSchema),
  updateController
);

router.delete(
  "/:id",
  authenticate,
  authorize(ROLES.SUPER_ADMIN, ROLES.OWNER, ROLES.MANAGER),
  depositBranch,
  deleteController
);

router.patch(
  "/:id/link-appointment",
  authenticate,
  authorize(ROLES.SUPER_ADMIN, ROLES.OWNER, ROLES.MANAGER, ROLES.CASHIER),
  depositBranch,
  validate(linkAppointmentSchema),
  linkAppointmentController
);

router.patch(
  "/:id/refund",
  authenticate,
  authorize(ROLES.SUPER_ADMIN, ROLES.OWNER, ROLES.MANAGER, ROLES.CASHIER),
  depositBranch,
  validate(refundDepositSchema),
  refundController
);

router.patch(
  "/:id/cancel",
  authenticate,
  authorize(ROLES.SUPER_ADMIN, ROLES.OWNER, ROLES.MANAGER, ROLES.CASHIER),
  depositBranch,
  validate(refundDepositSchema),
  cancelController
);

module.exports = router;
