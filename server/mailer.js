const { Resend } = require('resend');

function getResend() {
  if (!process.env.RESEND_API_KEY) return null;
  return new Resend(process.env.RESEND_API_KEY);
}

function money(value) {
  return `${Math.round(Number(value || 0))} MAD`;
}

function layout(title, body) {
  return `
    <div style="font-family:Inter,Arial,sans-serif;background:#f8fafc;padding:28px;color:#0f172a">
      <div style="max-width:620px;margin:0 auto;background:#fff;border-radius:22px;overflow:hidden;border:1px solid #e2e8f0">
        <div style="background:#006D77;color:#fff;padding:22px 26px">
          <div style="font-size:26px;font-weight:800;letter-spacing:3px">GRAMO</div>
          <div style="opacity:.85">personalize every gram</div>
        </div>
        <div style="padding:26px">
          <h1 style="font-size:22px;margin:0 0 16px">${title}</h1>
          ${body}
        </div>
      </div>
    </div>`;
}

async function sendMail({ to, subject, html }) {
  const resend = getResend();
  if (!resend || !to) return { skipped: true };
  const from = process.env.MAIL_FROM || 'GRAMO <onboarding@resend.dev>';
  return resend.emails.send({ from, to, subject, html });
}

async function notifyOrder(order, calculation) {
  const restaurantEmail = process.env.ADMIN_EMAIL || process.env.RESTAURANT_EMAIL;
  const itemHtml = (calculation.items || []).map((item) => `
    <tr>
      <td style="padding:8px;border-bottom:1px solid #e2e8f0">${item.emoji || ''} ${item.ingredient_name}</td>
      <td style="padding:8px;border-bottom:1px solid #e2e8f0;text-align:right">${item.grams}g</td>
      <td style="padding:8px;border-bottom:1px solid #e2e8f0;text-align:right">${money(item.line_price)}</td>
    </tr>`).join('');
  const body = `
    <p>Your GRAMO order was received.</p>
    <p><strong>Order:</strong> ${order.category_name} · ${order.size_name}</p>
    <table style="width:100%;border-collapse:collapse;margin:14px 0">${itemHtml}</table>
    <p><strong>Total:</strong> ${money(order.total_price)} · ${Math.round(order.total_kcal || 0)} kcal</p>
    <p><strong>Status:</strong> ${order.status}</p>`;
  const customerPromise = order.customer_email
    ? sendMail({ to: order.customer_email, subject: 'Your GRAMO order is confirmed', html: layout('Order received', body) })
    : Promise.resolve({ skipped: true });
  const adminPromise = restaurantEmail
    ? sendMail({ to: restaurantEmail, subject: `New GRAMO order — ${money(order.total_price)}`, html: layout('New order', body) })
    : Promise.resolve({ skipped: true });
  return Promise.allSettled([customerPromise, adminPromise]);
}

async function notifyReservation(reservation) {
  const restaurantEmail = process.env.ADMIN_EMAIL || process.env.RESTAURANT_EMAIL;
  const body = `
    <p>Reservation request received.</p>
    <p><strong>Name:</strong> ${reservation.customer_name}</p>
    <p><strong>Date:</strong> ${reservation.reservation_date} at ${reservation.reservation_time}</p>
    <p><strong>Guests:</strong> ${reservation.guests}</p>
    <p><strong>Status:</strong> ${reservation.status}</p>`;
  const customerPromise = reservation.customer_email
    ? sendMail({ to: reservation.customer_email, subject: 'Your GRAMO reservation request', html: layout('Reservation received', body) })
    : Promise.resolve({ skipped: true });
  const adminPromise = restaurantEmail
    ? sendMail({ to: restaurantEmail, subject: `New GRAMO reservation — ${reservation.reservation_date}`, html: layout('New reservation', body) })
    : Promise.resolve({ skipped: true });
  return Promise.allSettled([customerPromise, adminPromise]);
}

module.exports = { notifyOrder, notifyReservation };
