# Inventra: Vercel + MongoDB Atlas

**Live URL:** https://inventory-management-inventra.vercel.app

Published na ang Inventra sa Vercel. Gamitin ang guide na ito para sa hosting settings, updates, o isang hiwalay na deployment. Para sa local demo, gamitin ang `npm.cmd run demo` at `http://localhost:3000`.

## 1. Ihanda ang Atlas database

1. Sa MongoDB Atlas, gumawa o pumili ng cluster para sa project.
2. Gumawa ng database user na may read/write access sa `inventra` database. Gumamit ng sariling strong password.
3. Sa network access, payagan ang koneksyon mula sa hosting environment. Kung dynamic ang Vercel egress at gagamit ng `0.0.0.0/0` para sa classroom demo, binubuksan nito ang network access sa lahat ng IP. Panatilihing restricted ang database-user permissions at gumamit ng strong credentials.
4. Sa **Connect → Drivers → Node.js**, kunin ang connection string. Palitan ang password placeholder at ilagay ang database name bago ang `?`:

```text
mongodb+srv://DB_USER:ENCODED_PASSWORD@YOUR_CLUSTER.mongodb.net/inventra?retryWrites=true&w=majority
```

URL-encode special characters sa password. Ilagay ang totoong URI sa Vercel environment variables o sa ignored local `.env`; huwag sa GitHub o chat.

Atlas provides the replica-set support needed by the inventory transaction service.

## 2. Import ang GitHub repository sa Vercel

1. Sa Vercel, piliin ang **Add New → Project**.
2. Import `RustyCLopez/Inventra_Inventory_Management_System`.
3. Project name: `inventory-management-inventra`. Root directory: repository root (`./`).
4. Framework preset: **Other**. Gumagamit ang repo ng explicit `api/index.js` Vercel Function.
5. Node.js version: **26.x**. Function region: **Singapore (`sin1`)**, gaya ng `vercel.json`.
6. Ang `vercel.json` ay may `framework: null` para sa **Other**, install command na `npm ci --omit=dev`, at build command na `npm run check`. Iwanang walang custom static output directory. Hindi kailangan ng `npm run demo` o MongoDB binary sa Vercel.

## 3. Ilagay ang environment variables

Sa **Settings → Environment Variables**, ilagay ang mga sumusunod sa **Production** environment:

| Name             | Value                                                        |
| ---------------- | ------------------------------------------------------------ |
| `NODE_ENV`       | `production`                                                 |
| `MONGODB_URI`    | Ang Atlas connection string na may `/inventra` database name |
| `SESSION_SECRET` | Eksaktong existing value mula sa ignored local `.env`        |
| `ENCRYPTION_KEY` | Eksaktong existing value mula sa ignored local `.env`        |

**Kapag existing Atlas database ang gagamitin:** kopyahin ang `MONGODB_URI`, `SESSION_SECRET`, at `ENCRYPTION_KEY` mula sa working local `.env`. Value lang pagkatapos ng `=` ang ilagay sa Vercel. **Huwag palitan ang encryption key kapag may saved supplier notes**; hindi mababasa ng bagong key ang dating ciphertext. Ang kasalukuyang production database ay may secured Admin at Staff accounts na, kaya hindi kailangan ng `ADMIN_*` variables.

**Kapag bagong empty database lang:** puwedeng gumawa ng bagong secrets sa sarili mong terminal:

```powershell
node -e "const c = require('node:crypto'); console.log('SESSION_SECRET=' + c.randomBytes(48).toString('hex')); console.log('ENCRYPTION_KEY=' + c.randomBytes(32).toString('hex'))"
```

Kopyahin ang output sa Vercel settings at sa `.env` na gagamit sa parehong bagong database. `SESSION_SECRET` needs at least 32 characters; `ENCRYPTION_KEY` needs exactly 64 hexadecimal characters. Huwag i-save ang secrets sa tracked files. Itabi nang ligtas ang encryption key.

Sa empty database, idagdag din ang `ADMIN_NAME`, `ADMIN_EMAIL`, at `ADMIN_PASSWORD` para sa unang Admin. Gumamit ng sariling password na may 10+ characters, uppercase, lowercase, at number. Ginagamit lang ang bootstrap settings kapag walang users; hindi nito nire-reset ang existing accounts.

Use separate secrets and a separate database for Preview deployments if you enable them. Kapag may binagong environment variables, mag-redeploy para magamit ang bagong values.

## 4. Deploy o update

1. Para sa bagong project, pindutin ang **Deploy**. Para sa connected repository, ang push sa production branch ang magti-trigger ng bagong deployment.
2. Hintaying maging **Ready**, pagkatapos buksan ang HTTPS URL. Ang kasalukuyang URL ay https://inventory-management-inventra.vercel.app.
3. Buksan ang `/health`; dapat `{"status":"ok"}`.
4. Mag-login gamit ang existing Inventra account para sa database na iyon. Hindi production login ang public local-demo credentials sa README.
5. Kung bagong empty database ang ginawa, gamitin ang bootstrap Admin. Alisin ang `ADMIN_PASSWORD` pagkatapos ma-create ang account at i-redeploy para mawala ito sa bagong function environment.
6. Sa **Team & access**, gumawa o mag-manage ng sariling Staff accounts.

## 5. Maglagay ng fictional demo records

Puwedeng gamitin ang forms para gumawa ng sample categories, suppliers, at products. Para gamitin ang bundled seed data, gawin ito sa isang hiwalay at empty development Atlas database bago i-deploy:

1. Sa ignored local `.env`, ilagay ang Atlas URI at `NODE_ENV=development`.
2. Gamitin ang parehong encryption key sa local seeding at sa Vercel environment para mabasa ang seeded notes.
3. Patakbuhin ang `npm run seed`.
4. Mag-login pagkatapos ng deployment, gumawa ng sariling administrator, at i-deactivate ang dalawang public demo accounts sa **Team & access**. Gawin muna ang sariling Admin bago i-deactivate ang ginagamit mong account.

Huwag patakbuhin ang seed laban sa database na may records na. Sadyang nag-skip ang script kapag may existing application data. Huwag maglagay ng totoong bank details o sensitive information sa demo.

## 6. Hosted test bago submission

- Hindi naka-login: `/products` redirects to `/login`.
- Hindi naka-login: `/api/sync` returns JSON with status 401. Naka-login: may opaque `revision` at kasalukuyang account role; walang secrets.
- Buksan sa dalawang signed-in tabs. Gumawa o mag-edit ng fictional category sa isa; dapat mag-update ang listing sa kabila sa loob ng humigit-kumulang walong segundo. Kapag may unsaved form, maghihintay ang update at mananatili ang draft.
- Admin: create, read, edit, and delete an unused product, category, and supplier.
- Product details: ipinapakita ang actual category at supplier names through `populate()`.
- Stock in: tumataas ang balance at may movement record.
- Stock out: bumababa ang balance; blocked kapag kulang ang available units.
- Staff: blocked ang deletion, adjustments, private supplier notes, at user management.
- Account deactivation: nawawalan ng access ang dating signed-in user sa susunod na request.
- Logout: kailangan mag-login muli para sa private pages.
- Supplier notes: Admin lang ang nakakakita; ciphertext ang naka-store sa Atlas.
- Refresh at bagong request: gumagana pa rin ang MongoDB-backed session.
- Browser cookie: may `HttpOnly`, `Secure`, at `SameSite=Lax` sa HTTPS deployment.

**Confirmed hosted verification: 42 HTTP checks passed.** Kasama ang health at CSS, Admin/Staff login, secure cookies, persisted sessions, CSRF, dashboard/forms/lists/details, category/supplier/product create-edit-delete, populated relationships, AES private-note roundtrip, Staff access restrictions, related-record deletion protection, filtered pagination, search validation, 400/404 responses, at logout. Na-clean up ang temporary catalog records. Walang live stock o user-account changes sa HTTP checks na ito; ang positive initial stock, stocked-product deletion with retained history, atomic rollback, at concurrent stock-out behavior ay covered ng 29 isolated automated tests.

Successful POST forms use explicit **303 See Other** redirects. Mahalaga ito sa Vercel para GET ang kasunod na page request; hindi dapat maipadala ulit ang login form sa dashboard at magresulta sa maling "Form expired" response. Nananatili ang CSRF protection para sa invalid o stale form tokens.

## Paano gumagana ang Vercel files

`api/index.js` exports a request handler, without calling `listen()`. `services/runtime.js` caches the initialization promise, so warm invocations reuse the Express app and MongoDB connection pool. `connect-mongo` stores sessions in Atlas. `vercel.json` routes page requests to the function and includes EJS templates and public assets.

The function uses no local files for records, sessions, or encryption keys. Database records are persisted in Atlas. The local demo binary is a development dependency and is excluded from production installation.

## Kapag may error

| Symptom                         | Check                                                                                    |
| ------------------------------- | ---------------------------------------------------------------------------------------- |
| 503 initialization response     | Vercel runtime logs, missing environment variables, Atlas credentials and network access |
| Cannot sign in after deployment | HTTPS URL, `NODE_ENV=production`, bootstrap account, and Atlas `users` collection        |
| Login form expired              | Reload the page for a new CSRF token; use one hostname consistently                      |
| Transactions need a replica set | Use Atlas, not a standalone MongoDB server                                               |
| Private notes cannot decrypt    | Restore the exact encryption key used when those records were created                    |
| EJS view missing                | Keep the `includeFiles` configuration and the `views` folder in the repository           |
| Assets missing                  | Keep `public/assets` in the repository and use the provided rewrites                     |

Official references: [Vercel project configuration](https://vercel.com/docs/project-configuration/vercel-json), [Vercel rewrites](https://vercel.com/docs/routing/rewrites), [Express on Vercel](https://vercel.com/docs/frameworks/backend/express), [MongoDB Atlas connection guidance](https://www.mongodb.com/docs/atlas/connect-to-your-cluster/).
