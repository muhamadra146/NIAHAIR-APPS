const prisma = require("../../config/prisma");

const findDepositForSync = (id) =>
  prisma.deposit.findUnique({
    where: { id },
    select: {
      id:                    true,
      status:                true,
      amount:                true,
      paidAt:                true,
      createdAt:             true,
      notes:                 true,
      accurateDepositId:     true,
      isOpeningBalance:      true,   // FIN-041: saldo awal dari Accurate — tidak pernah dikirim ulang
      branchId:              true,   // needed for Accurate branch assignment on update
      customer: {
        select: {
          customerNo:         true,
          accurateCustomerId: true,
          name:               true,
        },
      },
      appointment: {
        select: { bookingNo: true },
      },
    },
  });

const markDepositSynced = ({ id, accurateDepositId, accurateDepositNumber }) =>
  prisma.deposit.update({
    where: { id },
    data: {
      accurateDepositId,
      accurateDepositNumber,
      lastSyncAt: new Date(),
    },
  });

module.exports = { findDepositForSync, markDepositSynced };
