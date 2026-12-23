// Store server: node serve.js  ->  http://127.0.0.1:8321
// Payments need STRIPE_SECRET_KEY and STRIPE_PUBLISHABLE_KEY environment variables. Never put keys in a file here.
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { CONFIG, PRODUCTS } = require('./config.js');
const { shippingFor } = require('./cart.js');

const PORT = process.env.PORT || 8321;
const SITE = process.env.SITE_URL || `http://127.0.0.1:${PORT}`;
const TYPES = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.png': 'image/png' };

async function stripe(route, form) {
  const res = await fetch(`https://api.stripe.com/v1/${route}`, {
    method: form ? 'POST' : 'GET',
    headers: { Authorization: `Bearer ${process.env.STRIPE_SECRET_KEY}`, 'Stripe-Version': '2026-03-25.dahlia' },
    body: form,
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error?.message || 'Stripe request failed');
  return data;
}

// Prices, shipping and eligibility come from config.js, never from the browser. Returns null for a bad order.
function sessionForm({ items, customer } = {}) {
  if (!Array.isArray(items) || !items.length || new Set(items.map((i) => i?.id)).size !== items.length) return null;
  const text = (k) => String(customer?.[k] ?? '').trim().slice(0, 120);
  if (text('country') !== 'US' || ['firstName', 'lastName', 'email', 'street', 'city', 'state', 'zip'].some((k) => !text(k))) return null;
  const form = new URLSearchParams({
    mode: 'payment',
    return_url: `${SITE}/#/order/{CHECKOUT_SESSION_ID}`,
    ui_mode: 'form',
    billing_address_collection: 'auto',
    'phone_number_collection[enabled]': 'false',
    'automatic_tax[enabled]': 'false',
    submit_type: 'auto',
    'shipping_address_collection[allowed_countries][0]': 'US',
    'name_collection[individual][enabled]': 'true',
    'name_collection[individual][optional]': 'true',
    integration_identifier: 'custom_embedded_web_0001',
    customer_email: text('email'),
    'metadata[phone]': text('phone'),
    'metadata[cart]': items.map((i) => `${i?.id}:${i?.qty}`).join(','), // how stock is counted later
  });
  let subtotal = 0;
  for (const [i, { id, qty }] of items.entries()) {
    const p = PRODUCTS.find((x) => x.id === id);
    if (!p?.sellable || p.soldOut || !Number.isInteger(qty) || qty < 1 || qty > p.stock) return null;
    form.set(`line_items[${i}][quantity]`, qty);
    form.set(`line_items[${i}][price_data][currency]`, 'usd');
    form.set(`line_items[${i}][price_data][unit_amount]`, p.priceCents);
    form.set(`line_items[${i}][price_data][product_data][name]`, p.billedAs);
    subtotal += p.priceCents * qty;
  }
  const shipping = shippingFor(subtotal, CONFIG);
  form.set('shipping_options[0][shipping_rate_data][type]', 'fixed_amount');
  form.set('shipping_options[0][shipping_rate_data][display_name]', shipping ? 'USA shipping' : 'Free USA shipping');
  form.set('shipping_options[0][shipping_rate_data][fixed_amount][amount]', shipping);
  form.set('shipping_options[0][shipping_rate_data][fixed_amount][currency]', 'usd');
  return form;
}

// Stripe is the record of sales, so no database: stock left = config count minus paid orders since stockCountedAt.
// shortcut: two shoppers paying at the same moment can oversell, and refunds do not add stock back; needs a database with reservations.
async function stockLeft() {
  const since = Math.floor(Date.parse(CONFIG.stockCountedAt) / 1000);
  if (!Number.isFinite(since)) throw new Error('stockCountedAt in config.js is not a valid date');
  const sold = {};
  let after = '';
  do {
    const page = await stripe(`checkout/sessions?status=complete&limit=100&created[gte]=${since}${after}`);
    for (const s of page.data.filter((x) => x.payment_status === 'paid')) {
      for (const [id, qty] of (s.metadata?.cart || '').split(',').map((part) => part.split(':'))) sold[id] = (sold[id] || 0) + Number(qty);
    }
    after = page.has_more ? `&starting_after=${page.data.at(-1).id}` : '';
  } while (after);
  return Object.fromEntries(PRODUCTS.map((p) => [p.id, Math.max(0, p.stock - (sold[p.id] || 0))]));
}

// Stripe calls /api/webhook after a payment; the order is then emailed through Resend (plain HTTPS, since hosts often block SMTP).
function signedByStripe(raw, header) {
  const parts = String(header || '').split(',').map((part) => part.split('='));
  const t = parts.find(([k]) => k === 't')?.[1];
  if (!t || Math.abs(Date.now() / 1000 - t) > 300) return false;
  const expected = Buffer.from(crypto.createHmac('sha256', process.env.STRIPE_WEBHOOK_SECRET).update(`${t}.`).update(raw).digest('hex'));
  return parts.some(([k, v]) => k === 'v1' && v?.length === expected.length && crypto.timingSafeEqual(Buffer.from(v), expected));
}

const lineItems = async (id) => (await stripe(`checkout/sessions/${id}/line_items?limit=100`)).data;
const dollars = (cents) => `$${(cents / 100).toFixed(2)}`;

async function emailOrder(id) {
  const s = await stripe(`checkout/sessions/${id}`);
  if (s.payment_status !== 'paid') return;
  const ship = s.collected_information?.shipping_details ?? s.shipping_details;
  const a = ship?.address ?? {};
  const text = [
    `Order ${s.id}`,
    '',
    'ITEMS',
    ...(await lineItems(id)).map((l) => `${l.quantity} x ${l.description}  ${dollars(l.amount_subtotal)}`),
    '',
    `Shipping: ${dollars(s.total_details.amount_shipping)}`,
    `Total paid: ${dollars(s.amount_total)}`,
    '',
    'SHIP TO',
    ship?.name ?? s.customer_details?.name,
    a.line1,
    a.line2,
    `${a.city}, ${a.state} ${a.postal_code}`,
    a.country,
    '',
    `Email: ${s.customer_details?.email}`,
    s.metadata?.phone && `Phone: ${s.metadata.phone}`,
  ].filter((line) => typeof line === 'string').join('\n');
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    // the idempotency key stops a repeated Stripe delivery from sending a second email
    headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'Content-Type': 'application/json', 'Idempotency-Key': s.id },
    body: JSON.stringify({
      from: process.env.ORDER_EMAIL_FROM || 'NELOLABS <onboarding@resend.dev>',
      to: process.env.ORDER_EMAIL || 'nlcorptn@gmail.com',
      subject: `${s.livemode ? '' : '[TEST] '}New order ${dollars(s.amount_total)}`,
      text,
    }),
  });
  if (!res.ok) throw new Error(`Order email failed (${res.status}): ${await res.text()}`);
}

async function webhook(req) {
  const { STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET, RESEND_API_KEY } = process.env;
  if (!STRIPE_SECRET_KEY || !STRIPE_WEBHOOK_SECRET || !RESEND_API_KEY) return [503, { error: 'Order email is not configured' }];
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > 500000) return [413, { error: 'Too large' }];
    chunks.push(chunk);
  }
  const raw = Buffer.concat(chunks);
  if (!signedByStripe(raw, req.headers['stripe-signature'])) return [400, { error: 'Bad signature' }];
  const event = JSON.parse(raw);
  // an error here answers 502, so Stripe retries later
  if (['checkout.session.completed', 'checkout.session.async_payment_succeeded'].includes(event.type)) await emailOrder(event.data.object.id);
  return [200, { received: true }];
}

let cache = { at: 0 };
async function api(req, url) {
  if (req.method === 'POST' && url === '/api/webhook') return webhook(req);
  if (!process.env.STRIPE_SECRET_KEY || !process.env.STRIPE_PUBLISHABLE_KEY) return [503, { error: 'Payments are not configured' }];
  if (req.method === 'GET' && url === '/api/stock') {
    if (Date.now() - cache.at > 30000) cache = { at: Date.now(), left: await stockLeft() };
    return [200, cache.left];
  }
  if (req.method === 'POST' && url === '/api/checkout') {
    let body = '';
    for await (const chunk of req) {
      body += chunk;
      if (body.length > 10000) return [413, { error: 'Order too large' }];
    }
    let order, form;
    try { order = JSON.parse(body); form = sessionForm(order); } catch { form = null; }
    if (!form) return [400, { error: 'Order not accepted' }];
    const left = await stockLeft();
    if (order.items.some((i) => i.qty > left[i.id])) return [409, { error: 'Not enough stock' }];
    return [200, { client_secret: (await stripe('checkout/sessions', form)).client_secret, publishableKey: process.env.STRIPE_PUBLISHABLE_KEY }];
  }
  const id = req.method === 'GET' && url.match(/^\/api\/checkout\/(cs_\w+)$/)?.[1];
  if (!id) return [404, { error: 'Not found' }];
  const s = await stripe(`checkout/sessions/${id}`);
  return [200, {
    paid: s.payment_status === 'paid',
    id: s.id,
    email: s.customer_details?.email,
    items: (await lineItems(id)).map((l) => ({ name: l.description, qty: l.quantity, lineCents: l.amount_subtotal })),
    subtotalCents: s.amount_subtotal,
    shippingCents: s.total_details.amount_shipping,
    taxCents: s.total_details.amount_tax,
    totalCents: s.amount_total,
  }];
}

async function handle(req, res) {
  const url = req.url.split('?')[0];
  if (url.startsWith('/api/')) {
    let status, data;
    try { [status, data] = await api(req, url); } catch (e) {
      console.error(e.message);
      [status, data] = [502, { error: 'Payment service unavailable' }];
    }
    return res.writeHead(status, { 'Content-Type': 'application/json' }).end(JSON.stringify(data));
  }
  const file = path.join(__dirname, url.slice(1) || 'index.html');
  const type = TYPES[path.extname(file)];
  if (!file.startsWith(__dirname + path.sep) || !type || ['serve.js', 'test.js', 'test-server.js'].includes(path.basename(file))) return res.writeHead(404).end();
  fs.readFile(file, (err, data) => {
    if (err) return res.writeHead(404).end();
    res.writeHead(200, { 'Content-Type': `${type}; charset=utf-8` }).end(data);
  });
}

if (require.main === module) http.createServer(handle).listen(PORT, process.env.HOST || '127.0.0.1', () => console.log(`http://127.0.0.1:${PORT}`));
module.exports = { handle, sessionForm };
