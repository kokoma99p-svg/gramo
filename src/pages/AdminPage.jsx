import { useEffect, useMemo, useState } from 'react';
import { adminApi, api } from '../lib/api';
import { money } from '../lib/calc';

const tabs = ['dashboard', 'orders', 'reservations', 'offers', 'categories', 'ingredients', 'sizes', 'settings'];
const orderStatuses = ['new', 'confirmed', 'preparing', 'ready', 'delivered', 'cancelled'];
const reservationStatuses = ['pending', 'confirmed', 'seated', 'completed', 'cancelled'];
const ingredientTypes = ['base', 'protein', 'topping', 'sauce', 'supplement'];

export default function AdminPage() {
  const [token, setToken] = useState(() => localStorage.getItem('gramo_admin_token') || '');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');

  async function login(event) {
    event.preventDefault();
    setError('');
    try {
      const response = await api('/api/admin/login', { method: 'POST', body: JSON.stringify({ password }) });
      localStorage.setItem('gramo_admin_token', response.token);
      setToken(response.token);
    } catch (err) {
      setError(err.message);
    }
  }

  if (!token) {
    return (
      <main className="admin-login-page">
        <form className="admin-login-card" onSubmit={login}>
          <div className="brand-mark">GRAMO</div>
          <h1>Admin dashboard</h1>
          <p>Private website control panel.</p>
          <label className="field"><span>Password</span><input type="password" value={password} onChange={(event) => setPassword(event.target.value)} required /></label>
          {error ? <div className="alert error">{error}</div> : null}
          <button className="btn primary full" type="submit">Login</button>
        </form>
      </main>
    );
  }

  return <AdminDashboard onLogout={() => { localStorage.removeItem('gramo_admin_token'); setToken(''); }} />;
}

function AdminDashboard({ onLogout }) {
  const [tab, setTab] = useState('dashboard');
  const [state, setState] = useState({ dashboard: null, orders: [], reservations: [], offers: [], categories: [], ingredients: [], sizes: [], settings: null });
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [message, setMessage] = useState('');

  async function loadAll() {
    setMessage('Loading...');
    try {
      const [dashboard, orders, reservations, offers, categories, ingredients, sizes, settings] = await Promise.all([
        adminApi('/api/admin/dashboard'),
        adminApi('/api/admin/orders'),
        adminApi('/api/admin/reservations'),
        adminApi('/api/admin/offers'),
        adminApi('/api/admin/categories'),
        adminApi('/api/admin/ingredients'),
        adminApi('/api/admin/sizes'),
        adminApi('/api/admin/site-settings')
      ]);
      setState({
        dashboard,
        orders: orders.orders || [],
        reservations: reservations.reservations || [],
        offers: offers.offers || [],
        categories: categories.categories || [],
        ingredients: ingredients.ingredients || [],
        sizes: sizes.sizes || [],
        settings: settings.settings
      });
      setMessage('');
    } catch (err) {
      setMessage(err.message);
      if (err.status === 401) onLogout();
    }
  }

  useEffect(() => { loadAll(); }, []);

  const filteredOrders = useMemo(() => filterRows(state.orders, search, status), [state.orders, search, status]);
  const filteredReservations = useMemo(() => filterRows(state.reservations, search, status), [state.reservations, search, status]);

  async function patch(path, payload) {
    await adminApi(path, { method: 'PATCH', body: JSON.stringify(payload) });
    await loadAll();
  }

  async function remove(path) {
    if (!confirm('Delete this item?')) return;
    await adminApi(path, { method: 'DELETE' });
    await loadAll();
  }

  return (
    <main className="admin-page">
      <aside className="admin-sidebar">
        <div className="brand-mark">GRAMO</div>
        <p>Website control</p>
        <nav>{tabs.map((item) => <button key={item} className={tab === item ? 'active' : ''} onClick={() => { setTab(item); setSearch(''); setStatus(''); }} type="button">{item}</button>)}</nav>
        <button className="btn secondary full" onClick={onLogout} type="button">Logout</button>
      </aside>
      <section className="admin-content">
        <div className="admin-topbar">
          <div><span className="eyebrow">Admin</span><h1>{tab}</h1></div>
          <button className="btn ghost" onClick={loadAll} type="button">Refresh</button>
        </div>
        {message ? <div className="alert">{message}</div> : null}

        {tab === 'dashboard' ? <DashboardOverview data={state.dashboard} /> : null}
        {tab === 'orders' ? <OrdersPanel rows={filteredOrders} search={search} setSearch={setSearch} status={status} setStatus={setStatus} patch={patch} remove={remove} /> : null}
        {tab === 'reservations' ? <ReservationsPanel rows={filteredReservations} search={search} setSearch={setSearch} status={status} setStatus={setStatus} patch={patch} remove={remove} /> : null}
        {tab === 'offers' ? <OffersPanel rows={state.offers} reload={loadAll} /> : null}
        {tab === 'categories' ? <CategoriesPanel rows={state.categories} reload={loadAll} /> : null}
        {tab === 'ingredients' ? <IngredientsPanel rows={state.ingredients} categories={state.categories} reload={loadAll} /> : null}
        {tab === 'sizes' ? <SizesPanel rows={state.sizes} categories={state.categories} reload={loadAll} /> : null}
        {tab === 'settings' ? <SettingsPanel settings={state.settings} reload={loadAll} /> : null}
      </section>
    </main>
  );
}

function filterRows(rows, search, status) {
  const q = search.trim().toLowerCase();
  return rows.filter((row) => {
    const matchesStatus = status ? row.status === status : true;
    const body = JSON.stringify(row).toLowerCase();
    return matchesStatus && (!q || body.includes(q));
  });
}

function DashboardOverview({ data }) {
  return (
    <div className="admin-grid stats-grid">
      <Stat title="Revenue" value={money(data?.revenue || 0)} />
      <Stat title="Orders" value={data?.ordersCount || 0} />
      <Stat title="Reservations" value={data?.reservationsCount || 0} />
      <Stat title="Last 30 days" value="Live" />
    </div>
  );
}

function Stat({ title, value }) {
  return <article className="stat-card"><span>{title}</span><strong>{value}</strong></article>;
}

function Toolbar({ search, setSearch, status, setStatus, statuses }) {
  return (
    <div className="admin-toolbar">
      <input placeholder="Search" value={search} onChange={(event) => setSearch(event.target.value)} />
      <select value={status} onChange={(event) => setStatus(event.target.value)}>
        <option value="">All statuses</option>
        {statuses.map((item) => <option key={item} value={item}>{item}</option>)}
      </select>
    </div>
  );
}

function OrdersPanel({ rows, search, setSearch, status, setStatus, patch, remove }) {
  return (
    <div>
      <Toolbar search={search} setSearch={setSearch} status={status} setStatus={setStatus} statuses={orderStatuses} />
      <div className="admin-list">
        {rows.map((order) => (
          <article className="admin-card" key={order.id}>
            <div className="admin-card-head">
              <div><strong>{order.customer_name}</strong><small>{order.customer_phone} · {order.order_type}</small></div>
              <strong>{money(order.total_price)}</strong>
            </div>
            <p>{order.category_name} · {order.size_name} · {order.total_kcal} kcal</p>
            <details><summary>Items and notes</summary>{(order.order_items || []).map((item) => <div className="mini-row" key={item.id}><span>{item.emoji} {item.ingredient_name}</span><b>{item.grams}g · {money(item.line_price)}</b></div>)}<p>{order.instructions}</p></details>
            <div className="admin-actions"><select value={order.status} onChange={(event) => patch(`/api/admin/orders/${order.id}`, { status: event.target.value })}>{orderStatuses.map((item) => <option key={item} value={item}>{item}</option>)}</select><button onClick={() => remove(`/api/admin/orders/${order.id}`)} type="button">Delete</button></div>
          </article>
        ))}
      </div>
    </div>
  );
}

function ReservationsPanel({ rows, search, setSearch, status, setStatus, patch, remove }) {
  return (
    <div>
      <Toolbar search={search} setSearch={setSearch} status={status} setStatus={setStatus} statuses={reservationStatuses} />
      <div className="admin-list">
        {rows.map((reservation) => (
          <article className="admin-card" key={reservation.id}>
            <div className="admin-card-head"><div><strong>{reservation.customer_name}</strong><small>{reservation.customer_phone}</small></div><strong>{reservation.guests} guests</strong></div>
            <p>{reservation.reservation_date} · {reservation.reservation_time}</p>
            <p>{reservation.message}</p>
            <div className="admin-actions"><select value={reservation.status} onChange={(event) => patch(`/api/admin/reservations/${reservation.id}`, { status: event.target.value })}>{reservationStatuses.map((item) => <option key={item} value={item}>{item}</option>)}</select><button onClick={() => remove(`/api/admin/reservations/${reservation.id}`)} type="button">Delete</button></div>
          </article>
        ))}
      </div>
    </div>
  );
}

function ResourcePanel({ rows, fields, endpoint, title, reload, defaults = {} }) {
  const [form, setForm] = useState(defaults);
  const [editingId, setEditingId] = useState('');
  const activeFields = fields;
  function update(key, value) { setForm((current) => ({ ...current, [key]: value })); }
  async function save(event) {
    event.preventDefault();
    const method = editingId ? 'PATCH' : 'POST';
    const path = editingId ? `/api/admin/${endpoint}/${editingId}` : `/api/admin/${endpoint}`;
    await adminApi(path, { method, body: JSON.stringify(form) });
    setForm(defaults); setEditingId(''); await reload();
  }
  async function deleteRow(id) { if (!confirm('Delete?')) return; await adminApi(`/api/admin/${endpoint}/${id}`, { method: 'DELETE' }); await reload(); }
  return (
    <div className="resource-layout">
      <form className="admin-form" onSubmit={save}>
        <h2>{editingId ? `Edit ${title}` : `Add ${title}`}</h2>
        {activeFields.map((field) => <AdminInput key={field.name} field={field} value={form[field.name] ?? ''} onChange={(value) => update(field.name, value)} />)}
        <button className="btn primary full" type="submit">{editingId ? 'Save changes' : 'Create'}</button>
        {editingId ? <button className="btn secondary full" type="button" onClick={() => { setEditingId(''); setForm(defaults); }}>Cancel edit</button> : null}
      </form>
      <div className="admin-list compact">
        {rows.map((row) => <article className="admin-card" key={row.id}><div className="admin-card-head"><div><strong>{row.emoji ? `${row.emoji} ` : ''}{row.title || row.name || row.id}</strong><small>{row.description || row.category_id || row.code}</small></div><span className="badge">{row.visible === false || row.active === false || row.available === false ? 'hidden' : 'visible'}</span></div><div className="admin-actions"><button type="button" onClick={() => { setEditingId(row.id); setForm(row); }}>Edit</button><button type="button" onClick={() => deleteRow(row.id)}>Delete</button></div></article>)}
      </div>
    </div>
  );
}

function AdminInput({ field, value, onChange }) {
  if (field.type === 'select') return <label className="field"><span>{field.label}</span><select value={value} onChange={(event) => onChange(event.target.value)}>{field.options.map((option) => <option key={option.value || option} value={option.value || option}>{option.label || option}</option>)}</select></label>;
  if (field.type === 'checkbox') return <label className="check-field"><input type="checkbox" checked={Boolean(value)} onChange={(event) => onChange(event.target.checked)} /><span>{field.label}</span></label>;
  if (field.type === 'textarea') return <label className="field"><span>{field.label}</span><textarea rows="3" value={value || ''} onChange={(event) => onChange(event.target.value)} /></label>;
  return <label className="field"><span>{field.label}</span><input type={field.type || 'text'} value={value ?? ''} onChange={(event) => onChange(field.type === 'number' ? Number(event.target.value) : event.target.value)} /></label>;
}

function OffersPanel({ rows, reload }) {
  return <ResourcePanel title="offer" endpoint="offers" rows={rows} reload={reload} defaults={{ title: '', description: '', code: '', discount_type: 'percentage', discount_value: 10, minimum_order: 0, active: true, visible: true, sort_order: 0 }} fields={[
    { name: 'title', label: 'Title' }, { name: 'description', label: 'Description', type: 'textarea' }, { name: 'code', label: 'Promo code' }, { name: 'discount_type', label: 'Discount type', type: 'select', options: ['percentage', 'fixed'] }, { name: 'discount_value', label: 'Discount value', type: 'number' }, { name: 'minimum_order', label: 'Minimum order', type: 'number' }, { name: 'starts_at', label: 'Start date', type: 'date' }, { name: 'ends_at', label: 'End date', type: 'date' }, { name: 'active', label: 'Active', type: 'checkbox' }, { name: 'visible', label: 'Visible', type: 'checkbox' }, { name: 'sort_order', label: 'Order', type: 'number' }
  ]} />;
}
function CategoriesPanel({ rows, reload }) {
  return <ResourcePanel title="category" endpoint="categories" rows={rows} reload={reload} defaults={{ id: '', name: '', emoji: '🥗', description: '', visible: true, sort_order: 0 }} fields={[{ name: 'id', label: 'ID' }, { name: 'name', label: 'Name' }, { name: 'emoji', label: 'Emoji' }, { name: 'description', label: 'Description', type: 'textarea' }, { name: 'visible', label: 'Visible', type: 'checkbox' }, { name: 'sort_order', label: 'Order', type: 'number' }]} />;
}
function IngredientsPanel({ rows, categories, reload }) {
  const categoryOptions = categories.map((category) => ({ value: category.id, label: category.name }));
  return <ResourcePanel title="ingredient" endpoint="ingredients" rows={rows} reload={reload} defaults={{ id: '', category_id: categoryOptions[0]?.value || 'salad', type: 'base', name: '', emoji: '🥬', price_per_gram: 0.05, kcal_per_gram: 0.5, default_grams: 50, min_grams: 10, max_grams: 300, visible: true, available: true, sort_order: 0 }} fields={[{ name: 'id', label: 'ID' }, { name: 'category_id', label: 'Category', type: 'select', options: categoryOptions }, { name: 'type', label: 'Type', type: 'select', options: ingredientTypes }, { name: 'name', label: 'Name' }, { name: 'emoji', label: 'Emoji' }, { name: 'price_per_gram', label: 'Price / gram', type: 'number' }, { name: 'kcal_per_gram', label: 'Calories / gram', type: 'number' }, { name: 'default_grams', label: 'Default grams', type: 'number' }, { name: 'min_grams', label: 'Min grams', type: 'number' }, { name: 'max_grams', label: 'Max grams', type: 'number' }, { name: 'visible', label: 'Visible', type: 'checkbox' }, { name: 'available', label: 'Available', type: 'checkbox' }, { name: 'sort_order', label: 'Order', type: 'number' }]} />;
}
function SizesPanel({ rows, categories, reload }) {
  const categoryOptions = categories.map((category) => ({ value: category.id, label: category.name }));
  return <ResourcePanel title="size" endpoint="sizes" rows={rows} reload={reload} defaults={{ id: '', category_id: categoryOptions[0]?.value || 'salad', size_key: 'M', name: '', weight_label: '', price: 0, base_grams: 0, visible: true, sort_order: 0 }} fields={[{ name: 'id', label: 'ID' }, { name: 'category_id', label: 'Category', type: 'select', options: categoryOptions }, { name: 'size_key', label: 'Size key' }, { name: 'name', label: 'Name' }, { name: 'weight_label', label: 'Weight label' }, { name: 'price', label: 'Base price', type: 'number' }, { name: 'base_grams', label: 'Base grams/ml', type: 'number' }, { name: 'visible', label: 'Visible', type: 'checkbox' }, { name: 'sort_order', label: 'Order', type: 'number' }]} />;
}

function SettingsPanel({ settings, reload }) {
  const [form, setForm] = useState(settings || {});
  useEffect(() => setForm(settings || {}), [settings]);
  function update(key, value) { setForm((current) => ({ ...current, [key]: value })); }
  async function save(event) {
    event.preventDefault();
    await adminApi('/api/admin/site-settings', { method: 'PUT', body: JSON.stringify(form) });
    await reload();
  }
  if (!settings) return <div className="alert">Loading settings...</div>;
  const fields = [
    ['restaurant_name', 'Restaurant name'], ['logo_text', 'Logo text'], ['slogan', 'Slogan'], ['hero_title', 'Hero title'], ['hero_subtitle', 'Hero subtitle', 'textarea'], ['main_cta_text', 'Main CTA'], ['secondary_cta_text', 'Secondary CTA'], ['homepage_intro_text', 'Homepage intro', 'textarea'], ['footer_text', 'Footer text', 'textarea'], ['copyright_text', 'Copyright'], ['address', 'Address'], ['phone', 'Phone'], ['email', 'Email'], ['whatsapp', 'WhatsApp'], ['opening_hours', 'Opening hours'], ['delivery_fee', 'Delivery fee', 'number'], ['minimum_order', 'Minimum order', 'number'], ['estimated_preparation_time', 'Prep time'], ['service_area_text', 'Service area'], ['reservation_slots', 'Reservation slots comma-separated'], ['min_guests', 'Min guests', 'number'], ['max_guests', 'Max guests', 'number'], ['announcement_text', 'Announcement'], ['primary_color', 'Primary color'], ['secondary_color', 'Secondary color'], ['accent_color', 'Accent color'], ['site_title', 'Site title'], ['meta_description', 'Meta description', 'textarea']
  ];
  const checks = ['show_hero', 'show_offers', 'show_categories', 'show_info_strip', 'show_reservation', 'show_footer', 'ordering_enabled', 'delivery_enabled', 'pickup_enabled', 'reservations_enabled', 'announcement_visible'];
  return (
    <form className="settings-form" onSubmit={save}>
      <h2>Website control</h2>
      <p>Everything important that visitors see can be edited or hidden here.</p>
      <div className="settings-grid">{fields.map(([name, label, type]) => <AdminInput key={name} field={{ name, label, type }} value={Array.isArray(form[name]) ? form[name].join(', ') : form[name]} onChange={(value) => update(name, value)} />)}</div>
      <div className="checks-grid">{checks.map((name) => <AdminInput key={name} field={{ name, label: name.replaceAll('_', ' '), type: 'checkbox' }} value={form[name]} onChange={(value) => update(name, value)} />)}</div>
      <button className="btn primary" type="submit">Save website settings</button>
    </form>
  );
}
