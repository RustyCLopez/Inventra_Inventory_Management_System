const express = require('express');
const { requireLogin } = require('../middleware/auth');
const dashboard = require('../controllers/dashboardController');
function routes(config) {
  const router = express.Router();
  router.use(require('./authRoutes')(config));
  router.use(requireLogin);
  router.get('/', (req, res) => res.redirect(302, '/dashboard'));
  router.get('/dashboard', dashboard.index);
  router.use('/products', require('./productRoutes'));
  router.use('/categories', require('./catalogRoutes')('categories'));
  router.use('/suppliers', require('./catalogRoutes')('suppliers'));
  router.use('/movements', require('./movementRoutes'));
  router.use('/users', require('./userRoutes'));
  return router;
}
module.exports = routes;
