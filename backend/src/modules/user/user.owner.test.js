'use strict';

// Owner boleh mengelola user (keputusan owner 2026-11-15), kecuali akun SUPER_ADMIN
jest.mock('./user.repository');
jest.mock('bcryptjs', () => ({ hash: jest.fn().mockResolvedValue('h'), compare: jest.fn() }));

const repo = require('./user.repository');
const svc  = require('./user.service');

const SA_USER    = { id: 'u-sa', username: 'admin', email: 'admin@x', employeeId: 'e1', role: { id: 'r-sa', code: 'SUPER_ADMIN' } };
const STAFF_USER = { id: 'u-st', username: 'kasir', email: 'kasir@x', employeeId: 'e2', role: { id: 'r-ka', code: 'CASHIER' } };

beforeEach(() => jest.clearAllMocks());

test('Owner tidak bisa membuat akun Super Admin', async () => {
  repo.findByUsername.mockResolvedValue(null);
  repo.findByEmail.mockResolvedValue(null);
  repo.findUserRoleById.mockResolvedValue({ id: 'r-sa', code: 'SUPER_ADMIN', isActive: true });
  await expect(svc.createUser({ username: 'x', email: 'x@x', password: 'p', userRoleId: 'r-sa', employeeId: 'e9' }, 'OWNER'))
    .rejects.toMatchObject({ statusCode: 403 });
  expect(repo.create).not.toHaveBeenCalled();
});

test.each([
  ['ubah', () => svc.updateUser('u-sa', { username: 'baru' }, 'OWNER')],
  ['reset password', () => svc.resetPassword('u-sa', { password: 'baru123' }, 'OWNER')],
  ['nonaktifkan', () => svc.deactivateUser('u-sa', 'OWNER')],
  ['hapus', () => svc.deleteUser('u-sa', 'u-owner', 'OWNER')],
])('Owner tidak bisa %s akun Super Admin', async (_l, run) => {
  repo.findById.mockResolvedValue(SA_USER);
  await expect(run()).rejects.toMatchObject({ statusCode: 403 });
  expect(repo.update).not.toHaveBeenCalled();
  expect(repo.updatePassword).not.toHaveBeenCalled();
  expect(repo.deleteById).not.toHaveBeenCalled();
});

test('Owner tidak bisa menaikkan user biasa menjadi Super Admin', async () => {
  repo.findById.mockResolvedValue(STAFF_USER);
  repo.findUserRoleById.mockResolvedValue({ id: 'r-sa', code: 'SUPER_ADMIN', isActive: true });
  await expect(svc.updateUser('u-st', { roleId: 'r-sa' }, 'OWNER')).rejects.toMatchObject({ statusCode: 403 });
});

test('Owner bisa reset password user biasa', async () => {
  repo.findById.mockResolvedValue(STAFF_USER);
  await expect(svc.resetPassword('u-st', { password: 'baru123' }, 'OWNER')).resolves.toMatchObject({ id: 'u-st' });
  expect(repo.updatePassword).toHaveBeenCalled();
});

test('Super Admin tetap bisa mengelola akun Super Admin', async () => {
  repo.findById.mockResolvedValue(SA_USER);
  await expect(svc.resetPassword('u-sa', { password: 'baru123' }, 'SUPER_ADMIN')).resolves.toMatchObject({ id: 'u-sa' });
});

test('Owner bisa melihat detail user lain', async () => {
  repo.findById.mockResolvedValue(STAFF_USER);
  await expect(svc.getById('u-st', 'u-owner', 'OWNER')).resolves.toEqual(STAFF_USER);
});
