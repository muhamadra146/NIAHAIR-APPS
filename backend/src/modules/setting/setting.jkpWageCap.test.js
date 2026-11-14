'use strict';

// Batas upah JKP (PAY-039): key bpjs_jkp_wage_cap harus rupiah bulat > 0
jest.mock('./setting.repository');

const repo = require('./setting.repository');
const svc  = require('./setting.service');

beforeEach(() => jest.clearAllMocks());

describe('bpjs_jkp_wage_cap', () => {
  test.each([['5000000', '5000000'], [' 6000000 ', '6000000'], [5000000, '5000000']])('%p → disimpan %s', async (v, saved) => {
    repo.upsert.mockResolvedValue({ key: 'bpjs_jkp_wage_cap', value: saved });
    await svc.upsertSetting('bpjs_jkp_wage_cap', { value: v });
    expect(repo.upsert).toHaveBeenCalledWith('bpjs_jkp_wage_cap', saved, undefined);
  });

  test.each(['0', '-1', '5.000.000', 'abc', '', '05000000'])('%p → ditolak 400', async (v) => {
    await expect(svc.upsertSetting('bpjs_jkp_wage_cap', { value: v })).rejects.toMatchObject({ statusCode: 400 });
    expect(repo.upsert).not.toHaveBeenCalled();
  });

  test('kunci lain tidak ikut aturan angka', async () => {
    repo.upsert.mockResolvedValue({});
    await svc.upsertSetting('some_text', { value: 'bebas' });
    expect(repo.upsert).toHaveBeenCalledWith('some_text', 'bebas', undefined);
  });
});
