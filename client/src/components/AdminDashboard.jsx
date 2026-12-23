import { useState, useEffect } from 'react';
import { RefreshCw, UtensilsCrossed, ClipboardList } from 'lucide-react';

const STATUS_COLORS = {
  confirmed: 'blue',
  preparing: 'amber',
  ready: 'green',
  completed: 'green',
  cancelled: 'red',
};

export default function AdminDashboard() {
  const [orders, setOrders] = useState([]);
  const [menu, setMenu] = useState([]);
  const [health, setHealth] = useState(null);

  async function loadData() {
    const [ordRes, menuRes, healthRes] = await Promise.all([
      fetch('/api/orders').then((r) => r.json()),
      fetch('/api/menu?all=true').then((r) => r.json()),
      fetch('/api/health').then((r) => r.json()),
    ]);
    setOrders(ordRes.orders || []);
    setMenu(menuRes.items || []);
    setHealth(healthRes);
  }

  useEffect(() => {
    loadData();
  }, []);

  async function changeOrderStatus(id, status) {
    await fetch(`/api/orders/${id}/status`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status }),
    });
    loadData();
  }

  async function toggleAvailability(id, available) {
    await fetch(`/api/menu/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ available }),
    });
    loadData();
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      <div className="card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
        <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
          <span className={`badge ${health?.database === 'postgresql' ? 'green' : 'amber'}`}>
            DB: {health?.database || 'checking...'}
          </span>
          <span className={`badge ${health?.geminiConfigured ? 'green' : 'red'}`}>
            Gemini API: {health?.geminiConfigured ? 'Configured' : 'Missing Key'}
          </span>
        </div>
        <button className="tab-btn" onClick={loadData}>
          <RefreshCw size={15} /> Refresh
        </button>
      </div>

      <div className="card">
        <div className="card-header">
          <div className="card-title">
            <ClipboardList size={18} color="#ea580c" />
            Live Orders ({orders.length})
          </div>
        </div>
        {orders.length === 0 ? (
          <p style={{ color: '#64748b', fontSize: '0.9rem' }}>No orders placed yet.</p>
        ) : (
          <table className="table">
            <thead>
              <tr>
                <th>Order #</th>
                <th>Customer / Table</th>
                <th>Items</th>
                <th>Total</th>
                <th>Lang</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {orders.map((o) => (
                <tr key={o.id}>
                  <td><strong>#{o.id}</strong></td>
                  <td>{o.customer_name || 'Guest'} ({o.table_number || 'Takeaway'})</td>
                  <td>
                    {(o.items || []).map((it, idx) => (
                      <div key={idx}>{it.quantity}× {it.item_name}</div>
                    ))}
                  </td>
                  <td><strong>₹{o.total}</strong></td>
                  <td>{o.language}</td>
                  <td>
                    <select
                      value={o.status}
                      onChange={(e) => changeOrderStatus(o.id, e.target.value)}
                      className={`badge ${STATUS_COLORS[o.status] || 'blue'}`}
                      style={{ border: 'none', cursor: 'pointer' }}
                    >
                      <option value="confirmed">confirmed</option>
                      <option value="preparing">preparing</option>
                      <option value="ready">ready</option>
                      <option value="completed">completed</option>
                      <option value="cancelled">cancelled</option>
                    </select>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <div className="card">
        <div className="card-header">
          <div className="card-title">
            <UtensilsCrossed size={18} color="#ea580c" />
            Menu Availability ({menu.length} items)
          </div>
        </div>
        <table className="table">
          <thead>
            <tr>
              <th>Dish</th>
              <th>Hindi</th>
              <th>Category</th>
              <th>Price</th>
              <th>Available</th>
            </tr>
          </thead>
          <tbody>
            {menu.map((m) => (
              <tr key={m.id}>
                <td><strong>{m.name}</strong></td>
                <td>{m.name_hi}</td>
                <td>{m.category}</td>
                <td>₹{m.price}</td>
                <td>
                  <button
                    className={`badge ${m.available ? 'green' : 'red'}`}
                    style={{ border: 'none', cursor: 'pointer' }}
                    onClick={() => toggleAvailability(m.id, !m.available)}
                  >
                    {m.available ? 'Available' : 'Out of Stock'}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
