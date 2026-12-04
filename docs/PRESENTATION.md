# Inventra presentation guide

Slide-ready outline and speaking cues for the December 16, 2026 final-activity presentation. This file is presentation content, not an exported PowerPoint deck. The live demo is the local application until Vercel deployment has been completed and tested.

## Slide 1 — Inventra

Inventory Management System

Manage products, categories, suppliers, and stock movements.

Node.js final activity, December 16, 2026.

Speaking cue: “Pinili ko ang inventory management para may iisang lugar para sa product catalog, supplier information, at history ng pagpasok at paglabas ng stock.”

## Slide 2 — The inventory problem

- Teams need to know which products are available and which need replenishment.
- A balance needs a movement history so someone can explain why it changed.
- Staff and administrators need different permissions.

Speaking cue: Use the dashboard's low-stock list as the concrete example. Explain that the system stores quantities and the reasons behind changes.

## Slide 3 — Application architecture

| Layer                         | Responsibility                                         |
| ----------------------------- | ------------------------------------------------------ |
| EJS and Bootstrap             | Render forms, lists, and related record details        |
| Express routes and middleware | Handle requests and check login and role               |
| Controllers and services      | Validate input and apply inventory operations          |
| Mongoose and MongoDB          | Enforce schemas, relationships, and persistent records |

Speaking cue: Trace one Add Product submission through `routes/productRoutes.js`, `controllers/productController.js`, `services/inventory.js`, and `models/Product.js`.

## Slide 4 — Database relationships

- Each Product references one Category and one Supplier.
- Each StockMovement references a Product and the User who recorded it.
- Sessions are persisted separately by connect-mongo.

Speaking cue: Open a product-details page and point to its actual category and supplier names. Show `.populate('category supplier')` in the controller.

## Slide 5 — CRUD and validation

Show product creation, details, editing, and deletion of an unused product.

Explain `required`, `min`, `max`, `minlength`, `maxlength`, `enum`, custom integer validators, and `{ timestamps: true }`.

Speaking cue: Show a validation message for an invalid value. Mention that HTML restrictions help the user, while server and schema validation enforce the rules.

## Slide 6 — Stock movements

Stock in adds units. Stock out removes available units. An Admin can record a signed adjustment with a reason.

Balance and movement history save in one transaction. Concurrent stock-outs cannot oversell the available balance. Movements remain in the audit trail.

Speaking cue: Receive 10 units, issue 3 units, then try issuing more than the remaining 7. Explain why the failed request changes neither the product balance nor movement history.

## Slide 7 — Login and permissions

| Admin                                                                          | Staff                                                                  |
| ------------------------------------------------------------------------------ | ---------------------------------------------------------------------- |
| Manage accounts, delete unused records, adjust stock, and access private notes | Manage ordinary catalog work, receive stock, and issue available units |

Both roles need a valid session for private pages. Login regenerates the session ID. Logout destroys the session.

Speaking cue: Log in as Staff and show that Team & access is unavailable. Directly visiting `/users` also returns access denied.

## Slide 8 — Password hashing and field encryption

| bcrypt                                                            | AES-256-GCM                                        |
| ----------------------------------------------------------------- | -------------------------------------------------- |
| One-way password verification using a hash and `bcrypt.compare()` | Reversible protection of Admin-only supplier notes |
| Work factor: 12                                                   | Fresh 12-byte IV and a 16-byte authentication tag  |
| No password decryption                                            | Key supplied through environment variables         |

Speaking cue: Identify `iv`, `authenticationTag`, `ciphertext`, and key in `utils/encryption.js`. Show the database field as ciphertext without revealing any actual key.

## Slide 9 — Search and dashboard

Demonstrate product keyword search, category/stock filters, sorting, and pagination. On the dashboard, show inventory value, low-stock alerts, and stock activity.

Speaking cue: Explain that inventory value equals the sum of quantity multiplied by unit cost. Unit costs are stored as integer centavos.

## Slide 10 — Testing and deployment

The integration suite covers 16 scenarios, including concurrent stock-outs, role restrictions, sessions, encryption tampering, and the Vercel adapter.

Deployment target: Vercel with MongoDB Atlas. Deployment and hosted verification are pending local approval.

Speaking cue: Do not present a local URL as a deployed website. Once hosting is tested, replace this status with the real Vercel URL and demonstrate the online app.

## Suggested live demo order

1. Start `npm run demo` and open `http://localhost:3000`.
2. Login as Admin. Explain the dashboard counts and navigation.
3. Open a product and show its populated category/supplier details.
4. Create a new category, supplier, and product with fictional information.
5. Record stock in and stock out. Show the resulting movement history.
6. Try an excessive stock out and show the validation feedback.
7. Show Admin-only encrypted supplier notes.
8. Create and delete an unused product after the confirmation prompt.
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

**Why can't you delete a product with stock history?** Keeping it preserves the meaning of its movement records. Record a correcting movement if its balance is wrong.

Learning references: the supplied Mongoose Fundamentals, Mongoose Schema & Data Validation, and Building a CRUD Application lecture decks, plus the final-activity brief. See `LECTURE_MAPPING.md` for the code locations.
