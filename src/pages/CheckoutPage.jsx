import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useGramo } from '../main.jsx';
import { api } from '../lib/api';
import { money } from '../lib/calc';

export default function CheckoutPage() {
  const navigate = useNavigate();
  const { data, cart, setCart, promoCode, setPromoCode } = useGramo();
  const [orderType, setOrderType] = useState('pickup');
  const [customer, setCustomer] = useState({ name: '', phone: '', email: '' });
  const [address, setAddress] = useState('');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const item = cart[0];
  const total = useMemo(() => {
    const subtotal = cart.reduce((sum, row) => sum + Number(row.snapshot?.totalPrice || 0), 0);
    return subtotal + (orderType === 'delivery' ? Number(data.settings.delivery_fee || 0) : 0);
  }, [cart, orderType, data.settings.delivery_fee]);

  function updateCustomer(key, value) {
    setCustomer((current) => ({ ...current, [key]: value }));
  }

  async function submitOrder(event) {
    event.preventDefault();
    setError('');
    if (!item) return;
    setSubmitting(true);
    try {
      const payload = {
        customer,
        orderType,
        address,
        notes,
        promoCode,
        item: {
          categoryId: item.categoryId,
          sizeId: item.sizeId,
          quantity: item.quantity,
          promoCode,
          instructions: item.instructions || notes,
          selections: item.selections
        }
      };
      const response = await api('/api/orders', { method: 'POST', body: JSON.stringify(payload) });
      setCart([]);
      navigate(`/success/order/${response.order.id}`);
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  if (!cart.length) {
    return (
      <section className="section container empty-checkout">
        <h1>Your cart is empty</h1>
        <p>Start with a category and build your meal gram by gram.</p>
        <Link className="btn primary" to="/#categories">Start order</Link>
      </section>
    );
  }

  return (
    <section className="section checkout-page">
      <div className="container section-head">
        <span className="eyebrow">Checkout</span>
        <h1>Review and confirm</h1>
      </div>
      <div className="container checkout-layout">
        <div className="checkout-card">
          <h2>Your order</h2>
          {cart.map((row) => (
            <article className="cart-item" key={row.id}>
              <div>
                <strong>{row.categoryName} · {row.sizeName}</strong>
                <p>{row.snapshot?.items?.map((item) => `${item.ingredient.emoji} ${item.ingredient.name} ${item.grams}g`).join(' · ')}</p>
                {row.instructions ? <small>Note: {row.instructions}</small> : null}
              </div>
              <div>
                <strong>{money(row.snapshot?.totalPrice)}</strong>
                <button type="button" onClick={() => setCart((items) => items.filter((item) => item.id !== row.id))}>Remove</button>
              </div>
            </article>
          ))}
          <label className="field">
            <span>Promo code</span>
            <input value={promoCode} onChange={(event) => setPromoCode(event.target.value.toUpperCase())} placeholder="FRESH10" />
          </label>
        </div>

        <form className="checkout-card" onSubmit={submitOrder}>
          <h2>Customer details</h2>
          <div className="toggle-row">
            {data.settings.pickup_enabled !== false ? <button className={orderType === 'pickup' ? 'selected' : ''} type="button" onClick={() => setOrderType('pickup')}>Pickup</button> : null}
            {data.settings.delivery_enabled !== false ? <button className={orderType === 'delivery' ? 'selected' : ''} type="button" onClick={() => setOrderType('delivery')}>Delivery</button> : null}
          </div>
          <label className="field"><span>Name</span><input required value={customer.name} onChange={(event) => updateCustomer('name', event.target.value)} /></label>
          <label className="field"><span>Phone</span><input required inputMode="tel" value={customer.phone} onChange={(event) => updateCustomer('phone', event.target.value)} /></label>
          <label className="field"><span>Email</span><input type="email" value={customer.email} onChange={(event) => updateCustomer('email', event.target.value)} /></label>
          {orderType === 'delivery' ? <label className="field"><span>Address</span><textarea required value={address} onChange={(event) => setAddress(event.target.value)} rows="3" /></label> : null}
          <label className="field"><span>Notes</span><textarea value={notes} onChange={(event) => setNotes(event.target.value)} rows="3" /></label>
          <div className="total-card">
            <span>Total</span>
            <strong>{money(total)}</strong>
          </div>
          {error ? <div className="alert error">{error}</div> : null}
          <button className="btn primary full" disabled={submitting || data.settings.ordering_enabled === false} type="submit">{submitting ? 'Sending...' : 'Confirm order'}</button>
        </form>
      </div>
    </section>
  );
}
