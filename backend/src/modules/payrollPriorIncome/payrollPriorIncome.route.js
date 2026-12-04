// Gaji Sebelum Aplikasi (PAY-041) — sama dengan menu Payroll: Super Admin, Owner, Finance
const { Router }   = require("express");
const authenticate = require("../../middlewares/auth.middleware");
const authorize    = require("../../middlewares/role.middleware");
const validate     = require("../../middlewares/validate.middleware");
const { ROLES }    = require("../../common/constants/role.constant");
const { createPriorIncomeSchema, updatePriorIncomeSchema, importPriorIncomeEnvelopeSchema } = require("./payrollPriorIncome.validation");
const { listController, createController, updateController, removeController, importController } = require("./payrollPriorIncome.controller");

const router = Router();
const PAYROLL_ROLES = [ROLES.SUPER_ADMIN, ROLES.OWNER, ROLES.FINANCE];

router.get("/",        authenticate, authorize(...PAYROLL_ROLES), listController);
router.post("/",       authenticate, authorize(...PAYROLL_ROLES), validate(createPriorIncomeSchema), createController);
router.post("/import", authenticate, authorize(...PAYROLL_ROLES), validate(importPriorIncomeEnvelopeSchema), importController);
router.put("/:id",     authenticate, authorize(...PAYROLL_ROLES), validate(updatePriorIncomeSchema), updateController);
router.delete("/:id",  authenticate, authorize(...PAYROLL_ROLES), removeController);

module.exports = router;
