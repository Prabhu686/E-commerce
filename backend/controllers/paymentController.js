const Razorpay = require('razorpay');
const crypto = require('crypto');
const Order = require('../models/Order');
const { sendSMS } = require('../services/smsService');

// Lazy-init so missing keys don't crash startup
let razorpay;
const getRazorpay = () => {
  if (!razorpay) {
    razorpay = new Razorpay({
      key_id: process.env.RAZORPAY_KEY_ID,
      key_secret: process.env.RAZORPAY_KEY_SECRET,
    });
  }
  return razorpay;
};

/**
 * POST /api/payment/create-order
 * Creates a Razorpay order for the given NexaShop order ID.
 * Returns { razorpayOrderId, amount, currency, keyId }
 */
const createRazorpayOrder = async (req, res) => {
  const { orderId } = req.body;
  if (!orderId) return res.status(400).json({ message: 'orderId required' });

  if (!process.env.RAZORPAY_KEY_ID || !process.env.RAZORPAY_KEY_SECRET) {
    return res.status(503).json({ message: 'Payment gateway not configured' });
  }

  const order = await Order.findById(orderId);
  if (!order) return res.status(404).json({ message: 'Order not found' });
  if (order.user.toString() !== req.user._id.toString())
    return res.status(403).json({ message: 'Not authorised' });
  if (order.isPaid) return res.status(400).json({ message: 'Already paid' });

  // Razorpay amount is in paise (1 INR = 100 paise)
  const razorpayOrder = await getRazorpay().orders.create({
    amount: Math.round(order.totalPrice * 100),
    currency: 'INR',
    receipt: order._id.toString(),
    notes: { nexaOrderId: order._id.toString() },
  });

  res.json({
    razorpayOrderId: razorpayOrder.id,
    amount: razorpayOrder.amount,
    currency: razorpayOrder.currency,
    keyId: process.env.RAZORPAY_KEY_ID,
  });
};

/**
 * POST /api/payment/verify
 * Verifies Razorpay signature, marks the NexaShop order as paid.
 */
const verifyPayment = async (req, res) => {
  const { razorpayOrderId, razorpayPaymentId, razorpaySignature, orderId } = req.body;

  if (!razorpayOrderId || !razorpayPaymentId || !razorpaySignature || !orderId)
    return res.status(400).json({ message: 'Missing payment verification fields' });

  // Signature check: HMAC-SHA256 of "orderId|paymentId" using key_secret
  const expectedSignature = crypto
    .createHmac('sha256', process.env.RAZORPAY_KEY_SECRET)
    .update(`${razorpayOrderId}|${razorpayPaymentId}`)
    .digest('hex');

  if (expectedSignature !== razorpaySignature)
    return res.status(400).json({ message: 'Payment verification failed — invalid signature' });

  // Mark order paid
  const order = await Order.findById(orderId).populate('user', 'name phone');
  if (!order) return res.status(404).json({ message: 'Order not found' });

  order.isPaid = true;
  order.paidAt = new Date();
  order.status = 'processing';
  order.paymentResult = { razorpayOrderId, razorpayPaymentId };
  await order.save();

  // SMS payment confirmation
  if (order.user?.phone) {
    const smsText =
      `NexaShop: Payment of Rs.${Math.round(order.totalPrice)} confirmed for Order ` +
      `#${order._id.toString().slice(-8).toUpperCase()} via ${order.paymentMethod}. ` +
      `Your order is now being processed!`;
    sendSMS(order.user.phone, smsText);
  }

  res.json({ success: true, order });
};

module.exports = { createRazorpayOrder, verifyPayment };
