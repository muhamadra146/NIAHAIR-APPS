const logger = require('../../utils/logger');
const { StatusCodes } = require("http-status-codes");
const AppError = require("../../common/errors/AppError");
const { accurateRequest } = require("../accurate/accurate.client");
const { findById } = require("./item.repository");
const { mapItemToAccurate } = require("./item.push.mapper");
const { updateAfterPush } = require("./item.push.repository");

const ACCURATE_ITEM_SAVE = "/item/save.do";

// TODO: move to background sync job
const pushItemToAccurate = async (itemId) => {
  const item = await findById(itemId);
  if (!item) throw new AppError("Item tidak ditemukan", StatusCodes.NOT_FOUND);

  logger.info("START PUSH ITEM TO ACCURATE", item.id);

  // Item yang sudah ada di Accurate → save.do dengan id = perbarui (nama, kode, tipe, kategori, satuan)
  const isUpdate = Boolean(item.accurateItemId);
  const payload = mapItemToAccurate(item);
  logger.info("ACCURATE ITEM PAYLOAD", payload);

  let response;
  try {
    response = await accurateRequest(ACCURATE_ITEM_SAVE, {
      method: "POST",
      body: payload,
    });
    logger.info("ACCURATE ITEM RESPONSE", response);
  } catch (err) {
    logger.error("ACCURATE ITEM PUSH FAILED", { error: err, response });
    throw err;
  }

  if (!response.s) {
    const errMsg =
      typeof response.d === "string"
        ? response.d
        : response.message || "Accurate API rejected item push";
    logger.error("ACCURATE ITEM PUSH FAILED", { s: response.s, errMsg, full: response });
    throw new AppError(errMsg, StatusCodes.BAD_GATEWAY);
  }

  if (isUpdate) {
    return { alreadySynced: true, updated: true, accurateItemId: item.accurateItemId };
  }

  const accurateId = response.r?.id;
  const accurateItemNo = response.r?.no;
  if (!accurateId) {
    logger.error("ACCURATE ITEM PUSH FAILED", { reason: "no ID in response.r", response });
    throw new AppError("Accurate did not return item ID", StatusCodes.BAD_GATEWAY);
  }

  await updateAfterPush(itemId, {
    accurateItemId: parseInt(accurateId, 10),
    itemCode: accurateItemNo || null,
  });

  return { alreadySynced: false, accurateItemId: parseInt(accurateId, 10), itemCode: accurateItemNo };
};

module.exports = { pushItemToAccurate };
