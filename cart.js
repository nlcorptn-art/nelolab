// Cart rules, kept free of the DOM so test.js can run them. A cart is {productId: quantity}.
const clampQty = (q, max = 99) => Math.min(max, Math.max(1, Math.floor(Number(q)) || 1));

// Stored data is untrusted: drop unknown ids and bad quantities.
function loadCart(json, products) {
  let raw;
  try { raw = JSON.parse(json); } catch { return {}; }
  const cart = {};
  for (const p of products) {
    if (!p.soldOut && raw && Object.hasOwn(raw, p.id) && raw[p.id] > 0) cart[p.id] = clampQty(raw[p.id], p.stock);
  }
  return cart;
}

const cartLines = (cart, products) =>
  products.filter((p) => cart[p.id]).map((p) => ({ product: p, qty: cart[p.id], lineCents: p.priceCents * cart[p.id] }));

const canCheckout = (lines, endpoint) => Boolean(endpoint) && lines.length > 0 && lines.every((l) => l.product.sellable);

// Subtotal at or above the free-shipping amount ships free. One rule, shared by the page, the server and the tests.
const shippingFor = (subtotalCents, cfg) => (subtotalCents >= cfg.freeShippingCents ? 0 : cfg.shippingCents);

if (typeof module !== 'undefined') module.exports = { loadCart, cartLines, canCheckout, clampQty, shippingFor };
