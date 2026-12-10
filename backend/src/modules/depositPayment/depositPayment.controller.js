const { success, created } = require("../../common/responses/apiResponse");
const { resolveListBranchId, assertRecordBranch, recordBranchLoader } = require("../../common/utils/branchAccess");
const loadDepositBranch = recordBranchLoader("deposit");
const {
  listDepositPayments,
  getDepositPaymentById,
  getPaymentsByDeposit,
  createDepositPayment,
  deleteDepositPayment,
  getDepositPaymentSummary,
  resyncDepositPayment,
} = require("./depositPayment.service");

const getAllController = async (req, res, next) => {
  try {
    const depositId = req.params.depositId ?? req.query.depositId;
    // Isolasi cabang: difilter deposit → lewat cabang deposit; daftar utama memakai
    // ?branchId atau cabang aktif (peran terkunci).
    let branchId = req.query.branchId;
    if (depositId) {
      await assertRecordBranch(req.user, loadDepositBranch, depositId);
    } else {
      branchId = await resolveListBranchId(req);
    }
    const result = await listDepositPayments({ ...req.query, depositId, branchId });
    return success(res, result, "Deposit payments fetched");
  } catch (err) {
    next(err);
  }
};

const getByDepositController = async (req, res, next) => {
  try {
    const result = await getPaymentsByDeposit(req.params.depositId);
    return success(res, result, "Deposit payments fetched");
  } catch (err) {
    next(err);
  }
};

const getByIdController = async (req, res, next) => {
  try {
    const result = await getDepositPaymentById(req.params.id);
    return success(res, result, "Deposit payment fetched");
  } catch (err) {
    next(err);
  }
};

const createController = async (req, res, next) => {
  try {
    const result = await createDepositPayment({
      depositId:             req.params.depositId,
      ...req.body,
      transferProofUrl:      req.file?.path     ?? null,
      transferProofPublicId: req.file?.filename ?? null,
    });
    return created(res, result, "Deposit payment created");
  } catch (err) {
    next(err);
  }
};

const deleteController = async (req, res, next) => {
  try {
    const result = await deleteDepositPayment(req.params.id);
    return success(res, result, "Deposit payment deleted");
  } catch (err) { next(err); }
};

const summaryController = async (req, res, next) => {
  try {
    let branchId = req.query.branchId;
    if (req.params.depositId) {
      await assertRecordBranch(req.user, loadDepositBranch, req.params.depositId);
    } else {
      branchId = await resolveListBranchId(req);
    }
    const result = await getDepositPaymentSummary({ ...req.query, branchId });
    return success(res, result, "Deposit payment summary fetched");
  } catch (err) { next(err); }
};

const resyncController = async (req, res, next) => {
  try {
    const result = await resyncDepositPayment(req.params.id);
    return success(res, result, "Deposit payment resync queued");
  } catch (err) { next(err); }
};

module.exports = { getAllController, getByDepositController, getByIdController, createController, deleteController, summaryController, resyncController };
