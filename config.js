// Everything to fill in before launch.
const CONFIG = {
  supportEmail: 'nelocustomersupport@gmail.com',
  social: [], // e.g. [{ label: 'Instagram', url: 'https://...' }]

  // When you last counted your stock. Paid orders after this are subtracted automatically.
  // When you restock or recount: update the numbers below AND set this to the current date and time.
  stockCountedAt: '2026-12-17T00:00:00Z',

  saleEnds: '2026-12-31T23:59:00-08:00', // sale prices and banner end at this moment (-08:00 is Pacific time); '' turns the sale off
  shippingCents: 1200, // flat rate under the free-shipping amount, United States only
  freeShippingCents: 10000, // orders of this subtotal or more ship free

  // Server URL that creates a hosted checkout session (serve.js provides it). null disables Place Order.
  // POST {items:[{id,qty}], customer} -> {url}
  // GET <url>/<orderId> -> {paid, id, email, items:[{name,qty,lineCents}], subtotalCents, shippingCents, taxCents, totalCents}
  // The server MUST recompute prices and re-check eligibility; the browser can be edited.
  checkoutEndpoint: '/api/checkout',
};

// Photos that are .jpg instead of .webp.
const JPG = ['nad-500mg', 'sermorelin-5mg', 'tirzepatide-10mg', 'reta-10mg'];

// STOCK: the last number on each product line is how many you had at stockCountedAt. 0 left shows Sold Out.
// The two numbers before stock are the regular price and the sale price, in dollars. The sale price applies until saleEnds.
// Categories are a first pass: confirm before launch. List order is the order shown.
// status 'research' shows the research-use-only label. Set sellable: true only after legal and payment-provider verification.
const PRODUCTS = [
  ['Tirzepatide', '10mg', 'Diet', 70, 55, 10],
  ['NL-3 RT', '10mg', 'Diet', 90, 60, 10, { id: 'reta-10mg', aliases: 'reta retatrutide', billedAs: 'Retatrutide 10mg' }],
  ['Tesamorelin', '10mg', 'Diet', 100, 80, 10],
  ['GHKcu', '50mg', 'Skin', 75, 50, 10],
  ['MT-1', '10mg', 'Skin', 55, 45, 10],
  ['MT-2', '10mg', 'Skin', 55, 45, 10],
  ['NAD+', '500mg', 'Healing', 100, 80, 10],
  ['Sermorelin', '5mg', 'Healing', 100, 75, 10],
  ['BPC-157', '10mg', 'Healing', 75, 60, 10],
  ['MOTS-c', '10mg', 'Diet', 95, 80, 10],
  ['TB-500', '10mg', 'Healing', 95, 80, 10],
  ['Semax', '10mg', 'Healing', 70, 50, 10],
  ['Semaglutide', '10mg', 'Diet', 75, 55, 10],
  ['IGF-1 LR3', '1000mcg', 'Healing', 115, 90, 10],
  ['Glutathione', '600mcg', 'Skin', 65, 50, 10],
  ['Ipamorelin', '10mg', 'Healing', 55, 45, 10],
  ['Epithalon', '10mg', 'Skin', 60, 50, 10],
  ['Bac water', '10ml', 'Healing', 20, 15, 10],
// Optional last item: { id (keeps the photo file name), aliases (extra search words), billedAs (the name Stripe shows) }.
].map(([compound, amount, category, regular, sale, stock, extra = {}]) => {
  const id = extra.id ?? `${compound} ${amount}`.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  return {
    id,
    name: `${compound} ${amount}`,
    aliases: extra.aliases ?? '',
    billedAs: extra.billedAs ?? `${compound} ${amount}`,
    category,
    regularCents: regular * 100,
    get onSale() { return Date.now() < Date.parse(CONFIG.saleEnds); },
    get priceCents() { return (this.onSale ? sale : regular) * 100; },
    status: 'research',
    sellable: false,
    stock,
    get soldOut() { return this.stock === 0; },
    specs: { Amount: amount, Form: 'To be confirmed', Purity: 'To be confirmed', Storage: 'To be confirmed' },
    info: 'Supplied for in-vitro laboratory research only. Not for human or veterinary consumption.',
    image: `images/${id}.${JPG.includes(id) ? 'jpg' : 'webp'}`, // photos live in the images folder, named after the product id
  };
});

if (typeof module !== 'undefined') module.exports = { CONFIG, PRODUCTS };
