/**
 * Item aplikasi → payload Accurate /item/save.do.
 * Kategori & satuan ikut dikirim (temuan uji tombol 2026-11-15: item baru masuk Accurate dengan
 * kategori bawaan "CAT" dan tanpa satuan). Item yang sudah ada di Accurate dikirim dengan `id`
 * sehingga save.do memperbarui, bukan membuat baru.
 */
const mapItemToAccurate = (item) => {
  const payload = {
    name: item.name,
    itemType: item.itemType,
  };
  if (item.accurateItemId) payload.id = item.accurateItemId;
  if (item.itemCode) payload.no = item.itemCode;
  if (item.category?.name) payload.itemCategoryName = item.category.name;
  if (item.defaultUnit?.name) payload.unit1Name = item.defaultUnit.name;
  return payload;
};

module.exports = { mapItemToAccurate };
