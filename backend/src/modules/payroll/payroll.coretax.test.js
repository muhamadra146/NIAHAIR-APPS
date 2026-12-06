'use strict';

// File XML impor bukti potong Coretax (PAY-037): BPMP v.3, BP21 v.4, BPA1 — template DJP 20 Nov 2026
jest.mock('./payroll.repository');

const fs   = require('fs');
const path = require('path');
const repo = require('./payroll.repository');
const svc  = require('./payroll.coretax.service');

const seedSql = fs.readFileSync(path.join(__dirname, '../../../prisma/migrations/20261206000000_baseline/migration.sql'), 'utf8');
const [pasal17Brackets, terA, terB, terC] = [...seedSql.matchAll(/'(\[\{"upTo".*?\])'/g)].map((m) => JSON.parse(m[1]));
const TAX_SETTING = {
  year: 2024, ptkpSelf: '54000000', ptkpMarried: '4500000', ptkpDependent: '4500000', maxDependents: 3,
  positionCostPercent: '5', positionCostMonthlyMax: '500000', pasal17Brackets, terA, terB, terC,
};
const ID_TKU = '0029482015507000000000';

// Urutan elemen xsd:sequence dari skema di dalam converter resmi DJP (xl/xmlMaps.xml)
const XSD_ORDER = {
  MmPayroll: ['TaxPeriodMonth', 'TaxPeriodYear', 'CounterpartOpt', 'CounterpartPassport', 'CounterpartTin',
    'StatusTaxExemption', 'Position', 'TaxCertificate', 'TaxObjectCode', 'Gross', 'Rate',
    'IDPlaceOfBusinessActivity', 'WithholdingDate'],
  Bp21: ['TaxPeriodMonth', 'TaxPeriodYear', 'CounterpartTin', 'IDPlaceOfBusinessActivityOfIncomeRecipient',
    'StatusTaxExemption', 'TaxCertificate', 'TaxObjectCode', 'Gross', 'Deemed', 'Rate', 'Document',
    'DocumentNumber', 'DocumentDate', 'IDPlaceOfBusinessActivity', 'WithholdingDate'],
  A1: ['WorkForSecondEmployer', 'TaxPeriodMonthStart', 'TaxPeriodMonthEnd', 'TaxPeriodYear', 'CounterpartOpt',
    'CounterpartPassport', 'CounterpartTin', 'TaxExemptOpt', 'StatusOfWithholding', 'CounterpartPosition',
    'TaxObjectCode', 'NumberOfMonths', 'SalaryPensionJhtTht', 'GrossUpOpt', 'IncomeTaxBenefit', 'OtherBenefit',
    'Honorarium', 'InsurancePaidByEmployer', 'Natura', 'TantiemBonusThr', 'PensionContributionJhtThtFee',
    'Zakat', 'PrevWhTaxSlip', 'TaxCertificate', 'Article21IncomeTax', 'IDPlaceOfBusinessActivity',
    'WithholdingDate'],
};

/** Nama elemen anak pertama <item> di XML, berurutan */
const elementOrder = (xml, item) => {
  const block = xml.match(new RegExp(`<${item}>([\\s\\S]*?)</${item}>`))[1];
  return [...block.matchAll(/<(\w+)[\s>/]/g)].map((m) => m[1]);
};

const NO_EMPLOYER = { baseSalary: '15000000', bpjsJhtEmployerPercent: '0', bpjsJpEmployerPercent: '0', bpjsKesehatanEmployerPercent: '0', bpjsJkkEmployerPercent: '0', bpjsJkmEmployerPercent: '0' };
const employee = (over = {}) => ({
  id: 'e1', name: 'Dani', employeeCode: 'EMP001', nikKtp: '3174000000000001', ptkpStatus: 'TK0', taxEmploymentType: 'PERMANENT',
  role: { name: 'Stylist' }, salarySettings: [NO_EMPLOYER], ...over,
});
const daniItems = [
  { type: 'INCOME',    category: 'gaji',           amount: '15000000' },
  { type: 'DEDUCTION', category: 'bpjs_kesehatan', amount: '35000' },
  { type: 'DEDUCTION', category: 'bpjs_jht',       amount: '65000' },
  { type: 'DEDUCTION', category: 'bpjs_jp',        amount: '65000' },
];
const slip = (month, over = {}) => ({
  id: `p${month}`, status: 'PAID', employee: employee(),
  periodEnd: new Date(Date.UTC(2027, month - 1, 0)),
  taxPeriod: `2027-${String(month).padStart(2, '0')}`, taxPtkpStatus: 'TK0', taxGross: '15000000',
  taxMethod: 'TER', taxTerRate: '6', pph21: '900000', items: [...daniItems, { type: 'DEDUCTION', category: 'pph21', amount: '900000' }],
  ...over,
});
const finalSlip = (over = {}) => slip(12, { taxMethod: 'ANNUAL', taxTerRate: null, pph21: '1866000', ...over });

beforeEach(() => {
  jest.clearAllMocks();
  repo.findTaxSetting.mockResolvedValue(TAX_SETTING);
  repo.findPriorIncomes.mockResolvedValue([]);
  repo.findPph21IdTku.mockResolvedValue(ID_TKU);
});

describe('BPMP (pegawai tetap, bulanan)', () => {
  test('isi XML sama dengan template DJP bpmp.xml', async () => {
    repo.findPph21ReportData.mockResolvedValue([slip(3)]);
    const r = await svc.buildCoretaxXml({ document: 'BPMP', taxPeriod: '2027-03' });

    expect(r.fileName).toBe('BPMP-2027-03.xml');
    expect(r.count).toBe(1);
    expect(r.xml).toBe([
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
      '<MmPayrollBulk xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">',
      '\t<TIN>0029482015507000</TIN>',
      '\t<ListOfMmPayroll>',
      '\t\t<MmPayroll>',
      '\t\t\t<TaxPeriodMonth>3</TaxPeriodMonth>',
      '\t\t\t<TaxPeriodYear>2027</TaxPeriodYear>',
      '\t\t\t<CounterpartOpt>Resident</CounterpartOpt>',
      '\t\t\t<CounterpartPassport xsi:nil="true"/>',
      '\t\t\t<CounterpartTin>3174000000000001</CounterpartTin>',
      '\t\t\t<StatusTaxExemption>TK/0</StatusTaxExemption>',
      '\t\t\t<Position>Stylist</Position>',
      '\t\t\t<TaxCertificate>N/A</TaxCertificate>',
      '\t\t\t<TaxObjectCode>21-100-01</TaxObjectCode>',
      '\t\t\t<Gross>15000000</Gross>',
      '\t\t\t<Rate>6</Rate>',
      '\t\t\t<IDPlaceOfBusinessActivity>0029482015507000000000</IDPlaceOfBusinessActivity>',
      '\t\t\t<WithholdingDate>2027-03-01</WithholdingDate>',
      '\t\t</MmPayroll>',
      '\t</ListOfMmPayroll>',
      '</MmPayrollBulk>',
      '',
    ].join('\n'));
    expect(elementOrder(r.xml, 'MmPayroll')).toEqual(XSD_ORDER.MmPayroll);
    expect(r.records[0]).toMatchObject({ employee: { name: 'Dani' }, check: { pph21: 900000 } });
  });

  test('tarif desimal ditulis dengan titik; nama jabatan di-escape', async () => {
    repo.findPph21ReportData.mockResolvedValue([
      slip(3, { taxGross: '5700000', taxTerRate: '0.5', pph21: '28500', employee: employee({ role: { name: 'Hair & Makeup <Senior>' } }) }),
    ]);
    const r = await svc.buildCoretaxXml({ document: 'BPMP', taxPeriod: '2027-03' });
    expect(r.xml).toContain('<Rate>0.5</Rate>');
    expect(r.xml).toContain('<Position>Hair &amp; Makeup &lt;Senior&gt;</Position>');
  });

  test('pegawai tidak tetap & masa terakhir (A1) tidak ikut BPMP; bruto 0 dilewati', async () => {
    repo.findPph21ReportData.mockResolvedValue([
      slip(3),
      slip(3, { id: 'x', employee: employee({ id: 'e2', name: 'Eka', taxEmploymentType: 'NON_PERMANENT' }) }),
      slip(3, { id: 'y', employee: employee({ id: 'e3', name: 'Fani' }), taxGross: '0', taxTerRate: '0', pph21: '0' }),
    ]);
    const r = await svc.buildCoretaxXml({ document: 'BPMP', taxPeriod: '2027-03' });
    expect(r.records.map((x) => x.employee.name)).toEqual(['Dani']);
    expect(r.skipped).toEqual([{ employee: 'Fani', reason: 'Bruto Rp0' }]);
  });

  test('filter cabang diteruskan ke laporan', async () => {
    repo.findPph21ReportData.mockResolvedValue([slip(3)]);
    await svc.buildCoretaxXml({ document: 'BPMP', taxPeriod: '2027-03', branchId: 'b1' });
    expect(repo.findPph21ReportData).toHaveBeenCalledWith({ taxPeriodPrefix: '2027-03', branchId: 'b1' });
  });
});

describe('BP21 (pegawai tidak tetap, bulanan)', () => {
  test('kode 21-100-35, ID TKU penerima = NIK + 000000, norma 100, bukti pembayaran', async () => {
    repo.findPph21ReportData.mockResolvedValue([
      slip(3, { taxGross: '7000000', taxTerRate: '1.25', pph21: '87500', employee: employee({ name: 'Eka', employeeCode: 'EMP009', taxEmploymentType: 'NON_PERMANENT' }) }),
    ]);
    const r = await svc.buildCoretaxXml({ document: 'BP21', taxPeriod: '2027-03' });

    expect(r.fileName).toBe('BP21-2027-03.xml');
    expect(r.xml).toMatch(/^<\?xml[^\n]+\n<Bp21Bulk xmlns:xsi="http:\/\/www\.w3\.org\/2001\/XMLSchema-instance">\n\t<TIN>0029482015507000<\/TIN>\n\t<ListOfBp21>/);
    expect(elementOrder(r.xml, 'Bp21')).toEqual(XSD_ORDER.Bp21);
    expect(r.records[0].fields).toEqual({
      TaxPeriodMonth: 3, TaxPeriodYear: 2027, CounterpartTin: '3174000000000001',
      IDPlaceOfBusinessActivityOfIncomeRecipient: '3174000000000001000000',
      StatusTaxExemption: 'TK/0', TaxCertificate: 'N/A', TaxObjectCode: '21-100-35',
      Gross: 7000000, Deemed: 100, Rate: 1.25, Document: 'PaymentProof', DocumentNumber: 'GAJI-EMP009-2027-03',
      DocumentDate: '2027-03-01', IDPlaceOfBusinessActivity: ID_TKU, WithholdingDate: '2027-03-01',
    });
  });
});

describe('BPA1 (masa terakhir)', () => {
  test('Dani Jan–Des: FullYear, rincian A1, PPh dipotong diisi 0 sesuai petunjuk converter', async () => {
    const slips = Array.from({ length: 11 }, (_, i) => slip(i + 1));
    slips.push(finalSlip());
    repo.findPph21ReportData.mockResolvedValue(slips);

    const r = await svc.buildCoretaxXml({ document: 'BPA1', year: '2027' });
    expect(r.fileName).toBe('BPA1-2027.xml');
    expect(r.xml).toContain('<A1Bulk xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">');
    expect(r.xml).toContain('<PrevWhTaxSlip xsi:nil="true"/>');
    expect(elementOrder(r.xml, 'A1')).toEqual(XSD_ORDER.A1);
    expect(r.records[0].fields).toEqual({
      WorkForSecondEmployer: 'No', TaxPeriodMonthStart: 1, TaxPeriodMonthEnd: 12, TaxPeriodYear: 2027,
      CounterpartOpt: 'Resident', CounterpartPassport: null, CounterpartTin: '3174000000000001',
      TaxExemptOpt: 'TK/0', StatusOfWithholding: 'FullYear', CounterpartPosition: 'Stylist',
      TaxObjectCode: '21-100-01', NumberOfMonths: 0, SalaryPensionJhtTht: 180000000, GrossUpOpt: 'No',
      IncomeTaxBenefit: 0, OtherBenefit: 0, Honorarium: 0, InsurancePaidByEmployer: 0, Natura: 0,
      TantiemBonusThr: 0, PensionContributionJhtThtFee: 1560000, Zakat: 0, PrevWhTaxSlip: null,
      TaxCertificate: 'N/A', Article21IncomeTax: 0, IDPlaceOfBusinessActivity: ID_TKU, WithholdingDate: '2027-12-01',
    });
    expect(r.records[0].check).toMatchObject({ annualTax: 11766000, withheldBefore: 9900000, finalPeriodTax: 1866000 });
  });

  test('masuk Maret: PartialYear 3–12 (tidak disetahunkan)', async () => {
    const slips = Array.from({ length: 9 }, (_, i) => slip(i + 3));
    slips.push(finalSlip());
    repo.findPph21ReportData.mockResolvedValue(slips);
    const r = await svc.buildCoretaxXml({ document: 'BPA1', year: '2027' });
    expect(r.records[0].fields).toMatchObject({
      TaxPeriodMonthStart: 3, TaxPeriodMonthEnd: 12, StatusOfWithholding: 'PartialYear', NumberOfMonths: 0,
    });
  });
});

describe('penolakan', () => {
  test('ID TKU belum diisi → 422, laporan tidak dibaca', async () => {
    repo.findPph21IdTku.mockResolvedValue(null);
    await expect(svc.buildCoretaxXml({ document: 'BPMP', taxPeriod: '2027-03' }))
      .rejects.toMatchObject({ statusCode: 422, message: expect.stringContaining('Pengaturan → Tarif PPh 21') });
    expect(repo.findPph21ReportData).not.toHaveBeenCalled();
  });

  test('jenis dokumen salah → 400', async () => {
    await expect(svc.buildCoretaxXml({ document: 'A2', taxPeriod: '2027-03' })).rejects.toMatchObject({ statusCode: 400 });
  });

  test('masa salah → 400 dari laporan', async () => {
    await expect(svc.buildCoretaxXml({ document: 'BPMP', taxPeriod: '2027-13' })).rejects.toMatchObject({ statusCode: 400 });
  });

  test('NIK kosong / bukan 16 digit / jabatan kosong → 422 dengan daftar nama', async () => {
    repo.findPph21ReportData.mockResolvedValue([
      slip(3, { employee: employee({ name: 'Dani', nikKtp: null }) }),
      slip(3, { id: 'x', employee: employee({ id: 'e2', name: 'Eka', nikKtp: '31740000' }) }),
      slip(3, { id: 'y', employee: employee({ id: 'e3', name: 'Fani', role: null }) }),
    ]);
    const err = await svc.buildCoretaxXml({ document: 'BPMP', taxPeriod: '2027-03' }).catch((e) => e);
    expect(err).toMatchObject({ statusCode: 422 });
    expect(err.errors.map((e) => e.message)).toEqual([
      'Dani: NIK belum diisi', 'Eka: NIK harus 16 digit angka', 'Fani: jabatan belum diisi',
    ]);
  });

  test('tidak ada bukti potong di masa itu → 422', async () => {
    repo.findPph21ReportData.mockResolvedValue([]);
    await expect(svc.buildCoretaxXml({ document: 'BP21', taxPeriod: '2027-03' }))
      .rejects.toMatchObject({ statusCode: 422, message: 'Tidak ada bukti potong BP21 untuk dibuat' });
  });
});
