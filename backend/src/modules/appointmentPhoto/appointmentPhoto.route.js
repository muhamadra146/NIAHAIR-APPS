const { Router }    = require("express");
const authenticate  = require("../../middlewares/auth.middleware");
const upload        = require("../../middlewares/upload.middleware");
const authorize     = require("../../middlewares/role.middleware");
const { ROLES }     = require("../../common/constants/role.constant");
const { requireRecordBranch, recordBranchLoader } = require("../../common/utils/branchAccess");
const { listController, uploadController, deleteController } = require("./appointmentPhoto.controller");

const router = Router({ mergeParams: true });

// Isolasi cabang (Model B): foto mengikuti cabang booking induknya.
const apptBranch  = requireRecordBranch(recordBranchLoader("appointment"), "appointmentId");
const photoBranch = requireRecordBranch(recordBranchLoader("appointmentPhoto", "appointment"), "photoId");

// Unggah/hapus foto — peran yang boleh membuat booking (foto ikut diunggah saat buat booking) (G1-11)
// OFFICE & STAFF_OPERASIONAL view-only di menu Booking / Booking Harian
const WRITE_ROLES = [ROLES.SUPER_ADMIN, ROLES.OWNER, ROLES.MANAGER, ROLES.CASHIER];
// Baca — sama dengan GET /appointments (INVENTORY tidak punya menu booking)
const READ_ROLES  = [...WRITE_ROLES, ROLES.STAFF_OPERASIONAL, ROLES.OFFICE, ROLES.FINANCE];

router.get("/",              authenticate, authorize(...READ_ROLES), apptBranch, listController);
router.post("/",             authenticate, authorize(...WRITE_ROLES), apptBranch, upload.single("photo"), uploadController);
router.delete("/:photoId",   authenticate, authorize(...WRITE_ROLES), photoBranch, deleteController);

module.exports = router;
