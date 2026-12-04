const router = require('express').Router();
const movement = require('../controllers/movementController');
router.get('/', movement.index);
router.get('/new', movement.newForm);
router.post('/', movement.create);
module.exports = router;
