const { success, created } = require("../../common/responses/apiResponse");
const { resolveListBranchId, assertRecordBranch, recordBranchLoader } = require("../../common/utils/branchAccess");
const loadInvoiceBranch = recordBranchLoader("invoice");
const { listPayments, getPaymentById, createPayment, deletePayment, getPaymentSummary } = require("./payment.service");

const getAllController = async (req, res, next) => {
  try {
    // invoiceId from nested route param (mergeParams) takes precedence over query string
    const invoiceId = req.params.invoiceId ?? req.query.invoiceId;
    // Isolasi cabang: difilter invoice → lewat cabang invoice; daftar utama memakai
    // ?branchId atau cabang aktif (peran terkunci).
    let branchId = req.query.branchId;
    if (invoiceId) {
      await assertRecordBranch(req.user, loadInvoiceBranch, invoiceId);
    } else {
      branchId = await resolveListBranchId(req);
    }
    const result = await listPayments({ ...req.query, invoiceId, branchId });
    return success(res, result, "Payments fetched");
  } catch (err) {
    next(err);
  }
};

const getByIdController = async (req, res, next) => {
  try {
    const result = await getPaymentById(req.params.id);
    return success(res, result, "Payment fetched");
  } catch (err) {
    next(err);
  }
};

const createController = async (req, res, next) => {
  try {
    const result = await createPayment({
      invoiceId:           req.params.invoiceId,
      ...req.body,
      branchId:            req.branchId,
      createdByEmployeeId: req.user.employeeId ?? null,
    }, req.user.id);
    return created(res, result, "Payment created");
  } catch (err) {
    next(err);
  }
};

const deleteController = async (req, res, next) => {
  try {
    const result = await deletePayment(req.params.id, req.user.id, req.ip);
    return success(res, result, "Payment deleted");
  } catch (err) {
    next(err);
  }
};

const summaryController = async (req, res, next) => {
  try {
    const branchId = await resolveListBranchId(req);
    const result = await getPaymentSummary({ ...req.query, branchId });
    return success(res, result, "Payment summary fetched");
  } catch (err) {
    next(err);
  }
};

module.exports = { getAllController, getByIdController, createController, deleteController, summaryController };
