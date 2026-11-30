'use strict';

jest.mock('./appointmentPhoto.repository');
jest.mock('../../common/utils/fileStorage', () => ({ remove: jest.fn() }));

const repo        = require('./appointmentPhoto.repository');
const fileStorage = require('../../common/utils/fileStorage');
const svc         = require('./appointmentPhoto.service');

const KEY   = 'appointments/2026/11/0b6f2a52-1c1e-4b6e-9a1e-2f9d1c3e4a5b.jpg';
const PHOTO = { id: 'ph1', appointmentId: 'a1', url: `r2://${KEY}`, publicId: KEY, type: 'REFERENCE' };

beforeEach(() => jest.clearAllMocks());

// ── listPhotos ─────────────────────────────────────────────────────────

describe('listPhotos', () => {
  test('returns all photos for appointment', async () => {
    repo.findAllByAppointment.mockResolvedValue([PHOTO]);
    repo.countByAppointment.mockResolvedValue(1);
    const result = await svc.listPhotos('a1');
    expect(repo.findAllByAppointment).toHaveBeenCalledWith('a1', { skip: 0, take: 10 });
    expect(repo.countByAppointment).toHaveBeenCalledWith('a1');
    expect(result.data).toHaveLength(1);
    expect(result.meta).toMatchObject({ total: 1, page: 1, limit: 10 });
  });
});

// ── addPhoto ───────────────────────────────────────────────────────────

describe('addPhoto', () => {
  test('throws 404 when appointment not found', async () => {
    repo.findAppointmentById.mockResolvedValue(null);
    await expect(svc.addPhoto({ appointmentId: 'bad', url: 'u', publicId: 'p' }))
      .rejects.toMatchObject({ statusCode: 404 });
  });

  test('creates photo for valid appointment', async () => {
    repo.findAppointmentById.mockResolvedValue({ id: 'a1' });
    repo.create.mockResolvedValue(PHOTO);

    const result = await svc.addPhoto({ appointmentId: 'a1', url: 'https://cdn/photo.jpg', publicId: 'photo_123' });
    expect(repo.create).toHaveBeenCalledWith(expect.objectContaining({
      appointmentId: 'a1',
      type:          'REFERENCE',
    }));
    expect(result).toEqual(PHOTO);
  });
});

// ── deletePhoto ────────────────────────────────────────────────────────

describe('deletePhoto', () => {
  test('throws 404 when photo not found', async () => {
    repo.findById.mockResolvedValue(null);
    await expect(svc.deletePhoto('x')).rejects.toMatchObject({ statusCode: 404 });
  });

  test('hapus file di R2 lalu data foto', async () => {
    repo.findById.mockResolvedValue(PHOTO);
    fileStorage.remove.mockResolvedValue(undefined);
    repo.remove.mockResolvedValue(undefined);

    await svc.deletePhoto('ph1');
    expect(fileStorage.remove).toHaveBeenCalledWith(KEY);
    expect(repo.remove).toHaveBeenCalledWith('ph1');
  });

  test('INT-014: file gagal dihapus → data foto tetap ada', async () => {
    repo.findById.mockResolvedValue(PHOTO);
    fileStorage.remove.mockRejectedValue(new Error('R2 down'));

    await expect(svc.deletePhoto('ph1')).rejects.toThrow('R2 down');
    expect(repo.remove).not.toHaveBeenCalled();
  });
});
