const CONCENTRATIONS = Object.freeze([
  '',
  'EDC',
  'EDT',
  'EDP',
  'Parfum',
  'Extrait',
  'Perfume Oil',
  'Body Mist',
]);

const FRAGRANCE_CATEGORIES = Object.freeze([
  'Designer Fragrances',
  'Middle Eastern Perfumes',
  'Local Fragrances',
]);

// Brand references identify catalog variants, not stock, purchase prices or a
// supplier relationship. Quantities and prices must come from actual receipts.
const CATALOG_REFERENCES = Object.freeze({
  Dior: 'https://www.dior.com/en_int/beauty/fragrance',
  Chanel: 'https://www.chanel.com/gb/fragrance/',
  'Yves Saint Laurent': 'https://www.yslbeautyus.com/fragrance/',
  Versace: 'https://www.versace.com/us/en/fragrances/',
  'Giorgio Armani': 'https://www.armani.com/en-us/giorgio-armani/fragrances/',
  Prada: 'https://www.prada-beauty.com/fragrance/',
  Lattafa: 'https://lattafa.com/shop/',
  Afnan: 'https://afnan.com/collections/all',
  Armaf: 'https://armaf.com/collections/club-de-nuit',
  Rasasi: 'https://rasasionline.com/products/hawas-for-him',
  'Al Haramain': 'https://shop.alharamainperfumes.com/default/collection.html',
  Scentsmith: 'https://scentsmithperfumery.com/collections/all',
});

// [SKU, brand, fragrance name, concentration, bottle size in mL]
const designer = [
  ['DSG-DIO-001', 'Dior', 'Sauvage', 'EDP', 100],
  ['DSG-DIO-002', 'Dior', 'Dior Homme Intense', 'EDP', 100],
  ['DSG-DIO-003', 'Dior', "J'adore", 'EDP', 100],
  ['DSG-CHA-001', 'Chanel', 'Bleu de Chanel', 'EDP', 100],
  ['DSG-CHA-002', 'Chanel', 'Coco Mademoiselle', 'EDP', 100],
  ['DSG-YSL-001', 'Yves Saint Laurent', 'Y', 'EDP', 100],
  ['DSG-YSL-002', 'Yves Saint Laurent', 'MYSLF', 'EDP', 100],
  ['DSG-YSL-003', 'Yves Saint Laurent', 'Libre', 'EDP', 90],
  ['DSG-VER-001', 'Versace', 'Eros', 'EDT', 100],
  ['DSG-VER-002', 'Versace', 'Dylan Blue Pour Homme', 'EDT', 100],
  ['DSG-VER-003', 'Versace', 'Bright Crystal', 'EDT', 90],
  ['DSG-VER-004', 'Versace', 'Dylan Purple', 'EDP', 100],
  ['DSG-ARM-001', 'Giorgio Armani', 'Acqua di Gio', 'EDP', 100],
  ['DSG-ARM-002', 'Giorgio Armani', 'Stronger With You Intensely', 'EDP', 100],
  ['DSG-ARM-003', 'Giorgio Armani', 'Si', 'EDP', 100],
  ['DSG-PRA-001', 'Prada', 'Luna Rossa Carbon', 'EDT', 100],
  ['DSG-PRA-002', 'Prada', 'Luna Rossa Ocean', 'EDP', 100],
  ['DSG-PRA-003', 'Prada', 'Paradoxe', 'EDP', 90],
];
const middleEastern = [
  ['MEA-LAT-001', 'Lattafa', 'Khamrah', 'EDP', 100],
  ['MEA-LAT-002', 'Lattafa', 'Khamrah Qahwa', 'EDP', 100],
  ['MEA-LAT-003', 'Lattafa', 'Asad', 'EDP', 100],
  ['MEA-LAT-004', 'Lattafa', 'Yara', 'EDP', 100],
  ['MEA-LAT-005', 'Lattafa', "Bade'e Al Oud Oud for Glory", 'EDP', 100],
  ['MEA-LAT-006', 'Lattafa', 'Fakhar Black', 'EDP', 100],
  ['MEA-AFN-001', 'Afnan', '9 PM', 'EDP', 100],
  ['MEA-AFN-002', 'Afnan', '9 AM Dive', 'EDP', 100],
  ['MEA-AFN-003', 'Afnan', 'Turathi Blue', 'EDP', 90],
  ['MEA-AFN-004', 'Afnan', 'Supremacy Not Only Intense', 'Extrait', 100],
  ['MEA-ARF-001', 'Armaf', 'Club de Nuit Intense Man', 'EDT', 105],
  ['MEA-ARF-002', 'Armaf', 'Club de Nuit Untold', 'EDP', 105],
  ['MEA-ARF-003', 'Armaf', 'Club de Nuit Sillage', 'EDP', 105],
  ['MEA-ARF-004', 'Armaf', 'Club de Nuit Milestone', 'EDP', 105],
  ['MEA-RAS-001', 'Rasasi', 'Hawas for Him', 'EDP', 100],
  ['MEA-HAR-001', 'Al Haramain', 'Amber Oud Gold Edition', 'EDP', 120],
  ['MEA-HAR-002', 'Al Haramain', 'Detour Noir', 'EDP', 100],
  ['MEA-LAT-007', 'Lattafa', 'Yara Tous', 'EDP', 100],
];
const local = [
  ['LOC-SCT-101', 'Scentsmith', '101 Bergamot Patchouli', 'EDP', 100],
  ['LOC-SCT-102', 'Scentsmith', '102 Mandarin Amber', 'EDP', 100],
  ['LOC-SCT-108', 'Scentsmith', '108 Neroli Sandalwood', 'EDP', 100],
];

const FRAGRANCE_CATALOG = Object.freeze(
  [designer, middleEastern, local].flatMap((rows, categoryIndex) =>
    rows.map(([sku, brand, name, concentration, volumeMl]) =>
      Object.freeze({
        sku,
        brand,
        name,
        concentration,
        volumeMl,
        categoryName: FRAGRANCE_CATEGORIES[categoryIndex],
        unit: 'bottle',
        reorderLevel: 5,
        costCentavos: 0,
        sellingPriceCentavos: 0,
        pricingPending: true,
        description: `${brand} ${name}. ${volumeMl} mL ${concentration} bottle.`,
      })
    )
  )
);

// A new query object prevents request filters from changing another request.
function fragranceFilter() {
  return {
    brand: { $type: 'string', $regex: /\S/ },
    volumeMl: { $type: 'number', $gte: 1, $lte: 2000 },
    concentration: { $in: CONCENTRATIONS.filter(Boolean) },
    sellingPriceCentavos: { $type: 'number', $gte: 0, $lte: 100000000 },
  };
}

module.exports = {
  CONCENTRATIONS,
  FRAGRANCE_CATEGORIES,
  FRAGRANCE_CATALOG,
  CATALOG_REFERENCES,
  fragranceFilter,
};
