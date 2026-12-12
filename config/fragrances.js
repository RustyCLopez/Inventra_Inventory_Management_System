// Optional product metadata: an empty concentration keeps existing catalog items valid.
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

// All names, descriptions, costs, selling prices and opening quantities below are fictional demo data.
// These examples do not represent real retailers, product authenticity or current prices.
// Opening quantities are for a fresh local demo only; importing into existing data uses zero stock.
const FICTIONAL_BRANDS = Object.freeze([
  {
    name: 'Maison Solenne',
    categoryName: FRAGRANCE_CATEGORIES[0],
    description: 'A fictional designer-style fragrance brand for the Inventra demonstration.',
  },
  {
    name: 'Sahra Atelier',
    categoryName: FRAGRANCE_CATEGORIES[1],
    description: 'A fictional Middle Eastern-style fragrance brand for the Inventra demonstration.',
  },
  {
    name: 'Amihan Studio',
    categoryName: FRAGRANCE_CATEGORIES[2],
    description: 'A fictional local fragrance brand for the Inventra demonstration.',
  },
]);

const SAMPLE_FRAGRANCES = Object.freeze([
  {
    name: 'Linen Aura', sku: 'DSG-SOL-001', brand: 'Maison Solenne',
    categoryName: FRAGRANCE_CATEGORIES[0], concentration: 'EDT', volumeMl: 100,
    unit: 'bottle', costCentavos: 125000, sellingPriceCentavos: 180000, reorderLevel: 5, initialStock: 18,
    description: 'Fictional fragrance with imagined citrus, clean linen and soft musk notes.',
  },
  {
    name: 'Velvet Muse', sku: 'DSG-SOL-002', brand: 'Maison Solenne',
    categoryName: FRAGRANCE_CATEGORIES[0], concentration: 'EDP', volumeMl: 50,
    unit: 'bottle', costCentavos: 145000, sellingPriceCentavos: 210000, reorderLevel: 5, initialStock: 4,
    description: 'Fictional fragrance with imagined rose, iris and warm vanilla notes.',
  },
  {
    name: 'Midnight Atelier', sku: 'DSG-SOL-003', brand: 'Maison Solenne',
    categoryName: FRAGRANCE_CATEGORIES[0], concentration: 'Parfum', volumeMl: 75,
    unit: 'bottle', costCentavos: 175000, sellingPriceCentavos: 255000, reorderLevel: 4, initialStock: 9,
    description: 'Fictional fragrance with imagined cedar, vetiver and amber notes.',
  },
  {
    name: 'Saffron Dunes', sku: 'MEA-SAH-001', brand: 'Sahra Atelier',
    categoryName: FRAGRANCE_CATEGORIES[1], concentration: 'EDP', volumeMl: 100,
    unit: 'bottle', costCentavos: 85000, sellingPriceCentavos: 125000, reorderLevel: 5, initialStock: 15,
    description: 'Fictional fragrance with imagined saffron, cardamom and dry wood notes.',
  },
  {
    name: 'Amber Crescent', sku: 'MEA-SAH-002', brand: 'Sahra Atelier',
    categoryName: FRAGRANCE_CATEGORIES[1], concentration: 'Extrait', volumeMl: 50,
    unit: 'bottle', costCentavos: 110000, sellingPriceCentavos: 160000, reorderLevel: 4, initialStock: 3,
    description: 'Fictional fragrance with imagined amber, resin and vanilla notes.',
  },
  {
    name: 'Oud Reverie', sku: 'MEA-SAH-003', brand: 'Sahra Atelier',
    categoryName: FRAGRANCE_CATEGORIES[1], concentration: 'Perfume Oil', volumeMl: 12,
    unit: 'bottle', costCentavos: 65000, sellingPriceCentavos: 95000, reorderLevel: 4, initialStock: 8,
    description: 'Fictional fragrance oil with imagined oud, sandalwood and spice notes.',
  },
  {
    name: 'Calamansi Dawn', sku: 'LOC-AMH-001', brand: 'Amihan Studio',
    categoryName: FRAGRANCE_CATEGORIES[2], concentration: 'EDC', volumeMl: 100,
    unit: 'bottle', costCentavos: 35000, sellingPriceCentavos: 55000, reorderLevel: 6, initialStock: 24,
    description: 'Fictional fragrance with imagined calamansi, green leaves and light musk notes.',
  },
  {
    name: 'Sampaguita Rain', sku: 'LOC-AMH-002', brand: 'Amihan Studio',
    categoryName: FRAGRANCE_CATEGORIES[2], concentration: 'EDP', volumeMl: 50,
    unit: 'bottle', costCentavos: 48000, sellingPriceCentavos: 75000, reorderLevel: 5, initialStock: 12,
    description: 'Fictional fragrance with imagined white flowers, tea and soft wood notes.',
  },
  {
    name: 'Island Linen', sku: 'LOC-AMH-003', brand: 'Amihan Studio',
    categoryName: FRAGRANCE_CATEGORIES[2], concentration: 'Body Mist', volumeMl: 150,
    unit: 'bottle', costCentavos: 25000, sellingPriceCentavos: 40000, reorderLevel: 6, initialStock: 0,
    description: 'Fictional body mist with imagined coconut water, sea air and clean musk notes.',
  },
]);

// A fresh query object prevents one request's search/category filters changing another's scope.
// The default fragrance catalog includes complete profiles; ?catalog=all retains legacy access.
function fragranceFilter() {
  return {
    brand: { $type: 'string', $regex: /\S/ },
    volumeMl: { $type: 'number', $gte: 1, $lte: 2000 },
    concentration: { $in: CONCENTRATIONS.filter(Boolean) },
    sellingPriceCentavos: { $type: 'number', $gte: 0, $lte: 100000000 },
  };
}

module.exports = {
  CONCENTRATIONS, FRAGRANCE_CATEGORIES, FICTIONAL_BRANDS, SAMPLE_FRAGRANCES, fragranceFilter,
};
