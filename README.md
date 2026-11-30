# 🛍️ Nukkad

Nukkad is a mobile-first, voice-friendly local market demo for finding everyday products in nearby shops. Shoppers can search local inventory, reserve an item for pickup, and ask nearby shop owners to stock something that is not available. Shop owners get a lightweight inventory dashboard with voice updates, barcode scanning, manual item entry, and a demand signal.

The current implementation is a product demo: the interface and core flows are implemented, while authentication, durable reservations, payments, and merchant write-back to Supabase are still to be added.

## ✨ What the app does

### 🛒 Shopper experience

- Enter a demo mobile number and choose the shopper role.
- Search nearby inventory by product name.
- Browse the fresh-market banner and category shortcuts for Dairy & Bread, Snacks & Munchies, Fruits & Veggies, and Atta, Rice & Dal.
- Use browser speech recognition for voice search when the browser supports it.
- Filter results with `Available Now`, `Under 5 min walk`, and `Groceries` chips. The first chip currently controls the inventory filter; the other two are presentational filters.
- Read individual products or the complete result list aloud.
- View stock count, price, shop name, and walking time.
- See products from multiple nearby demo shops, including Sharma Kirana Store, Gupta General Store, Lajpat Fresh Mart, Verma Daily Needs, and Saini Provision Store.
- Reserve an item for pickup and open Google Maps directions to the demo shop.
- Request an unavailable item and upvote the request so local shops can be alerted.
- View example alerts for items that are available or still pending.

### 🏪 Shop-owner experience

- Choose the shop-owner role during setup.
- Speak stock updates such as `add 10 atta`, `sold 2 milk`, `set sugar to 8`, or `butter khatam`.
- Add a product manually with a name, price, quantity, and optional barcode.
- Scan supported barcodes with the device camera when the browser exposes `BarcodeDetector`.
- Increase or decrease stock with the inventory stepper.
- See low-stock and out-of-stock badges.
- Open the demand radar for the demo `Sugar-free biscuits` request.
- Toggle the shop between open and closed in the header. This currently changes only the local UI state.

### ♿ Accessibility and device features

- Spoken feedback can be enabled during setup.
- High-contrast colors and larger text can be enabled during setup.
- Semantic labels, `aria-pressed`, `aria-live`, focus styles, and keyboard-friendly controls are included throughout the UI.
- Current location can be shared through the browser Geolocation API.
- A successful location lookup is reverse-geocoded through OpenStreetMap Nominatim and shown in the footer.
- Voice and camera features fail gracefully with a text message when the browser does not support them or permission is denied.

## 🔄 Application flow

The app uses one client-rendered page and switches between screens with local React state:

```text
login
  -> setup
       -> home       (shopper)
       -> dashboard  (shop owner)

home
  -> shop          (reserve an available product)
  -> request       (ask shops for an unavailable product)
```

There are no separate URLs for these screens. The active screen is held in the `screen` state inside `app/page.tsx`.

## 🧰 Technology stack

| Area | Technology |
| --- | --- |
| Framework | Next.js `16.4.6` App Router |
| UI | React `19.3.0` with TypeScript |
| Styling | Tailwind CSS import plus scoped CSS embedded in `app/page.tsx` |
| Data client | `@supabase/supabase-js` |
| Fonts | Geist and Geist Mono through `next/font/google` |
| Icons | Inline SVG icon helper in `app/page.tsx` |
| Server endpoint | Next.js route handler at `/api/requests` |
| Optional browser APIs | Web Speech, Speech Synthesis, Geolocation, MediaDevices, Barcode Detector |
| External services | Supabase, OpenStreetMap Nominatim, Google Maps search links |

## 📁 Project structure

```text
nukkad/
├── app/
│   ├── api/
│   │   └── requests/
│   │       └── route.ts          # GET/POST demand counts
│   ├── favicon.ico
│   ├── globals.css               # Global Tailwind/theme CSS
│   ├── layout.tsx                # Root layout, font loading, metadata
│   └── page.tsx                  # All screens, state, actions, and scoped styles
├── lib/
│   ├── demo-inventory.ts         # 25-item presentation fallback
│   └── supabase.ts               # Browser Supabase client
├── public/                       # Static assets and the local market illustration
│   ├── fresh-market-banner.png   # Banner artwork for shopper discovery
│   ├── dairy-bread.png           # Dairy & Bread category image
│   ├── snacks-munchies.png       # Snacks & Munchies category image
│   ├── fruits-veggies.png        # Fruits & Veggies category image
│   └── atta-rice-dal.png         # Atta, Rice & Dal category image
├── supabase/
│   └── nukkad-25-product-demo.sql # Schema, RLS policies, and demo seed data
├── .env.local                    # Local Supabase values; ignored by Git
├── next.config.ts                # Next.js experimental/Turbopack settings
├── package.json                  # Scripts and dependencies
├── package-lock.json             # npm lockfile
├── tsconfig.json                 # Strict TypeScript configuration
└── README.md
```

## ✅ Requirements

- Node.js and npm.
- A Supabase project for the live inventory path.
- A modern browser. Chromium-based browsers are the best fit for the camera barcode flow.
- HTTPS or `localhost` for camera and location permissions.

## 🚀 Getting started

Run these commands from the `nukkad` directory.

### 1. Install dependencies

```bash
npm install
```

### 2. Configure Supabase

Create a local `.env.local` file with the following variables:

```dotenv
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=your-anon-or-publishable-key
```

Use a Supabase publishable/anon key only. Do not put a service-role key in a `NEXT_PUBLIC_` variable or in browser code. `.env.local` is ignored by the repository's `.gitignore`.

The current Supabase client is created as soon as `lib/supabase.ts` is imported, so these values should be configured before starting the app.

### 3. Create and seed the database

Open the Supabase Dashboard SQL Editor and run the complete file:

```text
supabase/nukkad-25-product-demo.sql
```

The script creates the demo schema, enables read policies for public inventory lookup, and seeds one fictional shop, Sharma Kirana Store, with 25 products. It is written to be safe to run again: seeded rows are updated instead of duplicated.

### 4. Start the development server

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## 🎬 Demo walkthrough

### Shopper flow

1. Start on the welcome screen. The phone field is pre-filled with the demo number `9876543210`; no OTP is sent.
2. Choose `I am a Shopper`.
3. Optionally enable spoken feedback, high contrast/large text, and location access.
4. Continue to `What do you need?`.
5. Search for a product such as `milk`, or tap the microphone and speak an item name.
6. Use the product speaker button to hear the product details.
7. Select `Reserve for Pickup` on an available item.
8. The reservation screen shows the item, the amount to pay at the shop, and a Google Maps directions link.
9. If the search does not find what you need, choose `Request nearby shops`, then tap `Upvote & Alert Local Shops`.

### Shop-owner flow

1. Return to setup through the footer/account control.
2. Choose `I run a Shop` and continue to the dashboard.
3. Use `Speak Stock Update` and say a product plus a quantity. The parser understands add, remove/sell, set, and out-of-stock phrases.
4. Use `Scan Item` to open the camera barcode scanner. If the barcode is known, its stock is incremented. If it is new, the manual form is opened with the barcode pre-filled.
5. Use `Add Manual` to add a product with its price and quantity.
6. Edit an existing product to show the plus/minus stock stepper.
7. Tap the demand radar to pre-fill the manual form for `Sugar-free biscuits`.

## 📦 Inventory data flow

The app is designed to render immediately with demo data and then replace it with live Supabase rows when available:

1. `lib/demo-inventory.ts` provides 25 local products.
2. On page load, `app/page.tsx` queries `inventory_items` and joins `products` and `shops`.
3. Only available rows with quantity greater than zero are requested across the available shops.
4. Results are ordered by price and limited to 25 rows.
5. If the query fails, the table is empty, or a policy prevents access, the local demo list remains visible.

The bundled Supabase seed currently contains one real demo shop, `Sharma Kirana Store`. The local presentation fallback rotates products across several demo shop names so the shopper view can demonstrate a multi-shop experience before additional shop rows are added to Supabase.

The Supabase query is read-only. Inventory changes made from the dashboard currently update React state in the browser only. Refreshing the page restores the live query or the fallback data.

## 🗄️ Supabase schema

The seed file creates these tables:

| Table | Purpose | Important columns |
| --- | --- | --- |
| `profiles` | Demo shopper/merchant profiles | `id`, `display_name`, `phone`, `role`, `preferred_language` |
| `shops` | Local shops and their location/status | `owner_id`, `name`, `shop_type`, `address`, `latitude`, `longitude`, `is_open` |
| `products` | Product catalog | `name`, `brand`, `category`, `barcode`, `default_unit` |
| `inventory_items` | A product's stock and price at a shop | `shop_id`, `product_id`, `quantity`, `unit`, `price`, `is_available` |

Row-level security is enabled for `shops`, `products`, and `inventory_items`. The seed script grants public/authenticated read access and adds policies that expose shop and product data plus only available inventory with a positive quantity. There are no merchant write policies in the current script.

## 📡 Demand API

The route handler at `app/api/requests/route.ts` powers the request/upvote flow.

### `GET /api/requests?item=<name>`

Returns the current in-memory request count:

```json
{ "count": 18 }
```

An empty item returns HTTP `400`:

```json
{ "error": "item required" }
```

### `POST /api/requests`

Accepts a JSON body containing `item`, an optional `action`, and optional coordinates:

```json
{
  "item": "Sugar-free biscuits",
  "action": "upvote",
  "lat": 28.5679,
  "lng": 77.2439
}
```

`action` can be `upvote` or `undo`. The response is the updated count:

```json
{ "count": 19 }
```

The `lat` and `lng` values are accepted for future location-aware demand matching but are not currently stored or used. Demand is held in a server-process `Map`, starts with 18 requests for `sugar-free biscuits`, and resets whenever the server restarts or redeploys. It is not suitable for production persistence.

## 🌐 Browser integrations

### Voice search and stock updates

The app checks for `SpeechRecognition` or `webkitSpeechRecognition` and requests the `en-IN` language. Search voice input fills the search field. Shop-owner voice input is parsed locally by `parseStockUpdate` in `app/page.tsx`.

The parser supports:

- Add: `add 10 atta`
- Add stock and price: `add 10 milk at 30 rupees`
- Remove/sell: `sold 2 milk`
- Set an exact count: `set tea to 8`
- Create a new priced item: `new soap quantity 5 price 40`
- Mark empty: `butter khatam`

The parser separates item name, quantity, and price. For an existing product, a spoken price updates its current price; for an unknown product, the manual-add form opens with the recognized name, quantity, and price pre-filled. If speech recognition is unavailable, the UI asks the user to type or use manual entry.

### Spoken feedback

When enabled, the app uses `window.speechSynthesis` with `en-IN` voices when available. Individual product cards and alert cards also expose explicit read-aloud buttons that can force speech even if the general spoken-feedback setting is off.

### Location

Setup calls `navigator.geolocation.getCurrentPosition`. On success, the coordinates are stored in local state and sent to the Nominatim reverse-geocoding endpoint to derive a display address. If location permission is denied or the request fails, the demo address remains in place.

The app does not currently persist the user's location or use it to calculate actual walking distance. The displayed address and `2 min walk` value are demo presentation data.

### Barcode scanning

The scanner uses:

- `navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } })`
- The browser's `BarcodeDetector` API
- EAN-13, EAN-8, UPC-A, UPC-E, and Code 128 formats

Camera access normally requires HTTPS or `localhost`, plus user permission. Unsupported browsers or failed permissions close the scanner and suggest manual entry. Camera tracks are stopped when scanning ends.

## 🎨 Styling and layout

- `app/page.tsx` contains the application-specific CSS in a template string scoped under `.nk`.
- `app/globals.css` imports Tailwind CSS and defines the global color/font theme.
- The UI is constrained to a mobile-style frame with a maximum width of 430px and expands to the viewport height.
- The high-contrast option changes color variables and applies a `1.14` zoom to the scroll content.
- Focus styling is intentionally visible for keyboard users. The search wrapper receives the blue focus ring while the nested search input does not draw a second inner outline.

## 🔐 Environment variables

| Variable | Required | Used by |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Yes | `lib/supabase.ts` |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Yes | `lib/supabase.ts` |

Both variables are intentionally public client configuration values. Supabase authorization must come from database RLS policies; never expose a service-role secret in this app.

## 📜 Available scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start the Next.js development server |
| `npm run build` | Create a production build |
| `npm run start` | Start the production server after building |
| `npm run lint` | Run the configured ESLint checks |

There is currently no test script or test suite in `package.json`.

## 🚧 Production limitations and next steps

The following items are intentionally outside the current demo scope:

- **Authentication:** the mobile number screen is visual only; there is no OTP, session, or account system.
- **Persistence:** reservations, inventory edits, shop-open state, accessibility preferences, and location are local React state.
- **Merchant writes:** the dashboard does not insert or update Supabase inventory rows.
- **Demand storage:** request counts reset with the server process and are not scoped to users or neighborhoods.
- **Distance calculations:** the shop name, address, coordinates, and walking time are demo values.
- **Payments:** reservation only communicates a pay-at-shop amount; it does not process payment.
- **Notifications:** the alert cards are static demo content; no push, SMS, or email notification service is connected.
- **Validation and abuse controls:** the demand endpoint needs authentication, rate limiting, schema validation, and durable storage before production use.
- **External service operations:** Nominatim usage should be routed through a controlled backend and rate-limited for a real deployment.

A production implementation should add authenticated profiles, ownership checks, server-side inventory mutations, a persistent request table, real distance/search logic, notification delivery, and automated tests.

## 🚀 Deployment

For a typical Next.js deployment, configure the two Supabase environment variables in the hosting provider, run the SQL seed/migration in Supabase, then build and start the app:

```bash
npm run build
npm run start
```

Vercel is compatible with the included Next.js configuration. Camera and geolocation still require a secure origin in production. Review the public RLS policies and replace the fictional shop data before exposing the application to real users.

## 🛠️ Development notes

- The main application is intentionally kept in one file so the demo can be copied and presented easily. As the product grows, split screens, inventory actions, and browser integrations into components/hooks.
- Keep `INITIAL_INVENTORY` as a safe fallback when changing the Supabase query.
- The shared `Item` type in `lib/demo-inventory.ts` is the shape expected by shopper cards and shop-owner inventory controls.
- `SHOP` in `app/page.tsx` contains the demo shop name, phone number, walking time, and Maps query. Replace these values with real shop data only when the data model and privacy rules are ready.
- Inline SVG icons are defined in the `ICONS` object in `app/page.tsx`; no image assets are required for the core interface.

## 📄 License

No license file is currently included. Add a license before distributing the project outside its current development/demo context.
