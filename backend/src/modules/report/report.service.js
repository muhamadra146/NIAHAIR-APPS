const {
  getSummary, getDailyRevenue, getCommissionByEmployee, getSalesByItem,
  getInventoryReport, getProductionReport, getCustomerAnalytics, findPostedReturns,
} = require("./report.repository");
const { netSummary, netDailyRevenue, netSalesByItem, netCustomerAnalytics } = require("./report.returns");

// FIN-042 (keputusan owner 2026-12-05): retur penjualan mengurangi omzet pada tanggal retur
const getSummaryReport = async ({ branchId, startDate, endDate }) => {
  const [summary, returns] = await Promise.all([
    getSummary({ branchId, startDate, endDate }),
    findPostedReturns({ branchId, startDate, endDate }),
  ]);
  return netSummary(summary, returns);
};

const getRevenueReport = async ({ branchId, startDate, endDate }) => {
  const [rows, returns] = await Promise.all([
    getDailyRevenue({ branchId, startDate, endDate }),
    findPostedReturns({ branchId, startDate, endDate }),
  ]);
  return netDailyRevenue(rows, returns);
};

const getCommissionReport = ({ branchId, startDate, endDate }) => getCommissionByEmployee({ branchId, startDate, endDate });

const getSalesByItemReport = async ({ branchId, startDate, endDate }) => {
  const [rows, returns] = await Promise.all([
    getSalesByItem({ branchId, startDate, endDate }),
    findPostedReturns({ branchId, startDate, endDate }),
  ]);
  return netSalesByItem(rows, returns);
};

const getInventoryReportService  = ({ branchId })                       => getInventoryReport({ branchId });
const getProductionReportService = ({ startDate, endDate })             => getProductionReport({ startDate, endDate });

const getCustomerAnalyticsService = async ({ branchId, startDate, endDate }) => {
  const [result, returns] = await Promise.all([
    getCustomerAnalytics({ branchId, startDate, endDate }),
    findPostedReturns({ branchId, startDate, endDate }),
  ]);
  return netCustomerAnalytics(result, returns);
};

module.exports = {
  getSummaryReport, getRevenueReport, getCommissionReport, getSalesByItemReport,
  getInventoryReportService, getProductionReportService, getCustomerAnalyticsService,
};
