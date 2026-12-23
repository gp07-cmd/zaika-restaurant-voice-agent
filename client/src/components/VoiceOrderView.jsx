import { useState, useRef, useEffect } from 'react';
import { Mic, MicOff, Send, Volume2, VolumeX, RotateCcw, ShoppingBag, CheckCircle2, PhoneOff } from 'lucide-react';

const LANGUAGES = [
  { id: 'hinglish', label: 'Hinglish', speechLang: 'en-IN', ttsLang: 'hi-IN' },
  { id: 'hi', label: 'हिन्दी (Hindi)', speechLang: 'hi-IN', ttsLang: 'hi-IN' },
  { id: 'en', label: 'English', speechLang: 'en-IN', ttsLang: 'en-IN' },
];

const QUICK_PROMPTS = [
  'Menu mein kya hai?',
  '2 Butter Naan aur 1 Paneer Butter Masala add karo',
  'मुझे एक मसाला चाय और दो गुलाब जामुन चाहिए',
  'What is my total bill? Please confirm the order.',
];

const MENU_IMAGES = {
  'Paneer Butter Masala': 'https://images.unsplash.com/photo-1631452180519-c014fe946bc7?auto=format&fit=crop&w=200&q=80',
  'Dal Makhani': 'https://images.unsplash.com/photo-1546833999-b9f581a1996d?auto=format&fit=crop&w=200&q=80',
  'Butter Chicken': 'https://images.unsplash.com/photo-1603894584373-5ac82b2ae398?auto=format&fit=crop&w=200&q=80',
  'Chicken Biryani': 'https://images.unsplash.com/photo-1563379091339-03b21ab4a4f8?auto=format&fit=crop&w=200&q=80',
  'Veg Biryani': 'https://images.unsplash.com/photo-1589302168068-964664d93dc0?auto=format&fit=crop&w=200&q=80',
  'Butter Naan': 'https://images.unsplash.com/photo-1601050690597-df0568f70950?auto=format&fit=crop&w=200&q=80',
  'Garlic Naan': 'https://images.unsplash.com/photo-1626074353765-517a681e40be?auto=format&fit=crop&w=200&q=80',
  'Masala Chai': 'https://images.unsplash.com/photo-1561336313-0bd5e0b27ec8?auto=format&fit=crop&w=200&q=80',
  'Mango Lassi': 'https://images.unsplash.com/photo-1527661591475-527312dd65f5?auto=format&fit=crop&w=200&q=80',
  'Gulab Jamun': 'https://images.unsplash.com/photo-1666190092159-3171cf0fbb12?auto=format&fit=crop&w=200&q=80',
};

export default function VoiceOrderView({ sessionId }) {
  const [language, setLanguage] = useState('hinglish');
  const [messages, setMessages] = useState([
    {
      role: 'assistant',
      text: 'Namaste! Welcome to Zaika AI. Aap Hindi, English ya Hinglish mein apna order bol sakte hain. Aaj aap kya khana pasand karenge?',
    },
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [listening, setListening] = useState(false);
  const [ttsEnabled, setTtsEnabled] = useState(true);
  const [cart, setCart] = useState([]);
  const [bill, setBill] = useState({ subtotal: 0, tax: 0, total: 0 });
  const [confirmedOrder, setConfirmedOrder] = useState(null);
  const [ended, setEnded] = useState(false);
  const [menu, setMenu] = useState([]);
  const [voices, setVoices] = useState([]);

  const recognitionRef = useRef(null);
  const chatEndRef = useRef(null);
  const audioRef = useRef(null);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  useEffect(() => {
    fetch('/api/menu')
      .then((r) => r.json())
      .then((d) => setMenu(d.items || []))
      .catch(() => {});

    if ('speechSynthesis' in window) {
      const loadVoices = () => setVoices(window.speechSynthesis.getVoices());
      loadVoices();
      window.speechSynthesis.onvoiceschanged = loadVoices;
    }
  }, []);

  function pickBestVoice(langId) {
    if (!voices.length) return null;
    const targetPrefix = langId === 'en' ? 'en-IN' : 'hi-IN';
    const fallbackPrefix = langId === 'en' ? 'en' : 'hi';

    // Prefer Natural / Google / Online voices for human-like pronunciation
    const score = (v) => {
      let s = 0;
      if (v.lang.toLowerCase().startsWith(targetPrefix.toLowerCase())) s += 10;
      else if (v.lang.toLowerCase().startsWith(fallbackPrefix)) s += 5;
      if (/natural|neural|google|online|swara|madhur|neerja/i.test(v.name)) s += 8;
      return s;
    };

    return [...voices].sort((a, b) => score(b) - score(a))[0] || null;
  }

  async function speakText(text, langId) {
    if (!ttsEnabled) return;
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current = null;
    }

    try {
      const res = await fetch('/api/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text, language: langId }),
      });
      if (!res.ok) throw new Error('TTS request failed');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const audio = new Audio(url);
      audioRef.current = audio;
      audio.onended = () => URL.revokeObjectURL(url);
      await audio.play();
    } catch {
      // Fallback to browser speechSynthesis if /api/tts is unavailable
      if (!('speechSynthesis' in window)) return;
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      const langCfg = LANGUAGES.find((l) => l.id === langId) || LANGUAGES[0];
      utterance.lang = langCfg.ttsLang;
      const bestVoice = pickBestVoice(langId);
      if (bestVoice) utterance.voice = bestVoice;
      utterance.rate = 0.96;
      utterance.pitch = 1.02;
      window.speechSynthesis.speak(utterance);
    }
  }

  async function sendMessage(textToSend) {
    const trimmed = (textToSend ?? input).trim();
    if (!trimmed || loading) return;

    setInput('');
    setMessages((prev) => [...prev, { role: 'user', text: trimmed }]);
    setLoading(true);

    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sessionId, message: trimmed, language }),
      });
      const raw = await res.text();
      let data = {};
      try {
        data = raw ? JSON.parse(raw) : {};
      } catch {
        throw new Error('Invalid response from server. Make sure the backend is running on port 5000.');
      }
      if (!res.ok) throw new Error(data.error || `Server error (${res.status})`);
      if (!raw) throw new Error('Empty response from server. Make sure the backend is running on port 5000.');

      setMessages((prev) => [...prev, { role: 'assistant', text: data.reply }]);
      setCart(data.cart || []);
      setBill(data.bill || { subtotal: 0, tax: 0, total: 0 });
      if (data.confirmedOrder) {
        setConfirmedOrder(data.confirmedOrder);
        setEnded(true);
      }
      speakText(data.reply, language);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        { role: 'assistant', text: `Error: ${err.message}` },
      ]);
    } finally {
      setLoading(false);
    }
  }

  function toggleVoice() {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      alert('Speech Recognition is not supported in this browser. Please use Chrome or Edge, or type below.');
      return;
    }

    if (listening && recognitionRef.current) {
      recognitionRef.current.stop();
      setListening(false);
      return;
    }

    const recognition = new SpeechRecognition();
    const langCfg = LANGUAGES.find((l) => l.id === language) || LANGUAGES[0];
    recognition.lang = langCfg.speechLang;
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;

    recognition.onstart = () => setListening(true);
    recognition.onend = () => setListening(false);
    recognition.onerror = () => setListening(false);
    recognition.onresult = (event) => {
      const transcript = event.results[0][0].transcript;
      sendMessage(transcript);
    };

    recognitionRef.current = recognition;
    recognition.start();
  }

  function handleEndConversation() {
    if (recognitionRef.current && listening) {
      recognitionRef.current.stop();
      setListening(false);
    }
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current = null;
    }
    if ('speechSynthesis' in window) window.speechSynthesis.cancel();
    setEnded(true);
    setMessages((prev) => [
      ...prev,
      { role: 'assistant', text: 'Conversation ended. Click "New Order" whenever you would like to order again!' },
    ]);
  }

  async function handleReset() {
    await fetch(`/api/session/${sessionId}/reset`, { method: 'POST' });
    setCart([]);
    setBill({ subtotal: 0, tax: 0, total: 0 });
    setConfirmedOrder(null);
    setEnded(false);
    setMessages([
      {
        role: 'assistant',
        text: 'New order started! Namaste, aap kya order karna chahenge?',
      },
    ]);
  }

  return (
    <div className="grid-2">
      <div className="card">
        <div className="card-header">
          <div className="card-title">
            <Mic size={18} color="#ea580c" />
            Voice & Chat Ordering
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <div className="lang-pills">
              {LANGUAGES.map((l) => (
                <button
                  key={l.id}
                  className={`lang-pill ${language === l.id ? 'active' : ''}`}
                  onClick={() => setLanguage(l.id)}
                >
                  {l.label}
                </button>
              ))}
            </div>
            <button
              className="tab-btn"
              title={ttsEnabled ? 'Mute voice' : 'Enable voice'}
              onClick={() => setTtsEnabled((v) => !v)}
              style={{ padding: '6px 8px' }}
            >
              {ttsEnabled ? <Volume2 size={16} /> : <VolumeX size={16} />}
            </button>
          </div>
        </div>

        <div className="chat-box">
          {messages.map((m, i) => (
            <div key={i} className={`msg ${m.role}`}>
              {m.text}
            </div>
          ))}
          {loading && <div className="msg assistant">Thinking...</div>}
          <div ref={chatEndRef} />
        </div>

        <div className="voice-controls">
          <button
            className={`mic-btn ${listening ? 'listening' : ''}`}
            onClick={toggleVoice}
            disabled={ended || loading}
            title={listening ? 'Stop listening' : 'Speak your order'}
          >
            {listening ? <MicOff size={20} /> : <Mic size={20} />}
          </button>
          <input
            className="text-input"
            disabled={ended || loading}
            placeholder={
              ended
                ? 'Conversation ended — click New Order to start again'
                : language === 'hi'
                ? 'बोलें या यहाँ लिखें...'
                : 'Speak or type in Hindi, English, or Hinglish...'
            }
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && sendMessage()}
          />
          <button className="send-btn" onClick={() => sendMessage()} disabled={ended || loading}>
            <Send size={16} />
            Send
          </button>
        </div>

        <div className="quick-prompts">
          {QUICK_PROMPTS.map((q) => (
            <button key={q} className="quick-chip" disabled={ended || loading} onClick={() => sendMessage(q)}>
              {q}
            </button>
          ))}
        </div>
      </div>

      <div className="card">
        <div className="card-header">
          <div className="card-title">
            <ShoppingBag size={18} color="#ea580c" />
            Current Order & Bill
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            {!ended && (
              <button
                className="tab-btn"
                onClick={handleEndConversation}
                style={{ padding: '6px 10px', fontSize: '0.78rem', color: '#dc2626', borderColor: '#fecaca' }}
              >
                <PhoneOff size={14} /> End Chat
              </button>
            )}
            <button className="tab-btn" onClick={handleReset} style={{ padding: '6px 10px', fontSize: '0.78rem' }}>
              <RotateCcw size={14} /> New Order
            </button>
          </div>
        </div>

        {confirmedOrder && (
          <div
            style={{
              background: '#dcfce7',
              border: '1px solid #86efac',
              borderRadius: 12,
              padding: 14,
              marginBottom: 16,
              color: '#166534',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 700, marginBottom: 4 }}>
              <CheckCircle2 size={18} />
              Order #{confirmedOrder.id} Confirmed!
            </div>
            <div style={{ fontSize: '0.85rem' }}>
              Total Paid/Due: <strong>₹{confirmedOrder.total}</strong> • Status: <strong>{confirmedOrder.status}</strong>
            </div>
          </div>
        )}

        {cart.length === 0 ? (
          <p style={{ color: '#64748b', fontSize: '0.9rem', padding: '24px 0', textAlign: 'center' }}>
            Your cart is empty. Speak or type items to add them to your order.
          </p>
        ) : (
          <>
            {cart.map((item) => (
              <div key={item.menu_item_id} className="bill-row">
                <div>
                  <div style={{ fontWeight: 600 }}>{item.item_name}</div>
                  <div style={{ fontSize: '0.78rem', color: '#64748b' }}>
                    ₹{item.unit_price} × {item.quantity}
                  </div>
                </div>
                <div style={{ fontWeight: 600 }}>₹{item.unit_price * item.quantity}</div>
              </div>
            ))}
            <div className="bill-row" style={{ marginTop: 8, color: '#475569' }}>
              <span>Subtotal</span>
              <span>₹{bill.subtotal}</span>
            </div>
            <div className="bill-row" style={{ color: '#475569' }}>
              <span>GST (5%)</span>
              <span>₹{bill.tax}</span>
            </div>
            <div className="bill-total">
              <span>Grand Total</span>
              <span>₹{bill.total}</span>
            </div>
          </>
        )}

        <div style={{ marginTop: 22, paddingTop: 16, borderTop: '1px solid #e2e8f0' }}>
          <div style={{ fontWeight: 700, fontSize: '0.95rem', marginBottom: 10, color: '#0f172a' }}>
            Menu ({menu.length} items)
          </div>
          <div style={{ maxHeight: 260, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 9 }}>
            {menu.map((item) => (
              <div key={item.id} className="menu-item-card">
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <img
                    className="menu-thumb"
                    src={MENU_IMAGES[item.name] || 'https://images.unsplash.com/photo-1585937421612-70a008356fbe?auto=format&fit=crop&w=200&q=80'}
                    alt={item.name}
                  />
                  <div>
                    <div style={{ fontWeight: 600, fontSize: '0.88rem' }}>
                      <span style={{ color: item.is_veg ? '#16a34a' : '#dc2626', marginRight: 6 }}>●</span>
                      {item.name}
                    </div>
                    <div style={{ fontSize: '0.75rem', color: '#785a46' }}>
                      {item.name_hi} • {item.category}
                    </div>
                  </div>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <strong>₹{item.price}</strong>
                  <button
                    className="add-btn"
                    onClick={() => sendMessage(`Add 1 ${item.name}`)}
                  >
                    + Add
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
