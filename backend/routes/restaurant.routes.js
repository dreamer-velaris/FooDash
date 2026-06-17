/*const express = require('express');
const router = express.Router();
const {
  getRestaurants, getRestaurant, createRestaurant, updateRestaurant,
  getMyRestaurants, getRestaurantOrders
} = require('../controllers/restaurant.controller');
const { authenticate, authorize } = require('../middleware/auth.middleware');
const { restaurantValidation } = require('../middleware/validation.middleware');

router.get('/', getRestaurants);
router.get('/owner/me', authenticate, authorize('restaurant_owner', 'admin'), getMyRestaurants);
router.get('/:id', getRestaurant);
router.post('/', authenticate, authorize('restaurant_owner', 'admin'), restaurantValidation, createRestaurant);
router.put('/:id', authenticate, authorize('restaurant_owner', 'admin'), updateRestaurant);
router.get('/:id/orders', authenticate, authorize('restaurant_owner', 'admin'), getRestaurantOrders);

module.exports = router;*/

//restaurant.routes.js
const express = require('express');
const router  = express.Router();
const {
  getRestaurants, getRestaurant, createRestaurant, updateRestaurant,
  getMyRestaurants, getRestaurantOrders, updateUserLocation,
} = require('../controllers/restaurant.controller');
const { authenticate, authorize } = require('../middleware/auth.middleware');
const { restaurantValidation } = require('../middleware/validation.middleware');

router.get ('/',              getRestaurants);
router.get ('/owner/me',      authenticate, authorize('restaurant_owner','admin'), getMyRestaurants);
router.post('/update-location', authenticate, updateUserLocation);
router.get ('/:id',           getRestaurant);
router.post('/',              authenticate, authorize('restaurant_owner','admin'), restaurantValidation, createRestaurant);
router.put ('/:id',           authenticate, authorize('restaurant_owner','admin'), updateRestaurant);
router.get ('/:id/orders',    authenticate, authorize('restaurant_owner','admin'), getRestaurantOrders);

module.exports = router;
