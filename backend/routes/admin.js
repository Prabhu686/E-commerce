const router = require('express').Router();
const { getAdminStats } = require('../controllers/adminController');
const { protect, admin } = require('../middleware/auth');

// Single endpoint — full analytics + all lists in one call
router.get('/stats', protect, admin, getAdminStats);

module.exports = router;
