export const stepLabels = ['Size', 'Base', 'Proteins', 'Extras', 'Sauce', 'Supplements', 'Order'];
export const ingredientTypes = ['base', 'protein', 'topping', 'sauce', 'supplement'];
export const pluralKeys = {
  protein: 'proteins',
  topping: 'toppings',
  supplement: 'supplements'
};

export function money(value) {
  return `${Math.round(Number(value || 0))} MAD`;
}

export function kcal(value) {
  return `${Math.round(Number(value || 0))} kcal`;
}

export function clamp(value, min = 10, max = 300) {
  const number = Number(value);
  if (!Number.isFinite(number)) return min;
  return Math.max(min, Math.min(max, number));
}

export function findById(rows, id) {
  return (rows || []).find((row) => String(row.id) === String(id));
}

export function getCategoryIngredients(data, categoryId, type) {
  return (data.ingredients || [])
    .filter((item) => item.category_id === categoryId && item.type === type && item.visible !== false && item.available !== false)
    .sort((a, b) => Number(a.sort_order || 0) - Number(b.sort_order || 0));
}

export function createInitialConfig(categoryId) {
  return {
    categoryId,
    sizeId: '',
    quantity: 1,
    promoCode: '',
    instructions: '',
    selections: {
      base: null,
      proteins: [],
      toppings: [],
      sauce: null,
      supplements: []
    }
  };
}

function selectedRows(config) {
  const selections = config.selections || {};
  return [
    ['base', selections.base ? [selections.base] : []],
    ['protein', selections.proteins || []],
    ['topping', selections.toppings || []],
    ['sauce', selections.sauce ? [selections.sauce] : []],
    ['supplement', selections.supplements || []]
  ];
}

export function calculateConfig(config, data) {
  const category = findById(data.categories, config.categoryId);
  const size = findById(data.sizes, config.sizeId);
  const quantity = Math.max(1, Number(config.quantity || 1));
  let subtotal = size ? Number(size.price || 0) : 0;
  let calories = 0;
  const items = [];
  for (const [groupName, rows] of selectedRows(config)) {
    for (const selected of rows) {
      const ingredient = findById(data.ingredients, selected.ingredientId || selected.id);
      if (!ingredient) continue;
      const min = Number(ingredient.min_grams || 10);
      const max = Number(ingredient.max_grams || 300);
      const grams = clamp(selected.grams || ingredient.default_grams || min, min, max);
      const linePrice = Number(ingredient.price_per_gram || 0) * grams;
      const lineKcal = Number(ingredient.kcal_per_gram || 0) * grams;
      subtotal += linePrice;
      calories += lineKcal;
      items.push({ ingredient, groupName, grams, linePrice, lineKcal });
    }
  }
  subtotal *= quantity;
  calories *= quantity;
  const promoCode = String(config.promoCode || '').trim().toUpperCase();
  const offer = promoCode ? (data.offers || []).find((item) => String(item.code || '').toUpperCase() === promoCode && item.active !== false && item.visible !== false && Number(item.minimum_order || 0) <= subtotal) : null;
  let discount = 0;
  if (offer) {
    discount = offer.discount_type === 'fixed' ? Number(offer.discount_value || 0) : subtotal * (Number(offer.discount_value || 0) / 100);
  }
  discount = Math.min(discount, subtotal);
  return {
    category,
    size,
    quantity,
    items,
    subtotal: Math.round(subtotal),
    discount: Math.round(discount),
    totalPrice: Math.round(subtotal - discount),
    totalKcal: Math.round(calories),
    offer
  };
}

export function configToOrderItem(config, data) {
  const calc = calculateConfig(config, data);
  return {
    id: crypto.randomUUID ? crypto.randomUUID() : String(Date.now()),
    categoryId: config.categoryId,
    categoryName: calc.category?.name || '',
    sizeId: config.sizeId,
    sizeName: calc.size?.name || '',
    quantity: config.quantity || 1,
    promoCode: config.promoCode || '',
    instructions: config.instructions || '',
    selections: config.selections,
    snapshot: calc,
    createdAt: new Date().toISOString()
  };
}
