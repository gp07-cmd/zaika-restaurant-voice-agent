import { useState } from 'react';
import { Utensils, Mic, LayoutDashboard } from 'lucide-react';
import VoiceOrderView from './components/VoiceOrderView';
import AdminDashboard from './components/AdminDashboard';

export default function App() {
  const [tab, setTab] = useState('customer');
  const [sessionId] = useState(() => `sess-${Math.random().toString(36).slice(2, 9)}`);

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand">
          <div className="brand-icon">
            <Utensils size={20} />
          </div>
          <div>
            <h1>Zaika AI — Restaurant Voice Agent</h1>
            <p>Hindi • English • Hinglish | Gemini Tool Calling + PostgreSQL</p>
          </div>
        </div>

        <nav className="nav-tabs">
          <button
            className={`tab-btn ${tab === 'customer' ? 'active' : ''}`}
            onClick={() => setTab('customer')}
          >
            <Mic size={16} /> Customer Voice
          </button>
          <button
            className={`tab-btn ${tab === 'admin' ? 'active' : ''}`}
            onClick={() => setTab('admin')}
          >
            <LayoutDashboard size={16} /> Admin Dashboard
          </button>
        </nav>
      </header>

      <div style={{ display: tab === 'customer' ? 'block' : 'none' }}>
        <VoiceOrderView sessionId={sessionId} />
      </div>
      {tab === 'admin' && <AdminDashboard />}
    </div>
  );
}
