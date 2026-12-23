import pg from 'pg';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const { Pool } = pg;
const __dirname = path.dirname(fileURLToPath(import.meta.url));

const SEED_MENU = [
  { id: 1, name: 'Paneer Butter Masala', name_hi: 'पनीर बटर मसाला', aliases: ['paneer', 'butter paneer', 'pbm'], category: 'Main Course', price: 260, is_veg: true, available: true, description: 'Rich creamy tomato gravy with soft paneer cubes' },
  { id: 2, name: 'Dal Makhani', name_hi: 'दाल मखनी', aliases: ['dal', 'black dal', 'makhani'], category: 'Main Course', price: 220, is_veg: true, available: true, description: 'Slow-cooked black lentils with butter and cream' },
  { id: 3, name: 'Butter Chicken', name_hi: 'बटर चिकन', aliases: ['murgh makhani', 'chicken'], category: 'Main Course', price: 320, is_veg: false, available: true, description: 'Tandoori chicken simmered in spiced tomato butter gravy' },
  { id: 4, name: 'Chicken Biryani', name_hi: 'चिकन बिरयानी', aliases: ['biryani', 'hyderabadi biryani'], category: 'Rice & Biryani', price: 290, is_veg: false, available: true, description: 'Fragrant basmati rice layered with spiced chicken' },
  { id: 5, name: 'Veg Biryani', name_hi: 'वेज बिरयानी', aliases: ['vegetable biryani', 'veg pulao'], category: 'Rice & Biryani', price: 230, is_veg: true, available: true, description: 'Aromatic basmati rice cooked with mixed vegetables and spices' },
  { id: 6, name: 'Butter Naan', name_hi: 'बटर नान', aliases: ['naan', 'roti'], category: 'Breads', price: 50, is_veg: true, available: true, description: 'Soft tandoor-baked flatbread brushed with butter' },
  { id: 7, name: 'Garlic Naan', name_hi: 'गार्लिक नान', aliases: ['lahsun naan'], category: 'Breads', price: 65, is_veg: true, available: true, description: 'Tandoori naan topped with fresh garlic and coriander' },
  { id: 8, name: 'Masala Chai', name_hi: 'मसाला चाय', aliases: ['chai', 'tea'], category: 'Beverages', price: 40, is_veg: true, available: true, description: 'Indian spiced milk tea' },
  { id: 9, name: 'Mango Lassi', name_hi: 'मैंगो लस्सी', aliases: ['lassi', 'aam lassi'], category: 'Beverages', price: 90, is_veg: true, available: true, description: 'Chilled sweet yogurt drink blended with Alphonso mango' },
  { id: 10, name: 'Gulab Jamun', name_hi: 'गुलाब जामुन', aliases: ['jamun', 'sweet', 'dessert'], category: 'Desserts', price: 80, is_veg: true, available: true, description: 'Warm milk-solid dumplings soaked in cardamom sugar syrup' },
];

// In-memory fallback store when PostgreSQL is not running
const memoryStore = {
  menu: [...SEED_MENU],
  customers: [],
  orders: [],
  nextOrderId: 101,
  nextCustomerId: 1,
};

let pool = null;
let usePostgres = false;

export async function initDb() {
  const dbUrl = process.env.DATABASE_URL;
  if (!dbUrl) {
    console.log('[DB] DATABASE_URL not set — using in-memory store.');
    return;
  }

  try {
    pool = new Pool({ connectionString: dbUrl, connectionTimeoutMillis: 3000 });
    await pool.query('SELECT 1');
    const schemaSql = fs.readFileSync(path.join(__dirname, '../db/schema.sql'), 'utf-8');
    await pool.query(schemaSql);

    const { rows } = await pool.query('SELECT COUNT(*)::int AS count FROM menu_items');
    if (rows[0].count === 0) {
      const seedSql = fs.readFileSync(path.join(__dirname, '../db/seed.sql'), 'utf-8');
      await pool.query(seedSql);
    }
    usePostgres = true;
    console.log('[DB] Connected to PostgreSQL.');
  } catch (err) {
    console.warn(`[DB] PostgreSQL unavailable (${err.message}). Falling back to in-memory store.`);
    usePostgres = false;
  }
}

export function isUsingPostgres() {
  return usePostgres;
}

export async function getMenu(onlyAvailable = true) {
  if (usePostgres) {
    const q = onlyAvailable
      ? 'SELECT * FROM menu_items WHERE available = TRUE ORDER BY category, id'
      : 'SELECT * FROM menu_items ORDER BY category, id';
    const { rows } = await pool.query(q);
    return rows.map((r) => ({ ...r, price: Number(r.price) }));
  }
  return memoryStore.menu.filter((m) => (onlyAvailable ? m.available : true));
}

export async function toggleMenuAvailability(id, available) {
  if (usePostgres) {
    const { rows } = await pool.query(
      'UPDATE menu_items SET available = $1 WHERE id = $2 RETURNING *',
      [available, id]
    );
    return rows[0] ? { ...rows[0], price: Number(rows[0].price) } : null;
  }
  const item = memoryStore.menu.find((m) => m.id === Number(id));
  if (!item) return null;
  item.available = Boolean(available);
  return item;
}

export async function createOrder({ sessionId, customerName, phone, tableNumber, language, items, notes }) {
  const subtotal = items.reduce((sum, it) => sum + it.unit_price * it.quantity, 0);
  const tax = Number((subtotal * 0.05).toFixed(2)); // 5% GST
  const total = Number((subtotal + tax).toFixed(2));

  if (usePostgres) {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      let customerId = null;
      if (phone || customerName) {
        const custRes = await client.query(
          `INSERT INTO customers (name, phone, preferred_language)
           VALUES ($1, $2, $3)
           ON CONFLICT (phone) DO UPDATE SET name = COALESCE(EXCLUDED.name, customers.name)
           RETURNING id`,
          [customerName || 'Guest', phone || null, language || 'hinglish']
        );
        customerId = custRes.rows[0]?.id || null;
      }

      const orderRes = await client.query(
        `INSERT INTO orders (customer_id, session_id, table_number, language, status, subtotal, tax, total, notes)
         VALUES ($1, $2, $3, $4, 'confirmed', $5, $6, $7, $8)
         RETURNING *`,
        [customerId, sessionId, tableNumber || 'Takeaway', language || 'hinglish', subtotal, tax, total, notes || null]
      );
      const order = orderRes.rows[0];

      for (const it of items) {
        await client.query(
          `INSERT INTO order_items (order_id, menu_item_id, item_name, quantity, unit_price, line_total)
           VALUES ($1, $2, $3, $4, $5, $6)`,
          [order.id, it.menu_item_id, it.item_name, it.quantity, it.unit_price, it.unit_price * it.quantity]
        );
      }
      await client.query('COMMIT');
      return { ...order, subtotal: Number(order.subtotal), tax: Number(order.tax), total: Number(order.total), items };
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  const order = {
    id: memoryStore.nextOrderId++,
    session_id: sessionId,
    customer_name: customerName || 'Guest',
    phone: phone || null,
    table_number: tableNumber || 'Takeaway',
    language: language || 'hinglish',
    status: 'confirmed',
    subtotal,
    tax,
    total,
    notes: notes || null,
    created_at: new Date().toISOString(),
    items,
  };
  memoryStore.orders.unshift(order);
  return order;
}

export async function getOrders() {
  if (usePostgres) {
    const { rows: orders } = await pool.query(
      `SELECT o.*, c.name AS customer_name, c.phone
       FROM orders o
       LEFT JOIN customers c ON o.customer_id = c.id
       ORDER BY o.created_at DESC LIMIT 50`
    );
    const { rows: allItems } = await pool.query('SELECT * FROM order_items');
    return orders.map((o) => ({
      ...o,
      subtotal: Number(o.subtotal),
      tax: Number(o.tax),
      total: Number(o.total),
      items: allItems.filter((i) => i.order_id === o.id).map((i) => ({
        ...i,
        unit_price: Number(i.unit_price),
        line_total: Number(i.line_total),
      })),
    }));
  }
  return memoryStore.orders;
}

export async function updateOrderStatus(orderId, status) {
  if (usePostgres) {
    const { rows } = await pool.query(
      'UPDATE orders SET status = $1, updated_at = NOW() WHERE id = $2 RETURNING *',
      [status, orderId]
    );
    return rows[0] || null;
  }
  const order = memoryStore.orders.find((o) => o.id === Number(orderId));
  if (!order) return null;
  order.status = status;
  return order;
}
