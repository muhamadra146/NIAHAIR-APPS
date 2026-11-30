const { StatusCodes } = require("http-status-codes");
const AppError        = require("../../common/errors/AppError");
const fileStorage     = require("../../common/utils/fileStorage");
const { paginate, paginationMeta } = require("../../utils/pagination");
const {
  findAllByAppointment,
  countByAppointment,
  findById,
  findAppointmentById,
  create,
  remove,
} = require("./appointmentPhoto.repository");

const listPhotos = async (appointmentId, { page, limit } = {}) => {
  const { skip, take, page: pageNum, limit: limitNum } = paginate(page, limit);
  const [data, total] = await Promise.all([
    findAllByAppointment(appointmentId, { skip, take }),
    countByAppointment(appointmentId),
  ]);
  return { data, meta: paginationMeta(total, pageNum, limitNum) };
};

const addPhoto = async ({ appointmentId, url, publicId, type = "REFERENCE", notes }) => {
  const appt = await findAppointmentById(appointmentId);
  if (!appt) throw new AppError("Booking tidak ditemukan", StatusCodes.NOT_FOUND);

  return create({ appointmentId, url, publicId, type, notes: notes ?? null });
};

const deletePhoto = async (id) => {
  const photo = await findById(id);
  if (!photo) throw new AppError("Foto tidak ditemukan", StatusCodes.NOT_FOUND);

  // INT-014: file gagal dihapus → data foto tetap ada
  await fileStorage.remove(photo.publicId);
  return remove(photo.id);
};

module.exports = { listPhotos, addPhoto, deletePhoto };
