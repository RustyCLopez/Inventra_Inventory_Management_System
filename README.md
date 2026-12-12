# Inventra

Fragrance Inventory Management System

A full-stack perfume inventory application for the Node.js final activity. Manage designer fragrances, Middle Eastern perfumes, and local fragrances through a responsive EJS interface with Admin and Staff access. Products, categories, suppliers, and stock movements remain the core related records required by the activity.

**Repository:** https://github.com/RustyCLopez/Inventra_Inventory_Management_System

**Live application:** https://inventory-management-inventra.vercel.app

## Run locally

Install Node.js 22.12 or newer, then open a terminal in this folder:

```powershell
npm.cmd install
npm.cmd run setup
```

Configure `MONGODB_URI` in the ignored `.env` with your Atlas connection string, then run:

```powershell
npm.cmd start
```

Open **http://localhost:3000**. To use a separate local MongoDB replica set for development, run `npm.cmd run local`. Its data stays in `.data/mongodb`; it does not connect to Atlas. On an empty local database it creates development accounts (`admin@inventra.com` / `Admin@12345`, `staff@inventra.com` / `Staff@12345`) and the zero-stock catalog. These are not production credentials. Keep the existing encryption key to read saved supplier notes.

## Features

- Fragrance profiles with brand, bottle size in mL, concentration, supplier, purchase cost, selling price, and stock quantity. Prices are stored as integer centavos.
- Three fragrance collections: Designer Fragrances, Middle Eastern Perfumes, and Local Fragrances. Categories still support normal CRUD and populated relationships.
- Card and table catalog views, direct Admin delete controls, a pending-price filter, brand/concentration search and filters, fragrance-only dashboard totals, and collection counts. **All inventory** keeps older generic records accessible without relabeling their units or changing stock history.
- Product, category, and supplier CRUD, including details and edit pages.
- Initial stock on Add Product: a positive opening quantity saves the product balance and matching stock-in record together; zero creates an empty product.
- Product search by name or SKU, category and stock filters, sorting, and pagination.
- Dashboard counts, inventory value, low-stock alerts, and seven-day stock activity.
- Automatic dashboard, list, and details updates across signed-in tabs and users. Visible tabs check shared database changes every eight seconds; drafts, focused controls, confirmations, filters, and scroll position are preserved.
- Live connection/session status, stock balance previews, and duplicate-submit protection. Delete confirmations continue to work on rows inserted by live updates.
- Stock in, stock out, and Admin-only signed adjustments with actor, reference, reason, and balance history.
- MongoDB transactions prevent overselling and save the movement and new balance together. Retried requests use a unique request ID to avoid duplicate movements.
- Admin-managed accounts, immediate role/deactivation checks, and authenticated private pages.
- Admin product deletion, including stocked products, with searchable movement history retained under a product snapshot.
- bcrypt password hashing with 12 rounds, MongoDB-backed sessions, CSRF validation, security headers, and login throttling.
- AES-256-GCM encryption of private supplier notes, visible only to Admins.
- Bootstrap installed locally, custom Inventra styling, and a floating dark-green navigation panel.

Saved stock movements are permanent. Correct mistakes with another movement. Admins can confirm deletion of a product, including one with remaining stock. This removes its balance from current inventory totals while preserving movement quantities, actors, dates, and a snapshot of the product name, SKU, and unit. Categories and suppliers used by products cannot be deleted until the connected products are reassigned or removed. User accounts are deactivated to preserve actor history.

When adding a fragrance, enter **Initial stock** in the selected unit. For example, `25` with unit `bottle` creates a balance of 25 bottles and an opening stock-in attributed to the signed-in user. Leave it at `0` when no units are available. Initial stock is available only when creating a product; later changes use **Stock movements**.

## Perfume catalog

The default catalog contains complete fragrance profiles. New fragrances require **brand, bottle size, concentration, and selling price**, in addition to SKU, category, supplier, cost, and reorder level. One SKU represents a particular fragrance/size/concentration; use separate SKUs for variants. Bottle sizes allow 1–2,000 mL with up to two decimal places. Concentrations include EDC, EDT, EDP, Parfum, Extrait, Perfume Oil, and Body Mist. The default stock unit is `bottle`; earlier units remain supported without conversion.

Dashboard counts, inventory cost, retail value and the three collection cards describe fragrance profiles. The stock movement history and activity chart retain all earlier inventory events. Older generic records stay available under **All inventory**; leaving all profile fields blank on an older record preserves it. Completing its profile is an explicit edit, and never changes its stock quantity automatically. Selling prices are listed retail prices, not recorded sales revenue.

The managed brand catalog contains **39 fragrances: 18 designer, 18 Middle Eastern, and 3 local**, across 12 brands. Imports use **zero stock** and **pricing pending**. Pending costs and selling prices display as **Not set**, rather than implying a free product. Edit a fragrance to set actual prices; record stock-in for actual deliveries. Pending-price products are excluded from inventory valuation until pricing is entered.

```powershell
npm.cmd run catalog:perfumes -- --allow-existing
```

This explicit, repeatable import adds missing category and sourcing records, skips existing SKUs, and preserves stock, account credentials, customized products, supplier notes and movements. Sourcing records have blank contact details and are explicitly marked **supplier pending**; replace them with verified supplier details. Importing a brand does not establish a supplier relationship. The import never runs automatically at application startup.

Catalog names and bottle variants were checked against brand references: [Dior](https://www.dior.com/en_int/beauty/products/sauvage-eau-de-parfum-Y0785220.html), [Chanel](https://www.chanel.com/gb/fragrance/p/107360/bleu-de-chanel-eau-de-parfum-spray/), [YSL](https://www.yslbeautyus.com/fragrance/mens-fragrance/myslf-eau-de-parfum/WW-51115YSL.html), [Versace](https://www.versace.com/us/en/fragrances/), [Armani](https://www.armani.com/en-us/giorgio-armani/fragrances/acqua-di-gio/), [Prada](https://www.prada-beauty.com/fragrance/), [Lattafa](https://lattafa.com/product/khamrah/), [Afnan](https://afnan.com/products/9-pm), [Armaf](https://armaf.com/products/club-de-nuit-milestone), [Rasasi](https://rasasionline.com/products/hawas-for-him), [Al Haramain](https://shop.alharamainperfumes.com/default/collection.html), and [Scentsmith](https://scentsmithperfumery.com/collections/all). No supplier quotations or retail prices are imported from these sites.

## Activity requirements

The final-activity requirements are implemented in the following parts of the system:

| Requirement                                   | Implementation                                                                                                                                                                                                                                                                          |
| --------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Required technologies                         | Node.js/Express, MongoDB Atlas/Mongoose, EJS/Bootstrap, express-session/connect-mongo, bcryptjs, Git/GitHub, and Vercel.                                                                                                                                                                |
| Related collections and sample data           | Five business models plus MongoDB sessions; Product references Category/Supplier, movements reference Product/User, and isolated tests use synthetic records; the operational catalog starts at zero stock. See [models](models) and [seed](scripts/seed.js).                                                                              |
| CRUD, forms, details, and validation          | Products, categories, and suppliers have create/list/details/edit/delete routes. Server validation returns form errors; deleting records requires confirmation and preserves referenced records/history. See [controllers](controllers) and [inventory service](services/inventory.js). |
| At least two useful additional features       | Keyword search, category/stock filters, sorting, pagination, dashboard totals, low-stock alerts, and stock history.                                                                                                                                                                     |
| Login, logout, persistent sessions, and roles | MongoDB-backed sessions, session regeneration/destruction, private-route middleware, and distinct Admin/Staff permissions. See [authentication](controllers/authController.js), [middleware](middleware/auth.js), and [session configuration](app.js).                                  |
| Password protection and encryption            | bcrypt with 12 rounds and `bcrypt.compare()`, HTTPS production cookies, AES-256-GCM supplier notes, and environment-managed secrets. See [encryption](utils/encryption.js).                                                                                                             |
| Required pages                                | Login, overview, searchable listings, create/edit forms, populated product details, team management, logout, and access-denied/error pages are implemented in [EJS views](views).                                                                                                       |
| GitHub, deployment, and setup documentation   | Repository and live URL appear above; local setup, collections, account roles, and environment variables are documented here and in the [Vercel guide](docs/VERCEL_SETUP.md).                                                                                                           |
| Individual understanding check                | Readable schemas, controllers, middleware, and EJS support the small code changes and explanations in the [presentation guide](docs/PRESENTATION.md#understanding-check-answers). This remains an individual explanation task.                                                             |

## Permissions

| Action                                              | Admin | Staff |
| --------------------------------------------------- | ----- | ----- |
| View dashboard, catalog, and stock history          | Yes   | Yes   |
| Create/edit products, categories, supplier contacts | Yes   | Yes   |
| Receive or issue available stock                    | Yes   | Yes   |
| Make stock adjustments                              | Yes   | No    |
| Delete products and retain their stock history      | Yes   | No    |
| Delete unused categories and suppliers              | Yes   | No    |
| Read/edit encrypted supplier notes                  | Yes   | No    |
| Manage team accounts and roles                      | Yes   | No    |

## Technology and structure

Node.js, Express 5, MongoDB, Mongoose, EJS, Bootstrap 5, express-session, connect-mongo, bcryptjs, and Node's built-in crypto module.

```text
api/index.js             Vercel function entry point
app.js                   Express middleware and application factory
server.js                Local HTTP server
config/                  Environment validation and database connection
controllers/             Request handling and EJS view data
middleware/              Login, role, and CSRF protection
models/                  Mongoose schemas and indexes
routes/                  Auth, products, catalog, movements, and users
services/                Inventory transactions and initialization
utils/                   Input validation, encryption, errors, and view helpers
views/                   EJS pages and shared partials
public/assets/           CSS, JavaScript, and SVG icons
scripts/                 Setup, local database runner, catalog import, and syntax checks
tests/                   MongoDB-backed integration tests
docs/                    Deployment, lecture mapping, and presentation guide
vercel.json              Function routing and template inclusion
```

### Collections and relationships

| Collection       | Main fields and references                                                                                                                                                     |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `users`          | name, unique email, hidden passwordHash, role, active                                                                                                                          |
| `categories`     | name, unique normalized nameKey, description                                                                                                                                   |
| `suppliers`      | name, contact details, hidden encrypted private notes                                                                                                                          |
| `products`       | unique SKU, name, brand, volumeMl, concentration, sellingPriceCentavos; category references Category; supplier references Supplier; unit, costCentavos, quantity, reorderLevel |
| `stockmovements` | product → Product, performedBy → User, type, quantity, balanceAfter, reason, unique requestId, productSnapshot for deleted products                                            |
| `sessions`       | connect-mongo session data with an expiry index                                                                                                                                |

Money is stored as integer centavos to avoid floating-point currency errors. Quantities are whole units from 0 to 1,000,000. Relationships use `Schema.Types.ObjectId` with `ref`. Product details call `.populate('category supplier')`, and movement history populates product and actor references.

## Use your own MongoDB database

Use MongoDB Atlas or another MongoDB replica set. Transactions require a replica set; a standalone local MongoDB server is not sufficient.

```powershell
npm run setup
```

Edit the ignored `.env` file and set `MONGODB_URI` to your database connection string. Configure `ADMIN_NAME`, `ADMIN_EMAIL`, and `ADMIN_PASSWORD` for the first administrator. Passwords need 10 or more characters with uppercase, lowercase, and a number, up to 72 UTF-8 bytes.

```powershell
npm start
```

An initial administrator is created only when there are no existing users. Once it exists, remove `ADMIN_PASSWORD` from the environment and create any further accounts through **Team & access**. `npm run create-admin` is an alternative for an empty database.

For a separate, empty development database that needs initial accounts and the fragrance catalog, run `npm run seed` while `NODE_ENV=development`. Seeding skips a database that already contains application records. Production seeding is disabled.

### Environment variables

| Variable                                      | Purpose                                                       |
| --------------------------------------------- | ------------------------------------------------------------- |
| `MONGODB_URI`                                 | Atlas / replica-set connection string, with the database name |
| `SESSION_SECRET`                              | A random session signing secret, at least 32 characters       |
| `ENCRYPTION_KEY`                              | 32 random bytes encoded as exactly 64 hexadecimal characters  |
| `NODE_ENV`                                    | `development`, `test`, or `production`                        |
| `PORT`                                        | Local HTTP port; default 3000                                 |
| `ADMIN_NAME`, `ADMIN_EMAIL`, `ADMIN_PASSWORD` | Optional first-user bootstrap settings                        |

Never commit `.env`, database credentials, session secrets, or encryption keys. `.env.example` contains variable names without real secrets. Replacing the encryption key without migrating records makes existing private notes unreadable.

## Authentication and encryption

Login compares a password using `bcrypt.compare()`. Passwords use irreversible hashes. Login regenerates the session ID; logout destroys the MongoDB session and clears the cookie. Session cookies use `httpOnly`, `sameSite: 'lax'`, and `secure` in production. The production app trusts one hosting proxy and requires HTTPS for cookies to work.

Supplier notes use reversible authenticated encryption. The stored envelope is `v1:iv:authenticationTag:ciphertext`; the encryption key stays in the environment. Each encryption generates a fresh 12-byte IV and a 16-byte authentication tag. Tampering or a wrong key causes decryption to fail. Staff queries exclude the encrypted field and cannot overwrite it through submitted form fields.

The application login limiter is per running function instance. For a public production service, configure Vercel Firewall or a shared rate-limit store so limits also apply across separate instances.

## Verification

### Keep EJS templates readable

```powershell
npm run format:views
npm run format:views:check
```

The formatter uses two-space indentation, expands embedded JavaScript, and handles layout tags split across partials. It preserves whitespace-sensitive form values and adjacent output expressions.

### Application checks

```powershell
npm run check
npm test
```

All **62 automated tests** pass, covering inventory, fragrance profiles, catalog migration, authentication, security, realtime, and client interactions. Syntax and EJS formatting checks also pass. Run the commands above after changing the application.

Automated tests cover authentication, MongoDB sessions, CSRF, roles, CRUD, populated relationships, encrypted notes, concurrent stock-outs, stock retries, deletion/history preservation, initial stock and transaction rollback. Stock receipts and issues require positive quantities at the Mongoose model level; adjustment quantities can be signed. ObjectId casing does not break a valid retry. Server tests verify startup and occupied-port handling. Successful form submissions return 303 so a hosting redirect cannot replay a POST against the destination page. Database tests use isolated real MongoDB replica sets and never connect to your Atlas database.

Realtime tests verify a shared revision across separate application instances, create/update/delete detection, immediate role and account-status checks, safe JSON errors, and preserved flash notifications. Client tests exercise form and polling behavior. Hosted checks use temporary fictional catalog records; stock transactions and account changes stay in the isolated test database.

### Live updates

Authenticated pages call `GET /api/sync` every eight seconds while visible and online. The server hashes selected inventory fields from MongoDB rather than keeping a process-local event counter, so separate Vercel instances agree on changes. Only an opaque revision and the current user's name, ID, and role are returned. No password hashes, supplier private notes, or session contents are exposed.

Changed revisions refresh marked EJS regions using the current URL and its filters. Updates wait while a form has unsaved values, a control has focus, or a confirmation/submission is active. Expired sessions show a sign-in action while retaining the draft. Background requests do not consume success/error notifications intended for the next normal page view. This uses short HTTP polling; it is not an instantaneous push connection.

Browser screenshot review requires a working computer-use host; HTTP and automated client checks can still run when that host is unavailable.

## Deployment and presentation

- [Vercel and MongoDB Atlas setup](docs/VERCEL_SETUP.md)
- [Where the instructor's lessons appear in the code](docs/LECTURE_MAPPING.md)
- [Presentation flow and explanation guide](docs/PRESENTATION.md)

The live project runs on Vercel with Node.js 26.x and a Singapore (`sin1`) function, backed by MongoDB Atlas. Follow the Vercel guide when changing hosting settings or setting up a separate deployment.
