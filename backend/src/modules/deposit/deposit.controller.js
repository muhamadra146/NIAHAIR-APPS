const { success, created } = require("../../common/responses/apiResponse");
const { resolveListBranchId, assertRecordBranch, recordBranchLoader } = require("../../common/utils/branchAccess");
const loadAppointmentBranch = recordBranchLoader("appointment");
const {
  listDeposits,
  getDepositById,
  createDeposit,
  editDeposit,
  deleteDeposit,
  refundDeposit,
  cancelDeposit,
  linkAppointmentToDeposit,
  getDepositSummary,
  resyncDeposit,
} = require("./deposit.service");
const { previewOpeningDeposits, pullOpeningDeposits } = require("./deposit.opening.service");

const getAllController = async (req, res, next) => {
  try {
    // Isolasi cabang: daftar bersarang lewat cabang booking induk; daftar utama memakai
    // ?branchId atau cabang aktif (peran terkunci).
    let branchId = req.query.branchId;
    if (req.params.appointmentId) {
      await assertRecordBranch(req.user, loadAppointmentBranch, req.params.appointmentId);
    } else {
      branchId = await resolveListBranchId(req);
    }
    // Route param wins over query (nested route /appointments/:appointmentId/deposits — G1-12)
    const result = await listDeposits({
      ...req.query,
      branchId,
      ...(req.params.appointmentId && { appointmentId: req.params.appointmentId }),
    });
    return success(res, result, "Deposits fetched");
  } catch (err) {
    next(err);
  }
};

const getByIdController = async (req, res, next) => {
  try {
    const result = await getDepositById(req.params.id);
    return success(res, result, "Deposit fetched");
  } catch (err) {
    next(err);
  }
};

const createController = async (req, res, next) => {
  try {
    // Route param wins over body for appointmentId (nested route pattern)
    const result = await createDeposit({
      ...req.body,
      appointmentId:       req.params.appointmentId ?? req.body.appointmentId ?? null,
      branchId:            req.branchId,
      createdByEmployeeId: req.user.employeeId ?? null,
    });
    return created(res, result, "Deposit created");
  } catch (err) {
    next(err);
  }
};

const updateController = async (req, res, next) => {
  try {
    const result = await editDeposit(req.params.id, req.body);
    return success(res, result, "Deposit updated");
  } catch (err) {
    next(err);
  }
};

const deleteController = async (req, res, next) => {
  try {
    const result = await deleteDeposit(req.params.id, req.user.id, req.ip);
    return success(res, result, "Deposit deleted");
  } catch (err) {
    next(err);
  }
};

const refundController = async (req, res, next) => {
  try {
    const result = await refundDeposit(req.params.id, req.body);
    return success(res, result, "Deposit refunded");
  } catch (err) {
    next(err);
  }
};

const cancelController = async (req, res, next) => {
  try {
    const result = await cancelDeposit(req.params.id, req.body);
    return success(res, result, "Deposit cancelled");
  } catch (err) {
    next(err);
  }
};

const linkAppointmentController = async (req, res, next) => {
  try {
    const result = await linkAppointmentToDeposit(req.params.id, req.body.appointmentId);
    return success(res, result, "Appointment linked to deposit");
  } catch (err) {
    next(err);
  }
};

const summaryController = async (req, res, next) => {
  try {
    const branchId = await resolveListBranchId(req);
    const result = await getDepositSummary({ ...req.query, branchId });
    return success(res, result, "Deposit summary fetched");
  } catch (err) { next(err); }
};

const resyncController = async (req, res, next) => {
  try {
    const result = await resyncDeposit(req.params.id);
    return success(res, result, "Deposit resync triggered");
  } catch (err) { next(err); }
};

// Tarik Saldo DP dari Accurate (FIN-041): pratinjau hanya membaca, tarik menyimpan
const previewOpeningController = async (req, res, next) => {
  try {
    const result = await previewOpeningDeposits();
    return success(res, result, "Pratinjau saldo DP dari Accurate");
  } catch (err) { next(err); }
};

const pullOpeningController = async (req, res, next) => {
  try {
    const result = await pullOpeningDeposits(req.user);
    return success(res, result, `${result.pulledCount} saldo DP berhasil ditarik dari Accurate`);
  } catch (err) { next(err); }
};

module.exports = {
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
};
