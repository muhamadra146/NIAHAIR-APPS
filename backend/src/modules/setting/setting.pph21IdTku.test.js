'use strict';

// ID TKU pemotong PPh 21 (PAY-037): key pph21_id_tku harus 22 digit (NPWP 16 digit + kode TKU 6 digit)
jest.mock('./setting.repository');

const repo = require('./setting.repository');
const svc  = require('./setting.service');

beforeEach(() => jest.clearAllMocks());

describe('pph21_id_tku', () => {
  test.each([
    ['0029482015507000000000', '0029482015507000000000'],
    ['0029.4820.1550.7000-000000', '0029482015507000000000'],
    [' 0029 4820 1550 7000 000000 ', '0029482015507000000000'],
  ])('%p → disimpan %s', async (v, saved) => {
    repo.upsert.mockResolvedValue({ key: 'pph21_id_tku', value: saved });
    await svc.upsertSetting('pph21_id_tku', { value: v });
    expect(repo.upsert).toHaveBeenCalledWith('pph21_id_tku', saved, undefined);
  });

  test.each(['0029482015507000', '00294820155070000000001', 'abc', '', '002948201550700000000x'])('%p → ditolak 400', async (v) => {
    await expect(svc.upsertSetting('pph21_id_tku', { value: v })).rejects.toMatchObject({ statusCode: 400 });
    expect(repo.upsert).not.toHaveBeenCalled();
  });
});
