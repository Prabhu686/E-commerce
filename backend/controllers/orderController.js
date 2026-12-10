const Order   = require('../models/Order');
const Product = require('../models/Product');
const User    = require('../models/User');
const { sendSMS, sendEmail } = require('../services/smsService');

const COUPONS = {
  SPIN5: 5, SPIN10: 10, SPIN15: 15, SPIN20: 20, FREESHIP: 0,
};

// ── Helpers ───────────────────────────────────────────────────

const orderSMSText = (order) => {
  const itemNames = order.items.map(i => i.name).join(', ');
  const short = itemNames.length > 60 ? itemNames.slice(0, 57) + '...' : itemNames;
  return (
    `NexaShop: Order #${order._id.toString().slice(-8).toUpperCase()} confirmed! ` +
    `Items: ${short}. ` +
    `Total: Rs.${Math.round(order.totalPrice)}. ` +
    `Payment: ${order.paymentMethod}. ` +
    `You earned ${order.loyaltyEarned} loyalty pts. Thank you!`
  );
};

const orderEmailHtml = (order) => {
  const rows = order.items.map(i =>
    `<tr>
      <td style="padding:8px 0;border-bottom:1px solid #1e293b;">${i.name}</td>
      <td style="padding:8px 0;border-bottom:1px solid #1e293b;text-align:center;">×${i.qty}</td>
      <td style="padding:8px 0;border-bottom:1px solid #1e293b;text-align:right;">₹${Number(i.price * i.qty).toLocaleString('en-IN')}</td>
    </tr>`
  ).join('');

  return `
  <!DOCTYPE html>
  <html>
  <body style="margin:0;padding:0;background:#0f172a;font-family:Arial,sans-serif;color:#e2e8f0;">
    <div style="max-width:520px;margin:40px auto;background:#1e293b;border-radius:16px;overflow:hidden;">
      <div style="background:linear-gradient(135deg,#059669,#10b981);padding:32px;text-align:center;">
        <h1 style="margin:0;color:#fff;font-size:28px;letter-spacing:-1px;">NexaShop</h1>
        <p style="margin:8px 0 0;color:#d1fae5;font-size:14px;">Order Confirmed ✓</p>
      </div>
      <div style="padding:32px;">
        <p style="color:#94a3b8;font-size:13px;margin:0 0 4px;">Order ID</p>
        <p style="color:#10b981;font-size:20px;font-weight:bold;font-family:monospace;margin:0 0 24px;">
          #${order._id.toString().slice(-8).toUpperCase()}
        </p>

        <table style="width:100%;border-collapse:collapse;font-size:14px;">
          <thead>
            <tr style="color:#64748b;font-size:11px;text-transform:uppercase;">
              <th style="text-align:left;padding-bottom:8px;">Item</th>
              <th style="text-align:center;padding-bottom:8px;">Qty</th>
              <th style="text-align:right;padding-bottom:8px;">Price</th>
            </tr>
          </thead>
          <tbody>${rows}</tbody>
        </table>

        <div style="margin-top:16px;border-top:1px solid #334155;padding-top:16px;">
          <div style="display:flex;justify-content:space-between;font-size:14px;margin-bottom:6px;">
            <span style="color:#94a3b8;">Subtotal</span>
            <span>₹${Number(order.itemsPrice).toLocaleString('en-IN')}</span>
          </div>
          ${order.discountAmount > 0 ? `
          <div style="display:flex;justify-content:space-between;font-size:14px;margin-bottom:6px;">
            <span style="color:#94a3b8;">Discount (${order.couponUsed})</span>
            <span style="color:#f87171;">-₹${Number(order.discountAmount).toLocaleString('en-IN')}</span>
          </div>` : ''}
          <div style="display:flex;justify-content:space-between;font-size:14px;margin-bottom:12px;">
            <span style="color:#94a3b8;">Shipping</span>
            <span>${order.shippingPrice === 0 ? '<span style="color:#10b981;">Free</span>' : `₹${order.shippingPrice}`}</span>
          </div>
          <div style="display:flex;justify-content:space-between;font-size:18px;font-weight:bold;">
            <span>Total</span>
            <span style="color:#10b981;">₹${Math.round(order.totalPrice).toLocaleString('en-IN')}</span>
          </div>
        </div>

        <div style="margin-top:24px;background:#0f172a;border-radius:12px;padding:16px;">
          <p style="margin:0 0 4px;color:#64748b;font-size:11px;text-transform:uppercase;">Shipping To</p>
          <p style="margin:0;font-size:14px;">
            ${order.shippingAddress?.fullName}<br/>
            ${order.shippingAddress?.address}<br/>
            ${order.shippingAddress?.city}, ${order.shippingAddress?.postalCode}<br/>
            ${order.shippingAddress?.country}
          </p>
        </div>

        <div style="margin-top:16px;background:#0f172a;border-radius:12px;padding:16px;display:flex;justify-content:space-between;">
          <div>
            <p style="margin:0 0 4px;color:#64748b;font-size:11px;text-transform:uppercase;">Payment</p>
            <p style="margin:0;font-size:14px;">${order.paymentMethod}</p>
          </div>
          <div style="text-align:right;">
            <p style="margin:0 0 4px;color:#64748b;font-size:11px;text-transform:uppercase;">Loyalty Earned</p>
            <p style="margin:0;font-size:14px;color:#fbbf24;">+${order.loyaltyEarned} pts</p>
          </div>
        </div>

        <p style="margin:24px 0 0;font-size:13px;color:#64748b;text-align:center;">
          Thank you for shopping with NexaShop! 🎉<br/>
          We'll notify you when your order is shipped.
        </p>
      </div>
    </div>
  </body>
  </html>`;
};

// ── Controllers ───────────────────────────────────────────────

const createOrder = async (req, res) => {
  const {
    items, shippingAddress, paymentMethod, couponUsed,
    contactMethod, contactValue,
  } = req.body;

  if (!items?.length) return res.status(400).json({ message: 'No items' });

  let itemsPrice = 0;
  for (const item of items) {
    const product = await Product.findById(item.product);
    if (!product || product.stock < item.qty)
      return res.status(400).json({ message: `${product?.name || 'Product'} out of stock` });
    itemsPrice += product.price * item.qty;
    product.stock -= item.qty;
    product.sold  += item.qty;
    await product.save();
  }

  let discountAmount = 0;
  let shippingPrice  = itemsPrice > 100 ? 0 : 9.99;

  if (couponUsed && COUPONS[couponUsed] !== undefined) {
    if (couponUsed === 'FREESHIP') shippingPrice = 0;
    else discountAmount = (itemsPrice * COUPONS[couponUsed]) / 100;
    const user = await User.findById(req.user._id);
    if (user.discountCoupon === couponUsed) { user.discountCoupon = null; await user.save(); }
  }

  const totalPrice   = itemsPrice - discountAmount + shippingPrice;
  const loyaltyEarned = Math.floor(totalPrice);

  const order = await Order.create({
    user: req.user._id, items, shippingAddress, paymentMethod,
    itemsPrice, shippingPrice, discountAmount, totalPrice,
    couponUsed, loyaltyEarned,
  });

  // Update loyalty points
  const user = await User.findById(req.user._id);
  user.loyaltyPoints += loyaltyEarned;
  user.updateLoyaltyLevel();
  await user.save();

  // ── Send confirmation via chosen contact method ────────────
  if (contactMethod === 'mobile' && contactValue) {
    sendSMS(contactValue, orderSMSText(order));
  } else if (contactMethod === 'email' && contactValue) {
    sendEmail(
      contactValue,
      `NexaShop: Order #${order._id.toString().slice(-8).toUpperCase()} Confirmed!`,
      orderEmailHtml(order)
    );
  } else if (user.phone) {
    // Fallback: use phone from profile if no contact provided
    sendSMS(user.phone, orderSMSText(order));
  }

  res.status(201).json(order);
};

const getOrderById = async (req, res) => {
  const order = await Order.findById(req.params.id).populate('user', 'name email');
  if (!order || order.user._id.toString() !== req.user._id.toString())
    return res.status(404).json({ message: 'Order not found' });
  res.json(order);
};

const payOrder = async (req, res) => {
  const order = await Order.findById(req.params.id).populate('user', 'name phone');
  if (!order) return res.status(404).json({ message: 'Not found' });
  order.isPaid   = true;
  order.paidAt   = new Date();
  order.status   = 'processing';
  await order.save();
  res.json(order);
};

const getMyOrders = async (req, res) => {
  const orders = await Order.find({ user: req.user._id }).sort({ createdAt: -1 });
  res.json(orders);
};

const getAllOrders = async (req, res) => {
  const orders = await Order.find().populate('user', 'name email').sort({ createdAt: -1 });
  res.json(orders);
};

const updateOrderStatus = async (req, res) => {
  const order = await Order.findById(req.params.id).populate('user', 'name phone');
  if (!order) return res.status(404).json({ message: 'Not found' });

  order.status = req.body.status;
  if (req.body.status === 'delivered') {
    order.isDelivered  = true;
    order.deliveredAt  = new Date();
  }
  if (req.body.trackingNumber !== undefined) order.trackingNumber = req.body.trackingNumber;
  await order.save();

  // SMS on key status changes
  const smsStatuses = {
    shipped: (
      `NexaShop: Order #${order._id.toString().slice(-8).toUpperCase()} has been SHIPPED! ` +
      `${order.trackingNumber ? `Tracking: ${order.trackingNumber}. ` : ''}Expected delivery in 3-5 days.`
    ),
    delivered: (
      `NexaShop: Order #${order._id.toString().slice(-8).toUpperCase()} DELIVERED! ` +
      `We hope you enjoy your purchase. Thank you for shopping with NexaShop!`
    ),
    cancelled: (
      `NexaShop: Order #${order._id.toString().slice(-8).toUpperCase()} has been CANCELLED. ` +
      `Refund of Rs.${Math.round(order.totalPrice)} will be processed in 5-7 days if paid online.`
    ),
  };

  if (order.user?.phone && smsStatuses[req.body.status]) {
    sendSMS(order.user.phone, smsStatuses[req.body.status]);
  }

  res.json(order);
};

const cancelOrder = async (req, res) => {
  const order = await Order.findById(req.params.id);
  if (!order) return res.status(404).json({ message: 'Not found' });
  if (order.user.toString() !== req.user._id.toString())
    return res.status(403).json({ message: 'Not authorized' });
  if (!['pending', 'processing'].includes(order.status))
    return res.status(400).json({ message: 'Cannot cancel this order' });

  order.status = 'cancelled';
  for (const item of order.items) {
    await Product.findByIdAndUpdate(item.product, { $inc: { stock: item.qty, sold: -item.qty } });
  }
  await order.save();
  res.json(order);
};

const requestReturn = async (req, res) => {
  const order = await Order.findById(req.params.id);
  if (!order) return res.status(404).json({ message: 'Not found' });
  if (order.user.toString() !== req.user._id.toString())
    return res.status(403).json({ message: 'Not authorized' });
  if (order.status !== 'delivered')
    return res.status(400).json({ message: 'Only delivered orders can be returned' });

  order.status       = 'return_requested';
  order.returnReason = req.body.reason || 'No reason provided';
  await order.save();
  res.json(order);
};

module.exports = {
  createOrder, getOrderById, payOrder, getMyOrders,
  getAllOrders, updateOrderStatus, cancelOrder, requestReturn,
};
