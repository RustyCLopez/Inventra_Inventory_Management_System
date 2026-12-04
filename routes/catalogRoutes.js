const express = require('express');
const { requireAdmin } = require('../middleware/role');
const catalog = require('../controllers/catalogController');
module.exports = function catalogRoutes(kind) {
  const router = express.Router();
  const controller = catalog(kind);
  router.get('/', controller.index);
  router.get('/new', controller.newForm);
  router.post('/', controller.save);
  router.get('/:id/edit', controller.editForm);
  router.post('/:id/edit', controller.save);
  router.post('/:id/delete', requireAdmin, controller.remove);
  router.get('/:id', controller.show);
  return router;
};
