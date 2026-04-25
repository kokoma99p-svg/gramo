require('dotenv').config();
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const { getSupabase, hasSupabaseConfig } = require('./supabase');
const { createAdminToken, requireAdmin } = require('./auth');
const { notifyOrder, notifyReservation } = require('./mailer');
const fallback = require('./data');

const app = express();
const publicOrigin = process.env.PUBLIC_SITE_URL || true;

app.use(helmet({ contentSecurityPolicy: false }));
app.use(cors({ origin: publicOrigin, credentials: true }));
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true }));

function asyncHandler(fn) {
  return (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
}

function cleanText(value, max = 255) {
  return String(value ?? '').trim().slice(0, max);
}

function cleanNumber(value, fallbackValue = 0) {
  const number = Number(value);
  return Number.isFinite(number) ? number : fallbackValue;
}

function cleanBoolean(value, fallbackValue = undefined) {
  if (typeof value === 'boolean') return value;
  if (value === 'true') return true;
  if (value === 'false') return false;
  if (value === '1') return true;
  if (value === '0') return false;
  return fallbackValue;
}

function toArray(value, fallbackValue = []) {
  return Array.isArray(value) ? value : fallbackValue;
}

function requireConfiguredSupabase() {
  if (!hasSupabaseConfig()) {
    const error = new Error('Supabase is required for this action. Add SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.');
    error.status = 503;
    throw error;
  }
  return getSupabase();
}

function normalizeSettings(settings) {
  return { ...fallback.defaultSettings, ...(settings || {}) };
}

function normalizeOffer(row) {
  return {
    ...row,
    discount_type: row.discount_type || (row.discount_percent ? 'percentage' : 'percentage'),
    discount_value: Number(row.discount_value ?? row.discount_percent ?? 0),
    minimum_order: Number(row.minimum_order ?? row.min_order ?? 0),
    active: row.active !== false,
    visible: row.visible !== false
  };
}

function isOfferUsable(offer, subtotal) {
  const now = Date.now();
  const startsAt = offer.starts_at ? new Date(offer.starts_at).getTime() : null;
  const endsAt = offer.ends_at ? new Date(offer.ends_at).getTime() : null;
  if (offer.active === false || offer.visible === false) return false;
  if (startsAt && startsAt > now) return false;
  if (endsAt && endsAt < now) return false;
  if (Number(offer.minimum_order || 0) > subtotal) return false;
  return true;
}

async function tableOrFallback(tableName, fallbackRows, options = {}) {
  if (!hasSupabaseConfig()) return fallbackRows;
  try {
    const supabase = getSupabase();
    let query = supabase.from(tableName).select('*');
    if (options.publicOnly) {
      if (tableName === 'offers') {
        query = query.eq('active', true).eq('visible', true);
      } else {
        query = query.eq('visible', true);
        if (tableName === 'ingredients') query = query.eq('available', true);
      }
    }
    query = query.order('sort_order', { ascending: true });
    const { data, error } = await query;
    if (error) throw error;
    return data?.length ? data : fallbackRows;
  } catch (error) {
    return fallbackRows;
  }
}

async function settingsOrFallback() {
  if (!hasSupabaseConfig()) return fallback.defaultSettings;
  try {
    const supabase = getSupabase();
    const { data, error } = await supabase.from('site_settings').select('*').eq('id', 'main').single();
    if (error) throw error;
    return normalizeSettings(data);
  } catch (error) {
    return fallback.defaultSettings;
  }
}

async function loadPublicData() {
  const [settings, categories, sizes, ingredients, offers] = await Promise.all([
    settingsOrFallback(),
    tableOrFallback('categories', fallback.categories, { publicOnly: true }),
    tableOrFallback('sizes', fallback.sizes, { publicOnly: true }),
    tableOrFallback('ingredients', fallback.ingredients, { publicOnly: true }),
    tableOrFallback('offers', fallback.offers, { publicOnly: true })
  ]);
  return {
    settings: normalizeSettings(settings),
    categories: fallback.sortRows(categories).filter((row) => row.visible !== false),
    sizes: fallback.sortRows(sizes).filter((row) => row.visible !== false),
    ingredients: fallback.sortRows(ingredients).filter((row) => row.visible !== false && row.available !== false),
    offers: fallback.sortRows(offers.map(normalizeOffer)).filter((row) => row.active !== false && row.visible !== false)
  };
}

async function loadAllMenuDataForPricing() {
  const [settings, categories, sizes, ingredients, offers] = await Promise.all([
    settingsOrFallback(),
    tableOrFallback('categories', fallback.categories),
    tableOrFallback('sizes', fallback.sizes),
    tableOrFallback('ingredients', fallback.ingredients),
    tableOrFallback('offers', fallback.offers)
  ]);
  return {
    settings: normalizeSettings(settings),
    categories,
    sizes,
    ingredients,
    offers: offers.map(normalizeOffer)
  };
}

function findRow(rows, id) {
  return rows.find((row) => String(row.id) === String(id));
}

function selectedItemsFromPayload(item, ingredients) {
  const selections = item?.selections || {};
  const groups = [
    ['base', selections.base ? [selections.base] : []],
    ['protein', toArray(selections.proteins)],
    ['topping', toArray(selections.toppings)],
    ['sauce', selections.sauce ? [selections.sauce] : []],
    ['supplement', toArray(selections.supplements)]
  ];
  const rows = [];
  for (const [groupName, selectedRows] of groups) {
    for (const selected of selectedRows) {
      const ingredient = findRow(ingredients, selected.ingredientId || selected.id);
      if (!ingredient || ingredient.visible === false || ingredient.available === false) continue;
      if (ingredient.type !== groupName) continue;
      const min = cleanNumber(ingredient.min_grams, 10);
      const max = cleanNumber(ingredient.max_grams, 300);
      const requested = cleanNumber(selected.grams, cleanNumber(ingredient.default_grams, 10));
      const grams = Math.max(min, Math.min(max, requested));
      const unitPrice = cleanNumber(ingredient.price_per_gram, 0);
      const kcalUnit = cleanNumber(ingredient.kcal_per_gram, 0);
      rows.push({
        ingredient_id: ingredient.id,
        ingredient_name: ingredient.name,
        emoji: ingredient.emoji || '',
        group_name: groupName,
        grams,
        unit_price: unitPrice,
        line_price: unitPrice * grams,
        kcal: kcalUnit * grams
      });
    }
  }
  return rows;
}

function calculateOrder(body, data) {
  const item = body.item || body.payload || {};
  const category = findRow(data.categories, item.categoryId || item.category_id);
  if (!category || category.visible === false) {
    const error = new Error('Invalid category.');
    error.status = 400;
    throw error;
  }
  const size = findRow(data.sizes, item.sizeId || item.size_id);
  if (!size || size.visible === false || size.category_id !== category.id) {
    const error = new Error('Invalid size.');
    error.status = 400;
    throw error;
  }
  const selectedItems = selectedItemsFromPayload(item, data.ingredients).filter((row) => {
    const ingredient = findRow(data.ingredients, row.ingredient_id);
    return ingredient && ingredient.category_id === category.id;
  });
  if (!selectedItems.some((row) => row.group_name === 'base')) {
    const error = new Error('Choose a base before ordering.');
    error.status = 400;
    throw error;
  }
  const quantity = Math.max(1, Math.min(20, Math.round(cleanNumber(item.quantity, 1))));
  const ingredientSubtotal = selectedItems.reduce((sum, row) => sum + row.line_price, 0);
  const subtotalBeforeQuantity = cleanNumber(size.price, 0) + ingredientSubtotal;
  const subtotal = subtotalBeforeQuantity * quantity;
  const kcal = selectedItems.reduce((sum, row) => sum + row.kcal, 0) * quantity;
  const promoCode = cleanText(body.promoCode || item.promoCode, 40).toUpperCase();
  const matchingOffer = promoCode ? data.offers.find((offer) => cleanText(offer.code, 40).toUpperCase() === promoCode && isOfferUsable(offer, subtotal)) : null;
  let discount = 0;
  if (matchingOffer) {
    if (matchingOffer.discount_type === 'fixed') discount = cleanNumber(matchingOffer.discount_value, 0);
    else discount = subtotal * (cleanNumber(matchingOffer.discount_value, 0) / 100);
  }
  discount = Math.min(discount, subtotal);
  const orderType = cleanText(body.orderType || 'pickup', 20);
  const deliveryFee = orderType === 'delivery' ? cleanNumber(data.settings.delivery_fee, 0) : 0;
  const total = Math.max(0, subtotal - discount + deliveryFee);
  return {
    category,
    size,
    quantity,
    items: selectedItems.map((row) => ({ ...row, line_price: row.line_price * quantity, kcal: row.kcal * quantity })),
    subtotal: Math.round(subtotal),
    discount: Math.round(discount),
    deliveryFee: Math.round(deliveryFee),
    totalPrice: Math.round(total),
    totalKcal: Math.round(kcal),
    promoCode: matchingOffer ? promoCode : null,
    offer: matchingOffer || null
  };
}

function orderPayloadFromBody(body, calculation) {
  const customer = body.customer || {};
  return {
    customer_name: cleanText(customer.name, 120),
    customer_phone: cleanText(customer.phone, 40),
    customer_email: cleanText(customer.email, 180) || null,
    order_type: cleanText(body.orderType || 'pickup', 20),
    address: cleanText(body.address, 500) || null,
    category_id: calculation.category.id,
    category_name: calculation.category.name,
    size_id: calculation.size.id,
    size_name: calculation.size.name,
    quantity: calculation.quantity,
    subtotal_price: calculation.subtotal,
    discount_price: calculation.discount,
    delivery_fee: calculation.deliveryFee,
    total_price: calculation.totalPrice,
    total_kcal: calculation.totalKcal,
    promo_code: calculation.promoCode,
    instructions: cleanText(body.notes || body.instructions || body.item?.instructions, 1000) || null,
    status: 'new',
    payload: { item: body.item, calculation }
  };
}

function cleanSettingsPayload(body) {
  const textFields = ['restaurant_name', 'logo_text', 'slogan', 'hero_title', 'hero_subtitle', 'main_cta_text', 'secondary_cta_text', 'homepage_intro_text', 'footer_text', 'copyright_text', 'address', 'phone', 'email', 'whatsapp', 'opening_hours', 'google_maps_link', 'estimated_preparation_time', 'service_area_text', 'reservation_confirmation_message', 'reservation_closed_message', 'primary_color', 'secondary_color', 'accent_color', 'announcement_text', 'site_title', 'meta_description'];
  const booleanFields = ['show_hero', 'show_offers', 'show_categories', 'show_info_strip', 'show_reservation', 'show_footer', 'ordering_enabled', 'delivery_enabled', 'pickup_enabled', 'reservations_enabled', 'dark_mode_default', 'announcement_visible'];
  const payload = { id: 'main', updated_at: new Date().toISOString() };
  for (const key of textFields) if (body[key] !== undefined) payload[key] = cleanText(body[key], 1000);
  for (const key of booleanFields) if (body[key] !== undefined) payload[key] = cleanBoolean(body[key], false);
  if (body.delivery_fee !== undefined) payload.delivery_fee = cleanNumber(body.delivery_fee, 0);
  if (body.minimum_order !== undefined) payload.minimum_order = cleanNumber(body.minimum_order, 0);
  if (body.tax_rate !== undefined) payload.tax_rate = cleanNumber(body.tax_rate, 0);
  if (body.min_guests !== undefined) payload.min_guests = Math.max(1, Math.round(cleanNumber(body.min_guests, 1)));
  if (body.max_guests !== undefined) payload.max_guests = Math.max(1, Math.round(cleanNumber(body.max_guests, 12)));
  if (body.social_links !== undefined) payload.social_links = typeof body.social_links === 'string' ? safeJson(body.social_links, {}) : body.social_links;
  if (body.section_order !== undefined) payload.section_order = typeof body.section_order === 'string' ? safeJson(body.section_order, []) : body.section_order;
  if (body.reservation_days !== undefined) payload.reservation_days = typeof body.reservation_days === 'string' ? body.reservation_days.split(',').map((x) => x.trim()).filter(Boolean) : body.reservation_days;
  if (body.reservation_slots !== undefined) payload.reservation_slots = typeof body.reservation_slots === 'string' ? body.reservation_slots.split(',').map((x) => x.trim()).filter(Boolean) : body.reservation_slots;
  return payload;
}

function safeJson(value, fallbackValue) {
  try { return JSON.parse(value); } catch (error) { return fallbackValue; }
}

app.get('/api/health', (req, res) => {
  res.json({ ok: true, app: 'GRAMO React Control', timestamp: new Date().toISOString(), supabaseConfigured: hasSupabaseConfig() });
});

app.get('/api/bootstrap', asyncHandler(async (req, res) => {
  const data = await loadPublicData();
  res.json(data);
}));

app.get('/api/site-settings', asyncHandler(async (req, res) => {
  res.json({ settings: await settingsOrFallback() });
}));

app.get('/api/categories', asyncHandler(async (req, res) => {
  const rows = await tableOrFallback('categories', fallback.categories, { publicOnly: true });
  res.json({ categories: fallback.sortRows(rows).filter((row) => row.visible !== false) });
}));

app.get('/api/sizes', asyncHandler(async (req, res) => {
  const rows = await tableOrFallback('sizes', fallback.sizes, { publicOnly: true });
  res.json({ sizes: fallback.sortRows(rows).filter((row) => row.visible !== false) });
}));

app.get('/api/ingredients', asyncHandler(async (req, res) => {
  const rows = await tableOrFallback('ingredients', fallback.ingredients, { publicOnly: true });
  res.json({ ingredients: fallback.sortRows(rows).filter((row) => row.visible !== false && row.available !== false) });
}));

app.get('/api/offers', asyncHandler(async (req, res) => {
  const rows = await tableOrFallback('offers', fallback.offers, { publicOnly: true });
  res.json({ offers: fallback.sortRows(rows.map(normalizeOffer)).filter((row) => row.active !== false && row.visible !== false) });
}));

app.post('/api/orders', asyncHandler(async (req, res) => {
  const body = req.body || {};
  const customer = body.customer || {};
  if (!cleanText(customer.name) || !cleanText(customer.phone)) return res.status(400).json({ error: 'Name and phone are required.' });
  if (!['pickup', 'delivery'].includes(cleanText(body.orderType || 'pickup', 20))) return res.status(400).json({ error: 'Invalid order type.' });
  const data = await loadAllMenuDataForPricing();
  if (data.settings.ordering_enabled === false) return res.status(403).json({ error: data.settings.order_closed_message || 'Online ordering is closed.' });
  if (body.orderType === 'delivery') {
    if (data.settings.delivery_enabled === false) return res.status(403).json({ error: 'Delivery is closed.' });
    if (!cleanText(body.address)) return res.status(400).json({ error: 'Address is required for delivery.' });
  }
  if (body.orderType === 'pickup' && data.settings.pickup_enabled === false) return res.status(403).json({ error: 'Pickup is closed.' });
  const calculation = calculateOrder(body, data);
  if (cleanNumber(data.settings.minimum_order, 0) > calculation.subtotal) return res.status(400).json({ error: `Minimum order is ${data.settings.minimum_order} MAD.` });
  const orderPayload = orderPayloadFromBody(body, calculation);
  const supabase = requireConfiguredSupabase();
  const { data: order, error } = await supabase.from('orders').insert(orderPayload).select('*').single();
  if (error) throw error;
  const itemRows = calculation.items.map((item) => ({
    order_id: order.id,
    ingredient_id: item.ingredient_id,
    ingredient_name: item.ingredient_name,
    emoji: item.emoji,
    group_name: item.group_name,
    grams: item.grams,
    unit_price: item.unit_price,
    line_price: item.line_price,
    kcal: item.kcal
  }));
  if (itemRows.length) {
    const { error: itemsError } = await supabase.from('order_items').insert(itemRows);
    if (itemsError) throw itemsError;
  }
  notifyOrder(order, calculation).catch((mailError) => console.error('[mail] order failed', mailError));
  res.status(201).json({ order, calculation });
}));

app.post('/api/reservations', asyncHandler(async (req, res) => {
  const body = req.body || {};
  if (!cleanText(body.customerName) || !cleanText(body.customerPhone) || !cleanText(body.reservationDate) || !cleanText(body.reservationTime)) {
    return res.status(400).json({ error: 'Name, phone, date and time are required.' });
  }
  const settings = await settingsOrFallback();
  if (settings.reservations_enabled === false) return res.status(403).json({ error: settings.reservation_closed_message || 'Reservations are closed.' });
  const guests = Math.max(cleanNumber(settings.min_guests, 1), Math.min(cleanNumber(settings.max_guests, 12), Math.round(cleanNumber(body.guests, 1))));
  const supabase = requireConfiguredSupabase();
  const payload = {
    customer_name: cleanText(body.customerName, 120),
    customer_phone: cleanText(body.customerPhone, 40),
    customer_email: cleanText(body.customerEmail, 180) || null,
    reservation_date: cleanText(body.reservationDate, 20),
    reservation_time: cleanText(body.reservationTime, 20),
    guests,
    message: cleanText(body.message, 1000) || null,
    status: 'pending'
  };
  const { data: reservation, error } = await supabase.from('reservations').insert(payload).select('*').single();
  if (error) throw error;
  notifyReservation(reservation).catch((mailError) => console.error('[mail] reservation failed', mailError));
  res.status(201).json({ reservation, message: settings.reservation_confirmation_message });
}));

app.post('/api/admin/login', (req, res) => {
  const password = String(req.body?.password || '');
  if (!process.env.ADMIN_PASSWORD) return res.status(500).json({ error: 'ADMIN_PASSWORD is missing.' });
  if (password !== process.env.ADMIN_PASSWORD) return res.status(401).json({ error: 'Incorrect password.' });
  res.json({ token: createAdminToken(), expiresIn: '8h' });
});

app.get('/api/admin/verify', requireAdmin, (req, res) => {
  res.json({ ok: true });
});

app.get('/api/admin/dashboard', requireAdmin, asyncHandler(async (req, res) => {
  const supabase = requireConfiguredSupabase();
  const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();
  const [{ data: orders, error: ordersError }, { data: reservations, error: reservationsError }] = await Promise.all([
    supabase.from('orders').select('id,status,total_price,created_at').gte('created_at', since),
    supabase.from('reservations').select('id,status,created_at').gte('created_at', since)
  ]);
  if (ordersError) throw ordersError;
  if (reservationsError) throw reservationsError;
  const revenue = (orders || []).filter((row) => row.status !== 'cancelled').reduce((sum, row) => sum + Number(row.total_price || 0), 0);
  res.json({
    revenue: Math.round(revenue),
    ordersCount: orders?.length || 0,
    reservationsCount: reservations?.length || 0,
    orderStatus: countBy(orders || [], 'status'),
    reservationStatus: countBy(reservations || [], 'status')
  });
}));

function countBy(rows, key) {
  return rows.reduce((acc, row) => {
    const value = row[key] || 'unknown';
    acc[value] = (acc[value] || 0) + 1;
    return acc;
  }, {});
}

app.get('/api/admin/orders', requireAdmin, asyncHandler(async (req, res) => {
  const supabase = requireConfiguredSupabase();
  let query = supabase.from('orders').select('*, order_items(*)').order('created_at', { ascending: false }).limit(200);
  if (req.query.status) query = query.eq('status', cleanText(req.query.status, 30));
  const { data, error } = await query;
  if (error) throw error;
  res.json({ orders: data || [] });
}));

app.patch('/api/admin/orders/:id', requireAdmin, asyncHandler(async (req, res) => {
  const allowed = ['new', 'confirmed', 'preparing', 'ready', 'delivered', 'cancelled'];
  const payload = { updated_at: new Date().toISOString() };
  if (req.body.status !== undefined) {
    const status = cleanText(req.body.status, 30);
    if (!allowed.includes(status)) return res.status(400).json({ error: 'Invalid order status.' });
    payload.status = status;
  }
  if (req.body.admin_notes !== undefined) payload.admin_notes = cleanText(req.body.admin_notes, 1000);
  const supabase = requireConfiguredSupabase();
  const { data, error } = await supabase.from('orders').update(payload).eq('id', req.params.id).select('*, order_items(*)').single();
  if (error) throw error;
  res.json({ order: data });
}));

app.delete('/api/admin/orders/:id', requireAdmin, asyncHandler(async (req, res) => {
  const supabase = requireConfiguredSupabase();
  const { error } = await supabase.from('orders').delete().eq('id', req.params.id);
  if (error) throw error;
  res.json({ ok: true });
}));

app.get('/api/admin/reservations', requireAdmin, asyncHandler(async (req, res) => {
  const supabase = requireConfiguredSupabase();
  let query = supabase.from('reservations').select('*').order('created_at', { ascending: false }).limit(200);
  if (req.query.status) query = query.eq('status', cleanText(req.query.status, 30));
  const { data, error } = await query;
  if (error) throw error;
  res.json({ reservations: data || [] });
}));

app.patch('/api/admin/reservations/:id', requireAdmin, asyncHandler(async (req, res) => {
  const allowed = ['pending', 'confirmed', 'seated', 'completed', 'cancelled'];
  const payload = { updated_at: new Date().toISOString() };
  if (req.body.status !== undefined) {
    const status = cleanText(req.body.status, 30);
    if (!allowed.includes(status)) return res.status(400).json({ error: 'Invalid reservation status.' });
    payload.status = status;
  }
  if (req.body.admin_notes !== undefined) payload.admin_notes = cleanText(req.body.admin_notes, 1000);
  const supabase = requireConfiguredSupabase();
  const { data, error } = await supabase.from('reservations').update(payload).eq('id', req.params.id).select('*').single();
  if (error) throw error;
  res.json({ reservation: data });
}));

app.delete('/api/admin/reservations/:id', requireAdmin, asyncHandler(async (req, res) => {
  const supabase = requireConfiguredSupabase();
  const { error } = await supabase.from('reservations').delete().eq('id', req.params.id);
  if (error) throw error;
  res.json({ ok: true });
}));

function routeCrud(tableName, singular, cleanCreate, cleanUpdate) {
  app.get(`/api/admin/${tableName}`, requireAdmin, asyncHandler(async (req, res) => {
    const supabase = requireConfiguredSupabase();
    const { data, error } = await supabase.from(tableName).select('*').order('sort_order', { ascending: true });
    if (error) throw error;
    res.json({ [tableName]: data || [] });
  }));
  app.post(`/api/admin/${tableName}`, requireAdmin, asyncHandler(async (req, res) => {
    const supabase = requireConfiguredSupabase();
    const payload = cleanCreate(req.body || {});
    const { data, error } = await supabase.from(tableName).insert(payload).select('*').single();
    if (error) throw error;
    res.status(201).json({ [singular]: data });
  }));
  app.patch(`/api/admin/${tableName}/:id`, requireAdmin, asyncHandler(async (req, res) => {
    const supabase = requireConfiguredSupabase();
    const payload = { ...cleanUpdate(req.body || {}), updated_at: new Date().toISOString() };
    const { data, error } = await supabase.from(tableName).update(payload).eq('id', req.params.id).select('*').single();
    if (error) throw error;
    res.json({ [singular]: data });
  }));
  app.delete(`/api/admin/${tableName}/:id`, requireAdmin, asyncHandler(async (req, res) => {
    const supabase = requireConfiguredSupabase();
    const { error } = await supabase.from(tableName).delete().eq('id', req.params.id);
    if (error) throw error;
    res.json({ ok: true });
  }));
}

routeCrud('offers', 'offer', cleanOfferCreate, cleanOfferUpdate);
routeCrud('categories', 'category', cleanCategoryCreate, cleanCategoryUpdate);
routeCrud('sizes', 'size', cleanSizeCreate, cleanSizeUpdate);
routeCrud('ingredients', 'ingredient', cleanIngredientCreate, cleanIngredientUpdate);

function cleanOfferCreate(body) {
  return {
    title: cleanText(body.title, 140),
    description: cleanText(body.description, 600),
    code: cleanText(body.code, 40).toUpperCase() || null,
    discount_type: ['percentage', 'fixed'].includes(body.discount_type) ? body.discount_type : 'percentage',
    discount_value: cleanNumber(body.discount_value, 0),
    minimum_order: cleanNumber(body.minimum_order, 0),
    starts_at: cleanText(body.starts_at, 40) || null,
    ends_at: cleanText(body.ends_at, 40) || null,
    active: cleanBoolean(body.active, true),
    visible: cleanBoolean(body.visible, true),
    sort_order: Math.round(cleanNumber(body.sort_order, 0))
  };
}
function cleanOfferUpdate(body) {
  const payload = {};
  for (const key of ['title', 'description', 'code', 'discount_type', 'discount_value', 'minimum_order', 'starts_at', 'ends_at', 'active', 'visible', 'sort_order']) {
    if (body[key] !== undefined) payload[key] = cleanOfferCreate({ [key]: body[key] })[key];
  }
  return payload;
}
function cleanCategoryCreate(body) {
  return {
    id: cleanText(body.id || body.name?.toLowerCase()?.replace(/[^a-z0-9]+/g, '-'), 60),
    name: cleanText(body.name, 80),
    emoji: cleanText(body.emoji, 20),
    description: cleanText(body.description, 300),
    visible: cleanBoolean(body.visible, true),
    sort_order: Math.round(cleanNumber(body.sort_order, 0))
  };
}
function cleanCategoryUpdate(body) {
  const payload = {};
  for (const key of ['name', 'emoji', 'description']) if (body[key] !== undefined) payload[key] = cleanText(body[key], key === 'description' ? 300 : 80);
  if (body.visible !== undefined) payload.visible = cleanBoolean(body.visible, true);
  if (body.sort_order !== undefined) payload.sort_order = Math.round(cleanNumber(body.sort_order, 0));
  return payload;
}
function cleanSizeCreate(body) {
  return {
    id: cleanText(body.id || `${body.category_id}-${body.size_key || body.name}`.toLowerCase().replace(/[^a-z0-9]+/g, '-'), 80),
    category_id: cleanText(body.category_id, 60),
    size_key: cleanText(body.size_key, 20),
    name: cleanText(body.name, 80),
    weight_label: cleanText(body.weight_label, 40),
    price: cleanNumber(body.price, 0),
    base_grams: Math.round(cleanNumber(body.base_grams, 0)),
    visible: cleanBoolean(body.visible, true),
    sort_order: Math.round(cleanNumber(body.sort_order, 0))
  };
}
function cleanSizeUpdate(body) {
  const payload = {};
  for (const key of ['category_id', 'size_key', 'name', 'weight_label']) if (body[key] !== undefined) payload[key] = cleanText(body[key], 80);
  if (body.price !== undefined) payload.price = cleanNumber(body.price, 0);
  if (body.base_grams !== undefined) payload.base_grams = Math.round(cleanNumber(body.base_grams, 0));
  if (body.visible !== undefined) payload.visible = cleanBoolean(body.visible, true);
  if (body.sort_order !== undefined) payload.sort_order = Math.round(cleanNumber(body.sort_order, 0));
  return payload;
}
function cleanIngredientCreate(body) {
  return {
    id: cleanText(body.id || `${body.category_id}-${body.type}-${body.name}`.toLowerCase().replace(/[^a-z0-9]+/g, '-'), 90),
    category_id: cleanText(body.category_id, 60),
    type: ['base', 'protein', 'topping', 'sauce', 'supplement'].includes(body.type) ? body.type : 'topping',
    name: cleanText(body.name, 120),
    emoji: cleanText(body.emoji, 20),
    price_per_gram: cleanNumber(body.price_per_gram, 0),
    kcal_per_gram: cleanNumber(body.kcal_per_gram, 0),
    default_grams: Math.round(cleanNumber(body.default_grams, 50)),
    min_grams: Math.round(cleanNumber(body.min_grams, 10)),
    max_grams: Math.round(cleanNumber(body.max_grams, 300)),
    visible: cleanBoolean(body.visible, true),
    available: cleanBoolean(body.available, true),
    sort_order: Math.round(cleanNumber(body.sort_order, 0))
  };
}
function cleanIngredientUpdate(body) {
  const payload = {};
  for (const key of ['category_id', 'type', 'name', 'emoji']) if (body[key] !== undefined) payload[key] = cleanText(body[key], 120);
  for (const key of ['price_per_gram', 'kcal_per_gram']) if (body[key] !== undefined) payload[key] = cleanNumber(body[key], 0);
  for (const key of ['default_grams', 'min_grams', 'max_grams', 'sort_order']) if (body[key] !== undefined) payload[key] = Math.round(cleanNumber(body[key], 0));
  if (body.visible !== undefined) payload.visible = cleanBoolean(body.visible, true);
  if (body.available !== undefined) payload.available = cleanBoolean(body.available, true);
  return payload;
}

app.get('/api/admin/site-settings', requireAdmin, asyncHandler(async (req, res) => {
  res.json({ settings: await settingsOrFallback() });
}));

app.put('/api/admin/site-settings', requireAdmin, asyncHandler(async (req, res) => {
  const supabase = requireConfiguredSupabase();
  const payload = cleanSettingsPayload(req.body || {});
  const { data, error } = await supabase.from('site_settings').upsert(payload, { onConflict: 'id' }).select('*').single();
  if (error) throw error;
  res.json({ settings: normalizeSettings(data) });
}));

app.use('/api', (req, res) => res.status(404).json({ error: 'API endpoint not found.' }));

app.use((error, req, res, next) => {
  console.error('[GRAMO API]', error);
  const status = error.status || 500;
  res.status(status).json({
    error: status >= 500 ? 'Server error. Check configuration.' : error.message,
    details: process.env.NODE_ENV === 'production' ? undefined : error.message
  });
});

module.exports = app;
