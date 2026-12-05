'use strict';

const { success, created } = require("../../common/responses/apiResponse");
const svc = require("./salesReturn.service");

const returnableController = async (req, res, next) => {
  try { return success(res, await svc.getReturnable(req.params.invoiceId), "OK"); }
  catch (err) { next(err); }
};

const listController = async (req, res, next) => {
  try { return success(res, await svc.listSalesReturns(req.query), "OK"); }
  catch (err) { next(err); }
};

const listByInvoiceController = async (req, res, next) => {
  try { return success(res, await svc.listByInvoice(req.params.invoiceId), "OK"); }
  catch (err) { next(err); }
};

const getController = async (req, res, next) => {
  try { return success(res, await svc.getSalesReturn(req.params.id), "OK"); }
  catch (err) { next(err); }
};

const createController = async (req, res, next) => {
  try { return created(res, await svc.createSalesReturn(req.params.invoiceId, req.body, req.user), "Retur penjualan berhasil dibuat"); }
  catch (err) { next(err); }
};

const retryController = async (req, res, next) => {
  try { return success(res, await svc.retrySalesReturn(req.params.id, req.user), "Retur penjualan berhasil dikirim"); }
  catch (err) { next(err); }
};

const cancelController = async (req, res, next) => {
  try { return success(res, await svc.cancelSalesReturn(req.params.id, req.body, req.user), "Retur penjualan dibatalkan"); }
  catch (err) { next(err); }
};

const commissionReviewListController = async (req, res, next) => {
  try { return success(res, await svc.listCommissionReview(req.query), "OK"); }
  catch (err) { next(err); }
};

const commissionReviewDoneController = async (req, res, next) => {
  try { return success(res, await svc.markCommissionReviewed(req.params.id, req.body, req.user), "Komisi retur ditandai sudah ditinjau"); }
  catch (err) { next(err); }
};

module.exports = {
  returnableController,
  listController,
  listByInvoiceController,
  getController,
  createController,
  retryController,
  cancelController,
  commissionReviewListController,
  commissionReviewDoneController,
};
