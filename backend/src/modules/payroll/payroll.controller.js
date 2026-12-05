const { success, created } = require("../../common/responses/apiResponse");
const svc = require("./payroll.service");
const pph21Svc = require("./payroll.pph21.service");
const coretaxSvc = require("./payroll.coretax.service");

const getAllController = async (req, res, next) => {
  try {
    const { page = 1, limit = 20, employeeId, branchId, status, yearMonth } = req.query;
    const result = await svc.getAll({ page: Number(page), limit: Number(limit), employeeId, branchId, status, yearMonth });
    return success(res, result, "Payrolls fetched");
  } catch (err) { next(err); }
};

const getByIdController = async (req, res, next) => {
  try {
    const result = await svc.getById(req.params.id);
    return success(res, result, "Payroll fetched");
  } catch (err) { next(err); }
};

const generateController = async (req, res, next) => {
  try {
    const result = await svc.generate(req.body, req.user.id);
    return created(res, result, "Payroll generated");
  } catch (err) { next(err); }
};

// Pratinjau periode + peringatan tumpang tindih/celah sebelum generate
const previewPeriodController = async (req, res, next) => {
  try {
    const result = await svc.previewPeriod(req.query);
    return success(res, result, "Payroll period preview");
  } catch (err) { next(err); }
};

const bulkGenerateController = async (req, res, next) => {
  try {
    const result = await svc.bulkGenerate(req.body, req.user.id);
    return created(res, result, "Bulk payroll generated");
  } catch (err) { next(err); }
};

const recalculateController = async (req, res, next) => {
  try {
    const result = await svc.recalculate(req.params.id, req.user.id);
    return success(res, result, "Payroll recalculated");
  } catch (err) { next(err); }
};

const submitController = async (req, res, next) => {
  try {
    const result = await svc.submitForApproval(req.params.id, req.user.id);
    return success(res, result, "Payroll submitted for approval");
  } catch (err) { next(err); }
};

const revertToDraftController = async (req, res, next) => {
  try {
    const result = await svc.revertToDraft(req.params.id);
    return success(res, result, "Payroll dikembalikan ke Draft");
  } catch (err) { next(err); }
};

const retrySyncController = async (req, res, next) => {
  try {
    const result = await svc.retryAccurateSync(req.params.id);
    return success(res, result, "Sinkronisasi jurnal dijadwalkan ulang");
  } catch (err) { next(err); }
};

const approveController = async (req, res, next) => {
  try {
    const result = await svc.approve(req.params.id, req.user.id);
    return success(res, result, "Payroll approved");
  } catch (err) { next(err); }
};

const markAsPaidController = async (req, res, next) => {
  try {
    const result = await svc.markAsPaid(req.params.id, req.user.id);
    return success(res, result, "Payroll marked as paid");
  } catch (err) { next(err); }
};

const updateNotesController = async (req, res, next) => {
  try {
    const result = await svc.updateNotes(req.params.id, req.body.notes);
    return success(res, result, "Notes updated");
  } catch (err) { next(err); }
};

const getMyController = async (req, res, next) => {
  try {
    const { page = 1, limit = 20, year } = req.query;
    const result = await svc.getMy({ employeeId: req.user.employeeId, page: Number(page), limit: Number(limit), year: year ? Number(year) : undefined });
    return success(res, result, "My payrolls fetched");
  } catch (err) { next(err); }
};

const getBpjsReportController = async (req, res, next) => {
  try {
    const result = await svc.getBpjsReport(req.query);
    return success(res, result, "BPJS report fetched");
  } catch (err) { next(err); }
};

const getIncomeRecapController = async (req, res, next) => {
  try {
    const result = await svc.getIncomeRecap(req.query);
    return success(res, result, "Income recap fetched");
  } catch (err) { next(err); }
};

// Item gaji manual (PAY-038) — respons = payroll terbaru setelah dihitung ulang
const addManualItemController = async (req, res, next) => {
  try {
    const result = await svc.addManualItem(req.params.id, req.body, req.user.id);
    return created(res, result, "Manual item added");
  } catch (err) { next(err); }
};

const updateManualItemController = async (req, res, next) => {
  try {
    const result = await svc.updateManualItem(req.params.id, req.params.itemId, req.body, req.user.id);
    return success(res, result, "Manual item updated");
  } catch (err) { next(err); }
};

const deleteManualItemController = async (req, res, next) => {
  try {
    const result = await svc.deleteManualItem(req.params.id, req.params.itemId, req.user.id);
    return success(res, result, "Manual item deleted");
  } catch (err) { next(err); }
};

// Koreksi komponen otomatis (PAY-040)
const setOverrideController = async (req, res, next) => {
  try {
    const result = await svc.setOverride(req.params.id, req.params.category, req.body, req.user.id);
    return success(res, result, "Komponen dikoreksi");
  } catch (err) { next(err); }
};

const removeOverrideController = async (req, res, next) => {
  try {
    const result = await svc.removeOverride(req.params.id, req.params.category, req.user.id);
    return success(res, result, "Komponen dikembalikan ke angka otomatis");
  } catch (err) { next(err); }
};

const getPph21MonthlyController = async (req, res, next) => {
  try {
    const result = await pph21Svc.getMonthlyReport(req.query);
    return success(res, result, "PPh 21 monthly report fetched");
  } catch (err) { next(err); }
};

const getPph21AnnualController = async (req, res, next) => {
  try {
    const result = await pph21Svc.getAnnualReport(req.query);
    return success(res, result, "PPh 21 annual report fetched");
  } catch (err) { next(err); }
};

// File XML impor bukti potong Coretax (BPMP / BP21 per masa, BPA1 per tahun)
const getPph21CoretaxXmlController = async (req, res, next) => {
  try {
    const result = await coretaxSvc.buildCoretaxXml(req.query);
    return success(res, result, "File XML Coretax dibuat");
  } catch (err) { next(err); }
};

const deleteController = async (req, res, next) => {
  try {
    const result = await svc.deletePayroll(req.params.id);
    return success(res, result, "Payroll dihapus");
  } catch (err) { next(err); }
};

module.exports = {
  getAllController, getByIdController, generateController, bulkGenerateController, previewPeriodController,
  recalculateController, submitController, revertToDraftController, approveController, markAsPaidController,
  retrySyncController, updateNotesController, getMyController, getBpjsReportController, getIncomeRecapController, getPph21MonthlyController, getPph21AnnualController, getPph21CoretaxXmlController, deleteController,
  addManualItemController, updateManualItemController, deleteManualItemController,
  setOverrideController, removeOverrideController,
};
