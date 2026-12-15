# BRIMOVA Bakery MVP

A responsive bakery storefront with a cart, delivery/pickup checkout, Paystack payment initialization and verification, and a password-protected orders endpoint.

## Run locally
1. Install Node.js 18 or newer.
2. Copy `.env.example` to `.env`.
3. Add your Paystack **test** secret key and a strong `ADMIN_PASSWORD`.
4. Run `npm install` then `npm start`.
5. Open http://localhost:3000.

## Before launch
- Replace sample products, prices, and emoji artwork with your real catalogue and product photos.
- Add your business address, delivery zones, delivery fee policy, and opening hours.
- Set `SITE_URL` to your HTTPS production domain.
- Add your Paystack live secret key only in the hosting provider's server-side environment variables. Never put it in browser JavaScript or commit it to Git.
- Configure the Paystack webhook URL as `https://YOUR-DOMAIN/api/paystack/webhook`.
- Use persistent storage for `data/orders.json`, or replace the JSON file store with a database before handling substantial order volume.
- The admin orders API is available at `GET /api/admin/orders` with `Authorization: Bearer YOUR_ADMIN_PASSWORD`. A full visual admin dashboard is not included in this first MVP.
- Test payment success, failure, cancellation, duplicate callbacks, delivery and pickup before going live.

## WhatsApp
The storefront uses the supplied contact number 09059213464 for customer enquiries. For WhatsApp links it normalizes it to the international Nigeria format +2349059213464.
