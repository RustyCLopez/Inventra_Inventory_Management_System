# Mga lesson ni sir na ginamit sa Inventra

Ginamit na learning references ang tatlong supplied lecture decks. Ang Student examples sa lecture ay inangkop sa Product, Category, Supplier, at User records. Hindi kinopya ang lecture assets sa repository.

## Mongoose Fundamentals

Source: **Mongoose Fundamentals (1).pptx**, slides 2–9.

| Lesson                           | Application sa Inventra                                                                                      |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| Mongoose as an ODM               | `config/database.js` connects the Node.js application to MongoDB with `mongoose.connect()`                   |
| Schema field types               | `models/Product.js` uses String, Number, and ObjectId; `models/User.js` includes Boolean                     |
| Schema to model                  | Each file in `models/` exports `mongoose.model()`                                                            |
| Collections and documents        | `products`, `categories`, `suppliers`, `users`, and `stockmovements` are real MongoDB collections            |
| Express Router                   | Separate files under `routes/` organize the HTTP endpoints                                                   |
| CRUD with async/await            | Controllers and the inventory service use `create`, `find`, `findById`, `findByIdAndUpdate`, and `deleteOne` |
| Server calls database connection | `server.js` initializes the database before listening; Vercel uses `api/index.js`                            |

Halimbawa ng relationship:

```javascript
category: {
  type: mongoose.Schema.Types.ObjectId,
  ref: 'Category',
  required: true
}
```

Sa `controllers/productController.js`, ang product-details query ay may:

```javascript
Product.findById(id).populate('category supplier');
```

Kaya category at supplier names ang lumalabas sa page, sa halip na raw ObjectIds lang.

## Mongoose Schema & Data Validation

Source: **Mongoose Schema & Data Validation.pptx**, slides 1–20.

| Slide / lesson                             | Application sa Inventra                                                                       |
| ------------------------------------------ | --------------------------------------------------------------------------------------------- |
| 2–3: schema and required fields            | Product name, SKU, category, supplier, and cost are required                                  |
| 4: min/max                                 | Stock and reorder level have nonnegative bounds; unit cost has a maximum                      |
| 5: minlength/maxlength                     | Names have a minimum of 2 characters and bounded maximum lengths                              |
| 6: enum                                    | User role, product unit, and movement type accept only listed values                          |
| 7: defaults                                | Quantity defaults to zero; optional initial stock saves a matching stock-in; role defaults to Staff |
| 8: timestamps                              | All five business models use `{ timestamps: true }`                                           |
| 9: custom validation                       | Numeric stock fields must satisfy `Number.isSafeInteger`                                      |
| 10–11: error handling and EJS feedback     | `try/catch` in save handlers redisplays form values with validation messages                  |
| 12–16: registration/login and bcrypt       | Admin account creation hashes passwords; login uses `bcrypt.compare()`                        |
| 17–20: express-session and protected pages | `app.js`, `middleware/auth.js`, and `routes/index.js` maintain and check `req.session.userId` |

`runValidators: true` is set on catalog updates. Mongoose update validators do not cover every update operator, so the stock service additionally enforces balance limits in its conditional update and transaction.

Server validation also lives in `utils/validation.js`. HTML `required`, `min`, `max`, and `maxlength` improve form usability, while the server and Mongoose validate requests even if someone bypasses the form.

Ang public registration example sa lecture ay inangkop sa **Admin-created team accounts**, para hindi makagawa ng sariling Admin ang isang visitor. Pareho pa rin ang bcrypt hashing at Mongoose account persistence.

## Building a CRUD Application Using Node.js, Express, Mongoose, and EJS

Source: **Building a CRUD Application Using Node.pptx**, slides 2–12.

| Operation     | Inventra route              | Main code                                                 |
| ------------- | --------------------------- | --------------------------------------------------------- |
| Create form   | `GET /products/new`         | `productController.newForm`                               |
| Create record | `POST /products`            | `productController.save` and `inventory.saveProduct`      |
| Read list     | `GET /products`             | `Product.find()` with search/filter/sort                  |
| Read one      | `GET /products/:id`         | `Product.findById().populate()`                           |
| Edit form     | `GET /products/:id/edit`    | Loads existing product into EJS inputs                    |
| Update        | `POST /products/:id/edit`   | Whitelisted fields and Mongoose update validation         |
| Delete        | `POST /products/:id/delete` | Admin middleware, confirmation dialog, and retained movement snapshots |

The same create/list/show/edit/delete pattern is available for categories and suppliers. Delete uses a POST form, matching the lecture's HTML workflow. Bootstrap is installed as an npm dependency so the app can serve its CSS locally.

Request flow: browser form → Express route → authentication/role checks → controller → Mongoose service/model → MongoDB → EJS response or redirect.

## Dagdag para sa final activity

Ang sumusunod ay kailangan ng final-activity brief o para sa inventory consistency; dagdag ito sa basic CRUD examples:

- Persistent sessions with `connect-mongo`, secure production cookies, and session regeneration/destruction.
- Admin/Staff permissions and CSRF protection.
- AES-256-GCM for selected supplier notes. Passwords use bcrypt hashes.
- Atomic stock transactions, insufficient-stock checks, and unique request IDs.
- Search, filters, sorting, pagination, and dashboard summaries.
- Vercel function adapter and Atlas environment configuration.

## Mabilis na explanation habang nagde-demo

“Ang schema ang nagde-define ng structure at validation ng record. Ang model ang ginagamit para mag-CRUD sa MongoDB. Ang route ang tumatanggap ng request, ang controller ang naghahanda ng data, at ang EJS ang gumagawa ng HTML page. Naka-reference sa Product ang Category at Supplier, kaya ginagamit ang populate para makuha ang related details. Ang session middleware ang nagche-check kung logged in, at ang role middleware ang naglilimita ng Admin actions.”
