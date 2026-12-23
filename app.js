const main = document.getElementById('main');
const money = (cents) => (cents / 100).toLocaleString('en-US', { style: 'currency', currency: 'USD' });
const CATEGORIES = {
  skin: ['Skin', 'Research peptides in our Skin collection.'],
  healing: ['Healing', 'Research peptides in our Healing collection.'],
  diet: ['Diet', 'Research peptides in our Diet collection.'],
};

// Storage can be blocked (private mode); the cart then lasts for this visit only.
const store = {
  get(k) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch { /* memory only */ } },
};
let cart = loadCart(store.get('nelo-cart'), PRODUCTS);

function updateCount() {
  document.getElementById('count').textContent = Object.values(cart).reduce((a, b) => a + b, 0);
}
function setQty(id, qty) {
  if (qty < 1) delete cart[id];
  else cart[id] = clampQty(qty, PRODUCTS.find((p) => p.id === id).stock);
  store.set('nelo-cart', JSON.stringify(cart));
  updateCount();
}

// Placeholder vial artwork, used until a product has a photo.
const TINTS = { Skin: '#dfe8e1', Healing: '#e3e6e4', Diet: '#e9e7dc' };
function picture(p) {
  if (p.image) return p.image;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400"><rect width="400" height="400" fill="#f3f2ee"/><ellipse cx="200" cy="338" rx="88" ry="12" fill="#e2e0da"/><rect x="164" y="66" width="72" height="34" rx="6" fill="#2f5d46"/><rect x="174" y="100" width="52" height="28" fill="#cfd4d1"/><rect x="136" y="124" width="128" height="214" rx="22" fill="#fff" stroke="#cfd4d1" stroke-width="3"/><rect x="138" y="180" width="124" height="104" fill="${TINTS[p.category]}"/><g font-family="Arial,sans-serif" text-anchor="middle" fill="#202522"><text x="200" y="216" font-size="17" letter-spacing="3">NELOLABS</text><text x="200" y="244" font-size="13">${p.name}</text><text x="200" y="266" font-size="10" fill="#5f6662">RESEARCH USE ONLY</text></g></svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

const ruo = (p) => (p.status === 'research' ? '<span class="badge">Research use only</span>' : '');

const button = (p) => p.soldOut
  ? '<button class="btn" disabled>Sold Out</button>'
  : `<button class="btn add" data-id="${p.id}" aria-label="${cart[p.id] ? 'View Cart' : 'Add to Cart'}: ${p.name}">${cart[p.id] ? 'View Cart' : 'Add to Cart'}</button>`;

const price = (p) => p.onSale
  ? `<p class="price"><del><span class="sr">Regular price </span>${money(p.regularCents)}</del> <span class="sr">Sale price </span><span class="deal">${money(p.priceCents)}</span> <span class="save">Save ${money(p.regularCents - p.priceCents).replace('.00', '')}</span></p>`
  : `<p class="price">${money(p.priceCents)}</p>`;

const card = (p) => `<li class="card">
  <a href="#/product/${p.id}">
    <img src="${picture(p)}" alt="${p.name}" width="400" height="400" loading="lazy">
    <h3>${p.name}</h3>
    <p class="muted">${p.category} · Research use only</p>
    ${price(p)}
  </a>
  ${button(p)}
</li>`;

const grid = (list) => `<ul class="grid">${list.map(card).join('')}</ul>`;

function home() {
  main.innerHTML = `
    <h1 class="sr">NELOLABS research peptide catalog</h1>
    <label class="search">
      <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m16 16 5 5"/></svg>
      <span class="sr">Search products</span>
      <input id="q" type="search" placeholder="Search products..." autocomplete="off">
    </label>
    <p id="status" class="sr" role="status"></p>
    <div id="results">${grid(PRODUCTS)}</div>`;
  document.getElementById('q').addEventListener('input', (e) => {
    const q = e.target.value.trim().toLowerCase();
    const found = PRODUCTS.filter((p) => `${p.name} ${p.category} ${p.aliases}`.toLowerCase().includes(q));
    document.getElementById('results').innerHTML = found.length
      ? grid(found)
      : '<p class="empty">No products match your search. Try a product name or a category such as Skin.</p>';
    document.getElementById('status').textContent = `${found.length} products shown`;
  });
}

function category(key) {
  const [name, intro] = CATEGORIES[key];
  main.innerHTML = `<h1>${name}</h1><p class="muted">${intro}</p>${grid(PRODUCTS.filter((p) => p.category === name))}`;
}

function product(p) {
  main.innerHTML = `<div class="product">
    <img src="${picture(p)}" alt="${p.name}" width="400" height="400">
    <div>
      <p class="muted"><a href="#/${p.category.toLowerCase()}">${p.category}</a></p>
      <h1>${p.name}</h1>
      ${ruo(p)}
      ${price(p)}
      <label class="qtyfield">Quantity <input id="qty" type="number" min="1" max="${p.stock}" value="${cart[p.id] || 1}" ${cart[p.id] || p.soldOut ? 'disabled' : ''}></label>
      ${button(p)}
      <h2>Specifications</h2>
      <dl>${Object.entries(p.specs).map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('')}</dl>
      <h2>Product information</h2>
      <p>${p.info}</p>
    </div>
  </div>`;
}

// Display only: serve.js computes what is actually charged.
function summary(lines) {
  const sub = lines.reduce((a, l) => a + l.lineCents, 0);
  const ship = shippingFor(sub, CONFIG);
  const goal = CONFIG.freeShippingCents;
  return `<div class="meter"><p>${ship ? `Add <strong>${money(goal - sub)}</strong> more for free shipping` : 'You have free shipping'}</p>
    <div role="progressbar" aria-label="Progress to free shipping" aria-valuemin="0" aria-valuemax="${goal / 100}" aria-valuenow="${Math.min(sub, goal) / 100}"><span style="width:${Math.min(100, (sub / goal) * 100)}%"></span></div></div>
  <dl class="totals">
    <dt>Subtotal</dt><dd>${money(sub)}</dd>
    <dt>Shipping</dt><dd>${ship ? money(ship) : 'Free'}</dd>
    <dt>Taxes</dt><dd>${money(0)}</dd>
    <dt class="total">Total</dt><dd class="total">${money(sub + ship)}</dd>
  </dl>`;
}

const emptyCart = '<h1>Your cart</h1><p class="empty">Your cart is empty.</p><p><a class="btn inline" href="#/">Continue shopping</a></p>';

function cartPage() {
  const lines = cartLines(cart, PRODUCTS);
  if (!lines.length) { main.innerHTML = emptyCart; return; }
  main.innerHTML = `<h1>Your cart</h1><div class="split">
    <ul class="lines">${lines.map(({ product: p, qty, lineCents }) => `<li>
      <img src="${picture(p)}" alt="" width="96" height="96">
      <div><a href="#/product/${p.id}">${p.name}</a><p class="muted">${money(p.priceCents)} each</p>
        <button class="text" data-remove="${p.id}" aria-label="Remove ${p.name}">Remove</button></div>
      <div class="stepper">
        <button data-step="-1" data-for="${p.id}" aria-label="Decrease quantity of ${p.name}" ${qty <= 1 ? 'disabled' : ''}>−</button>
        <input type="number" min="1" max="${p.stock}" value="${qty}" data-qty="${p.id}" aria-label="Quantity of ${p.name}">
        <button data-step="1" data-for="${p.id}" aria-label="Increase quantity of ${p.name}" ${qty >= p.stock ? 'disabled' : ''}>+</button>
      </div>
      <strong>${money(lineCents)}</strong>
    </li>`).join('')}</ul>
    <aside class="panel"><h2>Order summary</h2>${summary(lines)}
      <a class="btn" href="#/checkout">Checkout</a>
      <a class="center" href="#/">Continue shopping</a>
    </aside></div>`;
}

const field = (name, label, auto, type = 'text', required = true) =>
  `<label>${label}${required ? '' : ' (optional)'}<input name="${name}" type="${type}" autocomplete="${auto}" maxlength="120" ${required ? 'required' : ''}></label>`;

const stripeAppearance = {
  theme: 'stripe',
  labels: 'auto',
  inputs: 'spaced',
  variables: { borderRadius: '4px', colorBackground: '#ffffff', colorDanger: '#df1b41', colorPrimary: '#0570de', colorSuccess: '#00c853', colorText: '#30313d', fontFamily: 'default', fontSizeBase: '16px', spacingUnit: '4px' },
};

async function payment(clientSecret, publishableKey) {
  main.innerHTML = '<h1>Payment</h1><div id="checkout-form"></div><p><a href="#/cart">Back to cart</a></p>';
  try {
    const stripe = Stripe(publishableKey);
    const sdk = stripe.initCheckoutFormSdk({ clientSecret, appearance: stripeAppearance });
    const form = sdk.createForm({ layout: 'expanded' });
    form.mount('#checkout-form');
    const loaded = await sdk.loadActions();
    if (loaded.type === 'success') {
      form.on('confirm', async (event) => {
        try { await loaded.actions.confirm({ formConfirmEvent: event }); } catch (error) { console.error('Payment confirmation error:', error); }
      });
    }
  } catch {
    checkout();
    document.getElementById('msg').textContent = 'The payment form could not load. You have not been charged. Please try again.';
  }
}

function checkout() {
  const lines = cartLines(cart, PRODUCTS);
  if (!lines.length) { main.innerHTML = emptyCart; return; }
  const open = canCheckout(lines, CONFIG.checkoutEndpoint);
  const why = !CONFIG.checkoutEndpoint
    ? 'Online payment is not available yet, so orders cannot be placed.'
    : 'Your cart has products that are not yet approved for online sale.';
  main.innerHTML = `<h1>Checkout</h1><form id="order" class="split"><div>
    <fieldset><legend>Customer information</legend><div class="fields">
      ${field('firstName', 'First name', 'given-name')}${field('lastName', 'Last name', 'family-name')}
      ${field('email', 'Email address', 'email', 'email')}${field('phone', 'Phone number', 'tel', 'tel', false)}
    </div></fieldset>
    <fieldset><legend>Shipping information</legend><div class="fields">
      ${field('street', 'Street address', 'address-line1')}${field('unit', 'Apartment or suite', 'address-line2', 'text', false)}
      ${field('city', 'City', 'address-level2')}${field('state', 'State', 'address-level1')}
      ${field('zip', 'ZIP code', 'postal-code')}
      <label>Country<select name="country" autocomplete="country"><option value="US">United States</option></select></label>
    </div></fieldset>
    <fieldset><legend>Payment</legend><p>Payment details are entered on our Stripe's secure form after you click Place Order. NELOLABS never sees your card number.</p></fieldset>
  </div>
  <aside class="panel"><h2>Order summary</h2>
    <ul class="mini">${lines.map(({ product: p, qty, lineCents }) => `<li><img src="${picture(p)}" alt="" width="56" height="56">
      <span>${p.name}<br><small class="muted">${qty} × ${money(p.priceCents)}</small></span><span>${money(lineCents)}</span></li>`).join('')}</ul>
    ${summary(lines)}
    <button class="btn" ${open ? '' : 'disabled'}>Place Order</button>
    <p id="msg" role="alert">${open ? '' : why}</p>
  </aside></form>`;

  document.getElementById('order').addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!canCheckout(cartLines(cart, PRODUCTS), CONFIG.checkoutEndpoint)) return;
    const btn = e.target.querySelector('button.btn');
    btn.disabled = true;
    try {
      const res = await fetch(CONFIG.checkoutEndpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ items: Object.entries(cart).map(([id, qty]) => ({ id, qty })), customer: Object.fromEntries(new FormData(e.target)) }),
      });
      if (res.status === 409) {
        btn.disabled = false;
        document.getElementById('msg').textContent = 'Some items no longer have enough stock. You have not been charged. Refresh the page to update your cart.';
        return;
      }
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.client_secret) throw new Error(data.error || `server answered ${res.status}`);
      const { client_secret: clientSecret, publishableKey } = data;
      await payment(clientSecret, publishableKey);
    } catch (err) {
      btn.disabled = false;
      document.getElementById('msg').textContent = `We could not start payment (${err.message}). You have not been charged. Please try again or contact support.`;
    }
  });
}

// Shows a confirmation only when the server says the order is paid.
async function order(id) {
  main.innerHTML = '<h1>Order status</h1><p role="status">Checking your order…</p>';
  const route = location.hash;
  let html;
  try {
    if (!CONFIG.checkoutEndpoint) throw new Error('no server');
    const res = await fetch(`${CONFIG.checkoutEndpoint}/${encodeURIComponent(id)}`);
    const o = await res.json();
    if (!res.ok || o.paid !== true) throw new Error('unpaid');
    const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
    html = `<h1>Thank you for your order</h1><p>Order <strong>${esc(o.id)}</strong>. A confirmation goes to ${esc(o.email)}.</p>
      <div class="panel"><dl class="totals">${o.items.map((i) => `<dt>${esc(i.qty)} × ${esc(i.name)}</dt><dd>${money(i.lineCents)}</dd>`).join('')}
      <dt>Subtotal</dt><dd>${money(o.subtotalCents)}</dd><dt>Shipping</dt><dd>${money(o.shippingCents)}</dd><dt>Taxes</dt><dd>${money(o.taxCents)}</dd>
      <dt class="total">Total</dt><dd class="total">${money(o.totalCents)}</dd></dl></div>`;
    cart = {};
    store.set('nelo-cart', '{}');
    updateCount();
  } catch {
    html = '<h1>Order not confirmed</h1><p>We could not confirm a paid order. Please contact <a href="#/support">customer support</a> before trying again.</p>';
  }
  if (location.hash === route) main.innerHTML = html;
}

const mail = `<a href="mailto:${CONFIG.supportEmail}">${CONFIG.supportEmail}</a>`;

// Policy text is a starting draft: have a lawyer review it before launch.
const PAGES = {
  support: `<h1>Customer Support</h1><p>Questions about a product or order? Email us at ${mail}.</p>`,
  privacy: `<h1>Privacy Policy</h1>
    <p>Your cart and your age confirmation are stored in your own browser. Checkout details are sent only when you place an order, to process payment and delivery.</p>
    <p>NELOLABS does not sell your personal information. To ask about your data, email ${mail}.</p>`,
  terms: `<h1>Terms &amp; RUO Agreement</h1>
    <p>You must be 21 or older to use this site.</p>
    <p>All products are supplied strictly for in-vitro laboratory research. They are not for human or veterinary consumption, and are not drugs, foods, cosmetics or dietary supplements.</p>
    <p>You agree to handle products only in a suitable laboratory setting and to follow all laws that apply to you.</p>
    <p>No statement on this site has been evaluated by the FDA. Nothing here is medical advice.</p>`,
  shipping: `<h1>Shipping and Returns</h1><p>We ship within the United States only, for ${money(CONFIG.shippingCents)} per order, or free on orders of ${money(CONFIG.freeShippingCents)} or more. Delivery times and the return policy will be published before ordering opens. Email ${mail} with questions.</p>`,
};

function render() {
  const [, a = '', b] = location.hash.split('/');
  const item = a === 'product' && PRODUCTS.find((p) => p.id === b);
  if (!a) home();
  else if (Object.hasOwn(CATEGORIES, a)) category(a);
  else if (item) product(item);
  else if (a === 'cart') cartPage();
  else if (a === 'checkout') checkout();
  else if (a === 'order' && b) order(b);
  else if (Object.hasOwn(PAGES, a)) main.innerHTML = `<div class="prose">${PAGES[a]}</div>`;
  else main.innerHTML = '<h1>Page not found</h1><p><a href="#/">Return home</a></p>';
  document.title = a ? `${main.querySelector('h1').textContent} · NELOLABS` : 'NELOLABS';
  document.querySelectorAll('header nav a').forEach((l) => l.toggleAttribute('aria-current', l.hash === `#/${a}`));
}

// Re-draw the cart after a change, keeping keyboard focus on the same control.
function redrawCart(selector) {
  cartPage();
  (main.querySelector(`${selector}:not(:disabled)`) || main).focus();
}

main.addEventListener('click', (e) => {
  const btn = e.target.closest('button');
  if (!btn) return;
  const { id, remove, step, for: target } = btn.dataset;
  if (id) {
    if (cart[id]) { location.hash = '#/cart'; return; }
    const qty = document.getElementById('qty');
    setQty(id, qty ? qty.value : 1);
    if (qty) { qty.value = cart[id]; qty.disabled = true; }
    btn.textContent = 'View Cart';
    btn.setAttribute('aria-label', btn.getAttribute('aria-label').replace('Add to Cart', 'View Cart'));
  } else if (remove) {
    setQty(remove, 0);
    redrawCart('[data-remove]');
  } else if (step) {
    setQty(target, cart[target] + Number(step));
    redrawCart(`[data-step="${step}"][data-for="${target}"]`);
  }
});
main.addEventListener('change', (e) => {
  const id = e.target.dataset.qty;
  if (id) { setQty(id, clampQty(e.target.value)); redrawCart(`[data-qty="${id}"]`); }
});

document.querySelector('.skip').addEventListener('click', (e) => { e.preventDefault(); main.focus(); });
window.addEventListener('hashchange', () => { render(); window.scrollTo(0, 0); main.focus({ preventScroll: true }); });
window.addEventListener('storage', () => {
  cart = loadCart(store.get('nelo-cart'), PRODUCTS);
  updateCount();
  if (!location.hash.startsWith('#/checkout')) render();
});

document.getElementById('contact').insertAdjacentHTML('beforeend',
  mail + CONFIG.social.map((s) => `<a href="${s.url}" rel="noopener" target="_blank">${s.label}</a>`).join(''));

// 21+ gate. The Terms page stays readable so the agreement can be reviewed first.
const gate = document.getElementById('gate');
let entered = store.get('nelo-21-v2') === 'yes';
const needGate = () => !entered && location.hash !== '#/terms';
gate.addEventListener('cancel', (e) => e.preventDefault());
gate.addEventListener('close', () => { if (needGate()) gate.showModal(); });
const enter = document.getElementById('enter');
const boxes = [...gate.querySelectorAll('input[type="checkbox"]')];
const ticked = () => boxes.every((b) => b.checked);
gate.addEventListener('change', () => { enter.disabled = !ticked(); });
enter.disabled = !ticked(); // a reload can restore the ticks
enter.addEventListener('click', () => { if (!ticked()) return; entered = true; store.set('nelo-21-v2', 'yes'); gate.close(); });
// Browsers only let a script close tabs it opened itself, so otherwise leave the site.
document.getElementById('leave').addEventListener('click', () => { window.close(); location.replace('about:blank'); });

updateCount();
render();
if (needGate()) gate.showModal();

// Live stock from the store server; without one, the counts in config.js are shown.
fetch('/api/stock').then((r) => (r.ok ? r.json() : null)).then((left) => {
  if (!left) return;
  for (const p of PRODUCTS) if (Number.isInteger(left[p.id])) p.stock = left[p.id];
  cart = loadCart(JSON.stringify(cart), PRODUCTS);
  updateCount();
  if (!/^#\/(checkout|order)/.test(location.hash)) render(); // never wipe a half-filled form
}).catch(() => {});

function tickSale() {
  const left = Math.floor((Date.parse(CONFIG.saleEnds) - Date.now()) / 1000);
  const banner = document.getElementById('sale');
  const justEnded = !banner.hidden && !(left > 0);
  banner.hidden = !(left > 0);
  if (justEnded && !/^#\/(checkout|order)/.test(location.hash)) render(); // put regular prices back
  if (!(left > 0)) return;
  const two = (n) => String(n).padStart(2, '0');
  document.getElementById('countdown').textContent = `${Math.floor(left / 86400)}d ${two(Math.floor(left / 3600) % 24)}h ${two(Math.floor(left / 60) % 60)}m ${two(left % 60)}s`;
  setTimeout(tickSale, 1000);
}
tickSale();
