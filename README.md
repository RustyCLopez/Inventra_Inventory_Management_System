# Inventra

Inventory Management System

A full-stack inventory application for the Node.js final activity. Manage products, categories, suppliers, and stock movements through a responsive EJS interface with Admin and Staff access.

**Repository:** https://github.com/RustyCLopez/Inventra_Inventory_Management_System

**Deployed URL:** Not deployed. Local testing comes first; Vercel deployment is intentionally pending.

## Run the local demo

Install Node.js 22.12 or newer, then open a terminal in this folder:

```powershell
npm install
npm run demo
```

Open **http://localhost:3000**. The demo starts a local MongoDB replica set, generates an ignored `.env` with random secrets, and adds fictional sample data to an empty demo database. The initial MongoDB binary download needs an internet connection. Subsequent runs reuse the binary in `.cache/mongodb-binaries`.

| Role  | Email                 | Password      |
| ----- | --------------------- | ------------- |
| Admin | `admin@inventra.test` | `Admin@12345` |
| Staff | `staff@inventra.test` | `Staff@12345` |

These accounts belong to the local fictional demo. Production starts with an administrator you configure yourself. Demo credentials are never shown on the production login page.

Keep the terminal open while testing. Press Ctrl+C to stop the app. Demo records are saved under `.data/mongodb`; starting the demo again preserves existing records. Keep your `.env` encryption key to read previously saved supplier notes.

If PowerShell blocks `npm.ps1`, use `npm.cmd` in place of `npm`.

## Features

- Product, category, and supplier CRUD, including details and edit pages.
- Product search by name or SKU, category and stock filters, sorting, and pagination.
- Dashboard counts, inventory value, low-stock alerts, and seven-day stock activity.
- Stock in, stock out, and Admin-only signed adjustments with actor, reference, reason, and balance history.
- MongoDB transactions prevent overselling and save the movement and new balance together. Retried requests use a unique request ID to avoid duplicate movements.
- Admin-managed accounts, immediate role/deactivation checks, and authenticated private pages.
- bcrypt password hashing with 12 rounds, MongoDB-backed sessions, CSRF validation, security headers, and login throttling.
- AES-256-GCM encryption of private supplier notes, visible only to Admins.
- Bootstrap installed locally, custom Inventra styling, and a floating dark-green navigation panel.

Saved stock movements are permanent. Correct mistakes with another movement. Products with stock or movement history cannot be deleted. Categories and suppliers used by products cannot be deleted until the products are reassigned. User accounts are deactivated to preserve actor history.

## Permissions

| Action                                              | Admin | Staff |
| --------------------------------------------------- | ----- | ----- |
| View dashboard, catalog, and stock history          | Yes   | Yes   |
| Create/edit products, categories, supplier contacts | Yes   | Yes   |
| Receive or issue available stock                    | Yes   | Yes   |
| Make stock adjustments                              | Yes   | No    |
| Delete unused catalog records                       | Yes   | No    |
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
scripts/                 Setup, fictional demo, seed, and syntax checks
tests/                   MongoDB-backed integration tests
docs/                    Deployment, lecture mapping, and presentation guide
vercel.json              Function routing and template inclusion
```

### Collections and relationships

| Collection       | Main fields and references                                                                             |
| ---------------- | ------------------------------------------------------------------------------------------------------ |
| `users`          | name, unique email, hidden passwordHash, role, active                                                  |
| `categories`     | name, unique normalized nameKey, description                                                           |
| `suppliers`      | name, contact details, hidden encrypted private notes                                                  |
| `products`       | unique SKU, name, category → Category, supplier → Supplier, unit, costCentavos, quantity, reorderLevel |
| `stockmovements` | product → Product, performedBy → User, type, quantity, balanceAfter, reason, unique requestId          |
| `sessions`       | connect-mongo session data with an expiry index                                                        |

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

For a separate development database that needs fictional sample data, run `npm run seed` while `NODE_ENV=development`. Seeding skips a database that already contains application records. Production seeding is disabled.

### Environment variables

| Variable                                      | Purpose                                                       |
| --------------------------------------------- | ------------------------------------------------------------- |
| `MONGODB_URI`                                 | Atlas / replica-set connection string, with the database name |
| `SESSION_SECRET`                              | A random session signing secret, at least 32 characters       |
| `ENCRYPTION_KEY`                              | 32 random bytes encoded as exactly 64 hexadecimal characters  |
| `NODE_ENV`                                    | `development`, `test`, or `production`                        |
| `PORT`                                        | Local HTTP port; default 3000                                 |
| `SHOW_DEMO_ACCOUNTS`                          | Optional local demo credential buttons; ignored in production |
| `ADMIN_NAME`, `ADMIN_EMAIL`, `ADMIN_PASSWORD` | Optional first-user bootstrap settings                        |

Never commit `.env`, database credentials, session secrets, or encryption keys. `.env.example` contains variable names without real secrets. Replacing the encryption key without migrating records makes existing private notes unreadable.

## Authentication and encryption

Login compares a password using `bcrypt.compare()`. Passwords use irreversible hashes. Login regenerates the session ID; logout destroys the MongoDB session and clears the cookie. Session cookies use `httpOnly`, `sameSite: 'lax'`, and `secure` in production. The production app trusts one hosting proxy and requires HTTPS for cookies to work.

Supplier notes use reversible authenticated encryption. The stored envelope is `v1:iv:authenticationTag:ciphertext`; the encryption key stays in the environment. Each encryption generates a fresh 12-byte IV and a 16-byte authentication tag. Tampering or a wrong key causes decryption to fail. Staff queries exclude the encrypted field and cannot overwrite it through submitted form fields.

The classroom login limiter is per running function instance. For a public production service, configure Vercel Firewall or a shared rate-limit store so limits also apply across separate instances.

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

The 16 integration tests use an isolated real MongoDB replica set. They cover authentication, MongoDB session persistence, CSRF, role checks, schema validation, CRUD, populated relationships, encrypted note protection, concurrent stock-outs, request retries, deletion restrictions, secure production cookies, logout, and the Vercel handler. Tests never connect to your Atlas database.

Local HTTP and database checks have passed. Visual browser review remains pending because the computer-use tool could not determine the current Chrome URL. The hosted application has not been tested or published.

## Deployment and presentation

- [Vercel and MongoDB Atlas setup](docs/VERCEL_SETUP.md)
- [Where the instructor's lessons appear in the code](docs/LECTURE_MAPPING.md)
- [Presentation outline, demo flow, and explanation guide](docs/PRESENTATION.md)

After you approve local testing, follow the Vercel guide and add the actual deployed URL here. The activity's online deployment checklist remains open until the hosted app has been tested.
