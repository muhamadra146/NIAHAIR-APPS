'use strict';

// Regression: G1-17 — DELETE item treatment dengan dependensi turunan.
// Found by /qa on 2026-10-15
// Material usage dihapus 2026-12-13 — kasus pemakaian bahan dicabut; sisa guard = input pengerjaan (job).

jest.mock('./treatmentItem.repository');

const repo = require('./treatmentItem.repository');
const svc  = require('./treatmentItem.service');

beforeEach(() => {
  jest.clearAllMocks();
  repo.findById.mockResolvedValue({ id: 'ti1', treatmentSessionId: 'ts1', _count: { assignments: 0 } });
});

test('sudah ada input pengerjaan (job) → 409 jelas', async () => {
  repo.findDeleteDependencies.mockResolvedValue({ _count: { jobAssignments: 1 } });
  await expect(svc.deleteTreatmentItem('ti1', 'ts1')).rejects.toMatchObject({ statusCode: 409 });
  expect(repo.deleteById).not.toHaveBeenCalled();
});

test('tanpa data turunan → hapus biasa', async () => {
  repo.findDeleteDependencies.mockResolvedValue({ _count: { jobAssignments: 0 } });
  await svc.deleteTreatmentItem('ti1', 'ts1');
  expect(repo.deleteById).toHaveBeenCalledWith('ti1');
});
