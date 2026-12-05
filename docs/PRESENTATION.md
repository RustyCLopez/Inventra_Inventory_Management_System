# Inventra live demo and explanation guide

Speaking cues and a live demo flow for the December 16, 2026 final-activity presentation. This written guide supports the live demo; no PowerPoint file was created, as requested. Open **https://inventory-management-inventra.vercel.app** for the live demo. The local app at `http://localhost:3000` is an optional backup.

## Part 1 — Inventra

Inventory Management System

Manage products, categories, suppliers, and stock movements.

Node.js final activity, December 16, 2026.

Speaking cue: “Pinili ko ang inventory management para may iisang lugar para sa product catalog, supplier information, at history ng pagpasok at paglabas ng stock.”

## Part 2 — The inventory problem

- Teams need to know which products are available and which need replenishment.
- A balance needs a movement history so someone can explain why it changed.
- Staff and administrators need different permissions.

Speaking cue: Use the dashboard's low-stock list as the concrete example. Explain that the system stores quantities and the reasons behind changes.

## Part 3 — Application architecture

| Layer                         | Responsibility                                         |
| ----------------------------- | ------------------------------------------------------ |
| EJS and Bootstrap             | Render forms, lists, and related record details        |
| Express routes and middleware | Handle requests and check login and role               |
| Controllers and services      | Validate input and apply inventory operations          |
| Mongoose and MongoDB          | Enforce schemas, relationships, and persistent records |

Speaking cue: Trace one Add Product submission through `routes/productRoutes.js`, `controllers/productController.js`, `services/inventory.js`, and `models/Product.js`.

## Part 4 — Database relationships

- Each Product references one Category and one Supplier.
- Each StockMovement references a Product and the User who recorded it.
- Sessions are persisted separately by connect-mongo.

Speaking cue: Open a product-details page and point to its actual category and supplier names. Show `.populate('category supplier')` in the controller.

## Part 5 — CRUD and validation

Show product creation, details, editing, and Admin deletion after confirmation. The product leaves the catalog while its saved movement history stays readable.

On Add Product, enter an initial stock quantity. A positive value saves both the balance and its first stock-in record; zero leaves the product empty. Editing ordinary product details does not overwrite the balance.

Explain `required`, `min`, `max`, `minlength`, `maxlength`, `enum`, custom integer validators, and `{ timestamps: true }`.

Speaking cue: Show a validation message for an invalid value. Mention that HTML restrictions help the user, while server and schema validation enforce the rules.

## Part 6 — Stock movements

Stock in adds units. Stock out removes available units. An Admin can record a signed adjustment with a reason.

Balance and movement history save in one transaction. Concurrent stock-outs cannot oversell the available balance. Movements remain in the audit trail.

Speaking cue: Create a product with initial stock of 10 units, issue 3 units, then try issuing more than the remaining 7. Explain that opening stock is logged automatically and the failed stock-out changes neither the balance nor movement history.

## Part 7 — Login and permissions

| Admin                                                                          | Staff                                                                  |
| ------------------------------------------------------------------------------ | ---------------------------------------------------------------------- |
| Manage accounts, delete products or unused catalog references, adjust stock, and access private notes | Manage ordinary catalog work, receive stock, and issue available units |

Both roles need a valid session for private pages. Login regenerates the session ID. Logout destroys the session.

Speaking cue: Log in as Staff and show that Team & access is unavailable. Directly visiting `/users` also returns access denied.

## Part 8 — Password hashing and field encryption

| bcrypt                                                            | AES-256-GCM                                        |
| ----------------------------------------------------------------- | -------------------------------------------------- |
| One-way password verification using a hash and `bcrypt.compare()` | Reversible protection of Admin-only supplier notes |
| Work factor: 12                                                   | Fresh 12-byte IV and a 16-byte authentication tag  |
| No password decryption                                            | Key supplied through environment variables         |

Speaking cue: Identify `iv`, `authenticationTag`, `ciphertext`, and key in `utils/encryption.js`. Show the database field as ciphertext without revealing any actual key.

## Part 9 — Search and dashboard

Demonstrate product keyword search, category/stock filters, sorting, and pagination. On the dashboard, show inventory value, low-stock alerts, and stock activity.

Speaking cue: Explain that inventory value equals the sum of quantity multiplied by unit cost. Unit costs are stored as integer centavos.

## Part 10 — Testing and deployment

The automated suite covers 29 scenarios, including automatic opening stock, zero and invalid quantities, duplicate submissions, rollback if the opening movement fails, stocked-product deletion with searchable snapshots, deletion rollback, movement retries after product deletion, concurrent stock-outs, role restrictions, sessions, encryption tampering, the Vercel adapter, pagination with retained filters, administrator self-demotion protection, rejection of malformed account status, startup success/error handling, and browser-style following of login/logout redirects without replaying submitted forms.

The application is published on Vercel with Node.js 26.x, a Singapore (`sin1`) function, and MongoDB Atlas: **https://inventory-management-inventra.vercel.app**.

The live application passed 42 HTTP checks covering Admin/Staff login, secure persisted sessions, CSRF, dashboard and catalog pages, catalog CRUD and edits, populated relationships, private-note encryption and Staff restrictions, deletion protection, pagination, errors, and logout. Temporary catalog records were cleaned up. Stock transactions were tested in the isolated automated suite; live stock balances and user accounts were not changed during verification.

Speaking cue: open the actual HTTPS URL and demonstrate the authenticated workflow below.

## Suggested live demo order

1. Open **https://inventory-management-inventra.vercel.app**. For an optional local backup, run `npm.cmd run demo` and open `http://localhost:3000`.
2. Login as Admin. Explain the dashboard counts and navigation.
3. Open a product and show its populated category/supplier details.
4. Create a new category, supplier, and product with fictional information and initial stock of 10 pcs. Show the automatic stock-in record.
5. Issue 3 pcs through Stock movements and show the remaining 7 pcs and movement history.
6. Try an excessive stock out and show the validation feedback.
7. Show Admin-only encrypted supplier notes.
8. As Admin, confirm deletion of the fictional product created in this demo. Show that it leaves the catalog and that its movements remain searchable with a Deleted product label.
9. Logout, then login as Staff and show the different permissions.
10. Logout and open a private page to show the login redirect.

## Understanding-check answers

**Why are password hashes not decrypted?** Bcrypt creates a one-way hash. `bcrypt.compare()` checks a submitted password against that hash.

**What does `requireLogin` do?** It checks the current user loaded from the session. A visitor without an active account is redirected to `/login`.

**Why store sessions in MongoDB?** The session must survive separate requests and serverless instances. The cookie contains a signed session ID, and session data lives on the server.

**What does `populate()` do?** It loads referenced documents so the page can show related details, such as a category name.

**What is the IV?** A fresh random initialization vector for each encryption. In this app it is 12 bytes and stored with the ciphertext.

**What is the authentication tag?** A 16-byte value that lets AES-GCM detect changes to the protected message or a wrong key.

**What happens on logout or expiry?** The old session no longer authorizes private requests; the user must sign in again.

**How do you add a schema field?** Add the field and validation in the Mongoose model, whitelist and validate the submitted value in the controller, then add the EJS input and display.

**How do you add a search route or filter?** Read a whitelisted query value in the listing controller, validate it with `utils/validation.js`, add the condition to the Mongoose query, and preserve the selected filter in the EJS form and pagination links. The product listing already demonstrates this pattern.

**How do you change a user's role?** As Admin, open **Team & access**, edit an account, and choose Staff or Administrator. The next request reloads the user's current role from MongoDB, so permission changes apply immediately. Staff cannot delete records, adjust stock, manage users, or read private supplier notes. The current Admin cannot demote or deactivate their own account.

**What happens when a product with stock history is deleted?** Admin confirms removal of the product and its balance from the catalog. The same transaction saves its name, SKU, and unit on the retained movements. History remains searchable and displays a Deleted product label, without linking to a missing product page. Corrections to ordinary stock quantities still use another movement.

Learning references: the supplied Mongoose Fundamentals, Mongoose Schema & Data Validation, and Building a CRUD Application lecture decks, plus the final-activity brief. See `LECTURE_MAPPING.md` for the code locations.
