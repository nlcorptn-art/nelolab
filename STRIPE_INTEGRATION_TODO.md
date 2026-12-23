# Stripe integration: what is left

## Values to replace

None. `mode` (`payment`), `return_url` and `line_items` already hold real values (prices come from `config.js`).

## Configured parameters

Set in [serve.js](serve.js), in `sessionForm()`:

| Parameter | Value |
|-----------|-------|
| ui_mode | form |
| billing_address_collection | auto |
| phone_number_collection | enabled: false |
| automatic_tax | enabled: false |
| submit_type | auto |
| shipping_address_collection | allowed_countries: US |
| name_collection | individual: enabled, optional |
| integration_identifier | custom_embedded_web_0001 |
| Stripe API version | 2026-03-25.dahlia (header in `stripe()`) |

`payment_method_collection` is left out because `mode` is `payment`.

## Changes to the existing session call

- Removed `success_url` (`SITE_URL/#/order/{CHECKOUT_SESSION_ID}`). It became `return_url` with the same value.
- Removed `cancel_url` (`SITE_URL/#/checkout`). The embedded form has no cancel page; "Back to cart" is a link on the payment page.
- Kept `customer_email`, `metadata[cart]`, `line_items` and `shipping_options`.
- Removed `payment_intent_data[shipping]` (name, phone and address from our own form), because Stripe's form now collects the shipping address itself.

## Please check

- Not yet tried against real Stripe: confirm `shipping_options` appears in a test order: $12 under $100, free at $100 or more.

## Setup

Environment variables (set in Render, never in a file):

- `STRIPE_SECRET_KEY` (`sk_test_...`, then `sk_live_...`)
- `STRIPE_PUBLISHABLE_KEY` (`pk_test_...`, then `pk_live_...`)
- `SITE_URL` (your address, no trailing slash)
- `HOST` (`0.0.0.0` on a host)

Files: `serve.js` (server and Stripe calls), `app.js` (checkout page and embedded form), `index.html` (loads Stripe.js from Stripe), `config.js` (products, prices, stock, shipping).

## Flow

1. Shopper fills the checkout form and clicks Place Order.
2. `POST /api/checkout` checks prices, eligibility and stock on the server, creates the session, and returns `client_secret` and the publishable key.
3. The page mounts Stripe's embedded form. Stripe redirects to `return_url` after payment.
4. `#/order/<session id>` asks `GET /api/checkout/<id>` and shows the confirmation only if Stripe says it is paid.

## Testing

Test mode with card `4242 4242 4242 4242`, any future date, any CVC. Check the order under Payments in the Stripe dashboard.

## Next steps

Switch to live keys after a good test order, set up sales tax, lower stock after outside sales, and fulfil orders from the Stripe dashboard.

Resources: https://support.stripe.com and https://docs.stripe.com/mcp
