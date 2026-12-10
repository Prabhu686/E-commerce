const router = require('express').Router();
const { createRazorpayOrder, verifyPayment } = require('../controllers/paymentController');
const { protect } = require('../middleware/auth');

// Create Razorpay order for a placed NexaShop order
router.post('/create-order', protect, createRazorpayOrder);

// Verify Razorpay payment signature and mark order paid
router.post('/verify', protect, verifyPayment);

module.exports = router;
