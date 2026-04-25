import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useGramo } from '../main.jsx';
import { api } from '../lib/api';

function todayIso() {
  return new Date().toISOString().slice(0, 10);
}

export default function ReservationPage() {
  const navigate = useNavigate();
  const { data } = useGramo();
  const settings = data.settings;
  const slots = useMemo(() => Array.isArray(settings.reservation_slots) ? settings.reservation_slots : ['12:00', '12:30', '13:00', '19:00', '19:30', '20:00'], [settings.reservation_slots]);
  const [form, setForm] = useState({ customerName: '', customerPhone: '', customerEmail: '', reservationDate: todayIso(), reservationTime: slots[0] || '12:00', guests: settings.min_guests || 1, message: '' });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  function update(key, value) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  async function submit(event) {
    event.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const response = await api('/api/reservations', { method: 'POST', body: JSON.stringify(form) });
      navigate(`/success/reservation/${response.reservation.id}`);
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  if (settings.reservations_enabled === false) {
    return <section className="section container"><div className="notice-card"><h1>Reservations are closed</h1><p>{settings.reservation_closed_message}</p></div></section>;
  }

  return (
    <section className="section reservation-page">
      <div className="container reservation-layout">
        <div className="reservation-copy">
          <span className="eyebrow">Reserve</span>
          <h1>Book your GRAMO table</h1>
          <p>Choose a day, time, and number of guests. We will respond with confirmation.</p>
          <div className="timeline">
            <span>1. Request</span>
            <span>2. Confirmation</span>
            <span>3. Table ready</span>
          </div>
        </div>
        <form className="form-card" onSubmit={submit}>
          <label className="field"><span>Date</span><input type="date" min={todayIso()} value={form.reservationDate} onChange={(event) => update('reservationDate', event.target.value)} required /></label>
          <div className="field"><span>Time</span><div className="slot-grid">{slots.map((slot) => <button key={slot} type="button" className={form.reservationTime === slot ? 'selected' : ''} onClick={() => update('reservationTime', slot)}>{slot}</button>)}</div></div>
          <div className="field"><span>Guests</span><div className="guest-stepper"><button type="button" onClick={() => update('guests', Math.max(Number(settings.min_guests || 1), Number(form.guests) - 1))}>-</button><strong>{form.guests}</strong><button type="button" onClick={() => update('guests', Math.min(Number(settings.max_guests || 12), Number(form.guests) + 1))}>+</button></div></div>
          <label className="field"><span>Name</span><input required value={form.customerName} onChange={(event) => update('customerName', event.target.value)} /></label>
          <label className="field"><span>Phone</span><input required inputMode="tel" value={form.customerPhone} onChange={(event) => update('customerPhone', event.target.value)} /></label>
          <label className="field"><span>Email</span><input type="email" value={form.customerEmail} onChange={(event) => update('customerEmail', event.target.value)} /></label>
          <label className="field"><span>Message</span><textarea rows="3" value={form.message} onChange={(event) => update('message', event.target.value)} /></label>
          {error ? <div className="alert error">{error}</div> : null}
          <button className="btn primary full" disabled={submitting} type="submit">{submitting ? 'Sending...' : 'Request reservation'}</button>
        </form>
      </div>
    </section>
  );
}
