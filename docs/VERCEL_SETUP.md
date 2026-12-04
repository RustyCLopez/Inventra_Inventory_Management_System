# Inventra: Vercel + MongoDB Atlas

Wala pang deployment. Gamitin muna ang `npm run demo` at `http://localhost:3000` para sa local testing. Sundan lang ang guide na ito kapag handa ka nang mag-deploy.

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
3. Root directory: repository root (`./`).
4. Framework preset: **Other**. Gumagamit ang repo ng explicit `api/index.js` Vercel Function.
5. Gamitin ang Node.js 22.x o mas bagong supported LTS version.
6. Ang `vercel.json` ay may install command na `npm ci --omit=dev` at build command na `npm run check`. Iwanang walang custom static output directory. Hindi kailangan ng `npm run demo` o MongoDB binary sa Vercel.

Huwag muna pindutin ang Deploy kung local testing pa lang ang gusto mo.

## 3. Ilagay ang environment variables

Sa project settings, idagdag ang mga sumusunod para sa intended deployment environment:

| Name                 | Value                                                                     |
| -------------------- | ------------------------------------------------------------------------- |
| `NODE_ENV`           | `production`                                                              |
| `MONGODB_URI`        | Ang Atlas connection string na may `/inventra` database name              |
| `SESSION_SECRET`     | Random value na hindi bababa sa 32 characters                             |
| `ENCRYPTION_KEY`     | Exactly 64 hexadecimal characters, representing 32 random bytes           |
| `SHOW_DEMO_ACCOUNTS` | `false`                                                                   |
| `ADMIN_NAME`         | Pangalan ng unang administrator                                           |
| `ADMIN_EMAIL`        | Email ng unang administrator                                              |
| `ADMIN_PASSWORD`     | Sariling password, 10+ characters with uppercase, lowercase, and a number |

Use separate secrets and a separate database for Preview deployments if you enable them. Para makagawa ng dalawang bagong random values sa sarili mong terminal:

```powershell
node -e "const c = require('node:crypto'); console.log('SESSION_SECRET=' + c.randomBytes(48).toString('hex')); console.log('ENCRYPTION_KEY=' + c.randomBytes(32).toString('hex'))"
```

Kopyahin ang output sa Vercel settings. Huwag i-save sa tracked files. Itabi nang ligtas ang encryption key dahil kailangan ito para mabasa ang saved private notes.

## 4. Deploy kapag handa na

1. Deploy ang project pagkatapos ng local approval.
2. Buksan ang HTTPS URL na ibibigay mismo ng Vercel.
3. Buksan ang `/health`; dapat `{"status":"ok"}`.
4. Mag-login gamit ang administrator na inilagay mo sa environment variables.
5. Sa unang initialization, gagawa lang ang app ng Admin kung walang users sa database. Kapag mayroon nang users, hindi nito babaguhin o ire-reset ang accounts.
6. Alisin ang `ADMIN_PASSWORD` sa Vercel environment variables pagkatapos ma-create ang account at i-redeploy para mawala ito sa bagong function environment.
7. Sa **Team & access**, gumawa ng Staff test account gamit ang sarili mong password.

## 5. Maglagay ng fictional demo records

Puwedeng gamitin ang forms para gumawa ng sample categories, suppliers, at products. Para gamitin ang bundled seed data, gawin ito sa isang hiwalay at empty development Atlas database bago i-deploy:

1. Sa ignored local `.env`, ilagay ang Atlas URI at `NODE_ENV=development`.
2. Gamitin ang parehong encryption key sa local seeding at sa Vercel environment para mabasa ang seeded notes.
3. Patakbuhin ang `npm run seed`.
4. Mag-login pagkatapos ng deployment, gumawa ng sariling administrator, at i-deactivate ang dalawang public demo accounts sa **Team & access**. Gawin muna ang sariling Admin bago i-deactivate ang ginagamit mong account.

Huwag patakbuhin ang seed laban sa database na may records na. Sadyang nag-skip ang script kapag may existing application data. Huwag maglagay ng totoong bank details o sensitive information sa demo.

## 6. Hosted test bago submission

- Hindi naka-login: `/products` redirects to `/login`.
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

Ilagay ang totoong deployed URL sa README pagkatapos lang ng successful hosted test. Hindi pa ito nagagawa ng local tests.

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
