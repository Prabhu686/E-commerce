const Order = require('../models/Order');
const Product = require('../models/Product');
const User = require('../models/User');

/**
 * GET /api/admin/stats
 * Returns all analytics data the admin dashboard needs in one round-trip.
 */
const getAdminStats = async (req, res) => {
  const [orders, products, users] = await Promise.all([
    Order.find().lean(),
    Product.find().lean(),
    User.find().select('-password').lean(),
  ]);

  // ── Revenue ────────────────────────────────────────────────
  const paidOrders = orders.filter(o => o.isPaid);
  const totalRevenue = paidOrders.reduce((s, o) => s + (o.totalPrice || 0), 0);
  const avgOrderValue = paidOrders.length ? totalRevenue / paidOrders.length : 0;

  // ── Stock ─────────────────────────────────────────────────
  const totalStockValue = products.reduce((s, p) => s + (p.price || 0) * (p.stock || 0), 0);
  const totalStockUnits = products.reduce((s, p) => s + (p.stock || 0), 0);
  const lowStockProducts = products
    .filter(p => p.stock > 0 && p.stock <= 5)
    .sort((a, b) => a.stock - b.stock);
  const outOfStock = products.filter(p => p.stock === 0).length;

  // ── Sales ─────────────────────────────────────────────────
  const totalItemsSold = orders.reduce(
    (s, o) => s + (o.items?.reduce((ss, i) => ss + (i.qty || 0), 0) || 0), 0
  );

  // Top 5 products by qty sold across all orders
  const productSalesMap = {};
  orders.forEach(o =>
    o.items?.forEach(item => {
      productSalesMap[item.name] = (productSalesMap[item.name] || 0) + item.qty;
    })
  );
  const topProducts = Object.entries(productSalesMap)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5);

  // ── Revenue by category (paid orders only) ───────────────
  const revByCat = {};
  paidOrders.forEach(o =>
    o.items?.forEach(item => {
      const prod = products.find(p => p._id.toString() === (item.product?.toString?.() || ''));
      const cat = prod?.category || 'other';
      revByCat[cat] = (revByCat[cat] || 0) + (item.price || 0) * (item.qty || 0);
    })
  );
  const categoryRevenue = Object.entries(revByCat).sort((a, b) => b[1] - a[1]);

  // ── Last 7 calendar days revenue ─────────────────────────
  const last7 = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    const label = d.toLocaleDateString('en-IN', { month: 'short', day: 'numeric' });
    const dateStr = d.toDateString();
    const dayRevenue = paidOrders
      .filter(o => new Date(o.paidAt || o.createdAt).toDateString() === dateStr)
      .reduce((s, o) => s + (o.totalPrice || 0), 0);
    last7.push([label, dayRevenue]);
  }

  // ── Order status breakdown ────────────────────────────────
  const statusBreakdown = orders.reduce((acc, o) => {
    acc[o.status] = (acc[o.status] || 0) + 1;
    return acc;
  }, {});

  res.json({
    // Revenue
    totalRevenue,
    avgOrderValue,
    paidOrdersCount: paidOrders.length,
    totalOrders: orders.length,
    // Stock
    totalStockValue,
    totalStockUnits,
    outOfStock,
    lowStockProducts,
    // Sales
    totalItemsSold,
    topProducts,
    // Charts
    last7,
    categoryRevenue,
    statusBreakdown,
    // Users
    totalUsers: users.length,
    // Raw lists (for other tabs)
    products,
    users,
    orders: orders.map(o => ({
      ...o,
      user: users.find(u => u._id.toString() === o.user?.toString?.()) || null,
    })),
  });
};

module.exports = { getAdminStats };
