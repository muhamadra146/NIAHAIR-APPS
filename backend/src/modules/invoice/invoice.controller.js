const { success, created } = require("../../common/responses/apiResponse");
const { resolveListBranchId } = require("../../common/utils/branchAccess");
const {
  listInvoices,
  getInvoiceDetail,
  createInvoice,
  updateInvoice,
  applyDepositToInvoice,
  cancelInvoice,
  deleteInvoice,
  setupTreatmentSession,
  getDailyAssignment,
  getCommissionGenerateList,
  skipCommission,
  resetCommissionSkip,
  getJobAssignmentInvoices,
  submitJobAssignments,
  getCommissionWorksheet,
  finalizeCommissionFromCalculator,
} = require("./invoice.service");
const { generateCommission } = require("../commission/commission.service");
// HPP bahan baku hanya dikirim ke OWNER / SUPER_ADMIN / FINANCE (FIN-043)
const { hideMaterialCost, hideMaterialCostInList } = require("./invoice.materialCost");

const getAllController = async (req, res, next) => {
  try {
    const branchId = await resolveListBranchId(req);
    const result = await listInvoices({ ...req.query, branchId });
    return success(res, hideMaterialCostInList(result, req.user), "Invoices fetched");
  } catch (err) {
    next(err);
  }
};

const getByIdController = async (req, res, next) => {
  try {
    const result = await getInvoiceDetail(req.params.id);
    return success(res, hideMaterialCost(result, req.user), "Invoice fetched");
  } catch (err) {
    next(err);
  }
};

const createController = async (req, res, next) => {
  try {
    const result = await createInvoice(req.body, req.user.id, req.branchId, req.user.employeeId ?? null);
    return created(res, hideMaterialCost(result, req.user), "Invoice created");
  } catch (err) {
    next(err);
  }
};

const updateController = async (req, res, next) => {
  try {
    const result = await updateInvoice(req.params.id, req.body, req.user.id);
    return success(res, hideMaterialCost(result, req.user), "Invoice updated");
  } catch (err) {
    next(err);
  }
};

const cancelController = async (req, res, next) => {
  try {
    const result = await cancelInvoice(req.params.id, req.user.id);
    return success(res, hideMaterialCost(result, req.user), "Invoice cancelled");
  } catch (err) {
    next(err);
  }
};

const applyDepositController = async (req, res, next) => {
  try {
    const result = await applyDepositToInvoice(req.params.invoiceId, req.body, req.user.id);
    return success(res, hideMaterialCost(result, req.user), "Deposit applied to invoice");
  } catch (err) {
    next(err);
  }
};

const setupTreatmentController = async (req, res, next) => {
  try {
    const result = await setupTreatmentSession(req.params.id);
    return success(res, result, "Treatment session ready");
  } catch (err) {
    next(err);
  }
};

const deleteController = async (req, res, next) => {
  try {
    await deleteInvoice(req.params.id, req.user.id, req.ip);
    return success(res, null, "Invoice berhasil dihapus");
  } catch (err) {
    next(err);
  }
};

const generateCommissionController = async (req, res, next) => {
  try {
    const result = await generateCommission(req.params.id);
    return success(res, result, `${result.created} commission(s) generated`);
  } catch (err) {
    next(err);
  }
};

const dailyAssignmentController = async (req, res, next) => {
  try {
    const branchId = await resolveListBranchId(req);
    const result = await getDailyAssignment({ date: req.query.date, branchId });
    return success(res, result, "Daily assignment fetched");
  } catch (err) {
    next(err);
  }
};

const commissionGenerateListController = async (req, res, next) => {
  try {
    const result = await getCommissionGenerateList(req.query);
    return success(res, result, "Commission generate list fetched");
  } catch (err) {
    next(err);
  }
};

const skipCommissionController = async (req, res, next) => {
  try {
    const result = await skipCommission(req.params.id);
    return success(res, result, "Invoice ditandai tidak ada komisi");
  } catch (err) {
    next(err);
  }
};

const resetCommissionSkipController = async (req, res, next) => {
  try {
    const result = await resetCommissionSkip(req.params.id);
    return success(res, result, "Status skip komisi berhasil direset");
  } catch (err) {
    next(err);
  }
};

module.exports = {
  getAllController,
  getByIdController,
  createController,
  updateController,
  applyDepositController,
  cancelController,
  deleteController,
  setupTreatmentController,
  generateCommissionController,
  dailyAssignmentController,
  commissionGenerateListController,
  skipCommissionController,
  resetCommissionSkipController,
  jobAssignmentsController,
  submitJobAssignmentsController,
  commissionWorksheetController,
  calculateCommissionController,
  finalizeCommissionController,
};

async function jobAssignmentsController(req, res, next) {
  try {
    const { startDate, endDate } = req.query;
    const branchId = await resolveListBranchId(req);
    const result = await getJobAssignmentInvoices({ branchId, startDate, endDate });
    return success(res, result, "Job assignment invoices fetched");
  } catch (err) {
    next(err);
  }
}

async function submitJobAssignmentsController(req, res, next) {
  try {
    const { sessions } = req.body;
    if (!sessions || !Array.isArray(sessions)) {
      return next(new (require("../../common/errors/AppError"))("sessions wajib diisi", 400));
    }
    const result = await submitJobAssignments(req.params.id, sessions);
    return success(res, result, "Job assignment berhasil disimpan. Lanjutkan ke kalkulator komisi.");
  } catch (err) {
    next(err);
  }
}

async function commissionWorksheetController(req, res, next) {
  try {
    const result = await getCommissionWorksheet(req.params.id);
    return success(res, result, "Commission worksheet fetched");
  } catch (err) {
    next(err);
  }
}

// Preview kalkulasi dengan koreksi qty (tidak menyimpan apa pun)
async function calculateCommissionController(req, res, next) {
  try {
    const result = await getCommissionWorksheet(req.params.id, { qtyOverrides: req.body.qtyOverrides });
    return success(res, result, "Commission calculated");
  } catch (err) {
    next(err);
  }
}

async function finalizeCommissionController(req, res, next) {
  try {
    const { qtyOverrides, amountOverrides } = req.body;
    const result = await finalizeCommissionFromCalculator(
      req.params.id,
      { qtyOverrides, amountOverrides },
      { userId: req.user.id, roleCode: req.user.roleCode },
    );
    return success(res, result, `${result.created} komisi berhasil disimpan`);
  } catch (err) {
    next(err);
  }
}
