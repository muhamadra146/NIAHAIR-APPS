const { success, created } = require("../../common/responses/apiResponse");
const svc = require("./payrollPriorIncome.service");

const listController = async (req, res, next) => {
  try {
    return success(res, await svc.list(req.query), "Gaji sebelum aplikasi fetched");
  } catch (err) { next(err); }
};

const createController = async (req, res, next) => {
  try {
    return created(res, await svc.create(req.body, req.user?.id), "Gaji sebelum aplikasi disimpan");
  } catch (err) { next(err); }
};

const updateController = async (req, res, next) => {
  try {
    return success(res, await svc.update(req.params.id, req.body), "Gaji sebelum aplikasi diperbarui");
  } catch (err) { next(err); }
};

const removeController = async (req, res, next) => {
  try {
    // data.warnings: langkah untuk slip aplikasi di masa yang sama (Hitung Ulang)
    return success(res, await svc.remove(req.params.id), "Gaji sebelum aplikasi dihapus");
  } catch (err) { next(err); }
};

const importController = async (req, res, next) => {
  try {
    const result = await svc.importRows(req.body.rows, req.user?.id);
    return created(res, result, `${result.count} data gaji sebelum aplikasi berhasil diimpor`);
  } catch (err) { next(err); }
};

module.exports = { listController, createController, updateController, removeController, importController };
