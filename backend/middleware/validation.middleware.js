const { validationResult, body } = require('express-validator');

const validate = (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    // Log exactly what failed and what was received — helps debug
    console.error('Validation failed for:', req.path);
    console.error('Body received:', JSON.stringify(req.body, null, 2));
    console.error('Errors:', errors.array());
    return res.status(422).json({
      success: false,
      message: 'Validation failed',
      errors: errors.array().map(e => ({ field: e.path, message: e.msg })),
    });
  }
  next();
};

const registerValidation = [
  body('email').isEmail().normalizeEmail().withMessage('Valid email required'),
  body('password').isLength({ min: 6 }).withMessage('Password must be at least 6 characters'),
  body('full_name').trim().notEmpty().withMessage('Full name is required'),
  body('role').optional().isIn(['customer', 'restaurant_owner', 'delivery_agent']).withMessage('Invalid role'),
  validate,
];

const loginValidation = [
  body('email').isEmail().normalizeEmail(),
  body('password').notEmpty().withMessage('Password required'),
  validate,
];

// UUID v4 pattern
const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const isValidUUID = (val) => {
  if (!val) return false;
  return UUID_REGEX.test(String(val).trim());
};

const createOrderValidation = [
  body('restaurant_id')
    .custom(v => isValidUUID(v))
    .withMessage('Valid restaurant ID required'),

  body('items')
    .isArray({ min: 1 })
    .withMessage('At least one item required'),

  body('items.*.menu_item_id')
    .custom(v => isValidUUID(v))
    .withMessage('Valid menu item ID required'),

  body('items.*.quantity')
    .isInt({ min: 1 })
    .withMessage('Quantity must be at least 1'),

  body('delivery_address')
    .isObject()
    .withMessage('Delivery address required'),

  body('delivery_address.address_line1')
    .custom(v => v && String(v).trim().length > 0)
    .withMessage('Address line 1 is required'),

  body('delivery_address.city')
    .custom(v => {
      const val = v && typeof v === 'object' ? v.value : v;
      return val && String(val).trim().length > 0;
    })
    .withMessage('City is required'),

  body('delivery_address.state')
    .custom(v => {
      const val = v && typeof v === 'object' ? v.value : v;
      return val && String(val).trim().length > 0;
    })
    .withMessage('State is required'),

  body('delivery_address.postal_code')
    .custom(v => v && String(v).trim().length > 0)
    .withMessage('Postal code is required'),

  validate,
];

const restaurantValidation = [
  body('name').trim().notEmpty().withMessage('Restaurant name required'),
  body('address_line1').notEmpty().withMessage('Address required'),
  body('city').notEmpty().withMessage('City required'),
  body('state').notEmpty().withMessage('State required'),
  body('postal_code').notEmpty().withMessage('Postal code required'),
  validate,
];

const menuItemValidation = [
  body('name').trim().notEmpty().withMessage('Item name required'),
  body('price').isFloat({ min: 0 }).withMessage('Valid price required'),
  validate,
];

module.exports = {
  validate,
  registerValidation,
  loginValidation,
  createOrderValidation,
  restaurantValidation,
  menuItemValidation,
};