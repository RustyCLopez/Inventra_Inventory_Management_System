const path = require('node:path');
const express = require('express');
const session = require('express-session');
const MongoStore = require('connect-mongo');
const helmet = require('helmet');
const mongoose = require('mongoose');
const csrf = require('./middleware/csrf');
const { loadUser } = require('./middleware/auth');
const { viewHelpers } = require('./utils/view');
const { userMessage } = require('./utils/errors');
const routes = require('./routes');

function createApp(config) {
  const app = express();
  app.locals.config = config;
  app.disable('x-powered-by');
  if (config.production) app.set('trust proxy', 1);
  app.set('view engine', 'ejs');
  app.set('views', path.join(__dirname, 'views'));
  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'"],
          styleSrc: ["'self'"],
          imgSrc: ["'self'", 'data:'],
          fontSrc: ["'self'"],
          objectSrc: ["'none'"],
          formAction: ["'self'"],
          frameAncestors: ["'none'"],
          upgradeInsecureRequests: config.production ? [] : null,
        },
      },
      strictTransportSecurity: config.production ? undefined : false,
    })
  );
  app.use(
    express.static(path.join(__dirname, 'public'), {
      maxAge: config.production ? '1d' : 0,
      index: false,
    })
  );
  app.get('/vendor/bootstrap.min.css', (req, res) =>
    res.sendFile(require.resolve('bootstrap/dist/css/bootstrap.min.css'))
  );
  app.get('/health', (req, res) =>
    res
      .status(mongoose.connection.readyState === 1 ? 200 : 503)
      .json({ status: mongoose.connection.readyState === 1 ? 'ok' : 'unavailable' })
  );
  app.use((req, res, next) => {
    res.set('Cache-Control', 'private, no-store');
    next();
  });
  app.use(express.urlencoded({ extended: false, limit: '24kb', parameterLimit: 40 }));
  const sessionStore = MongoStore.create({
    client: mongoose.connection.getClient(),
    dbName: mongoose.connection.name,
    collectionName: 'sessions',
    ttl: 8 * 60 * 60,
    autoRemove: 'native',
    touchAfter: 60,
  });
  sessionStore.on('error', () =>
    console.error('Session store error. Check the database connection.')
  );
  app.locals.sessionStore = sessionStore;
  app.use(
    session({
      name: 'inventra.sid',
      secret: config.sessionSecret,
      resave: false,
      saveUninitialized: false,
      store: sessionStore,
      cookie: {
        httpOnly: true,
        secure: config.production,
        sameSite: 'lax',
        maxAge: 8 * 60 * 60 * 1000,
      },
    })
  );
  app.use(viewHelpers);
  app.use(loadUser);
  app.use(csrf);
  app.use(routes(config));
  app.use((req, res) =>
    res.status(404).render('error', {
      title: 'Page not found',
      status: 404,
      message: 'We could not find the page you are looking for.',
    })
  );
  app.use((error, req, res, next) => {
    if (res.headersSent) return next(error);
    const message = userMessage(error);
    const status = error.status || (message ? 400 : 500);
    if (status >= 500)
      console.error(
        'Request failed:',
        error.name,
        error.code || '',
        error instanceof mongoose.Error
          ? 'Database operation failed.'
          : 'Internal operation failed.'
      );
    if (req.path.startsWith('/api/'))
      return res.status(status).json({
        message: message || 'Updates are temporarily unavailable. Please try again.',
      });
    res.status(status).render('error', {
      title: status === 403 ? 'Access denied' : 'Something went wrong',
      status,
      message:
        message ||
        (status === 413
          ? 'This form is too large.'
          : 'The request could not be completed. Please try again.'),
    });
  });
  return app;
}
module.exports = { createApp };
