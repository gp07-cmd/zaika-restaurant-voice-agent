import { GoogleGenAI, Type } from '@google/genai';
import { getMenu, createOrder } from './db.js';

// Per-session state: { history: [], cart: [], language: 'hinglish', confirmedOrder: null }
const sessions = new Map();

function getSession(sessionId) {
  if (!sessions.has(sessionId)) {
    sessions.set(sessionId, {
      history: [],
      cart: [],
      language: 'hinglish',
      confirmedOrder: null,
    });
  }
  return sessions.get(sessionId);
}

export function resetSession(sessionId) {
  sessions.delete(sessionId);
}

export function getSessionState(sessionId) {
  const s = getSession(sessionId);
  return {
    cart: s.cart,
    bill: computeBill(s.cart),
    language: s.language,
    confirmedOrder: s.confirmedOrder,
  };
}

function computeBill(cart) {
  const subtotal = cart.reduce((sum, item) => sum + item.unit_price * item.quantity, 0);
  const tax = Number((subtotal * 0.05).toFixed(2));
  const total = Number((subtotal + tax).toFixed(2));
  return { subtotal, tax, total };
}

function findMenuItem(menu, query) {
  const q = query.trim().toLowerCase();
  return (
    menu.find((m) => m.name.toLowerCase() === q || m.name_hi === query.trim()) ||
    menu.find(
      (m) =>
        m.name.toLowerCase().includes(q) ||
        q.includes(m.name.toLowerCase()) ||
        (m.aliases || []).some((a) => a.toLowerCase() === q || q.includes(a.toLowerCase()))
    )
  );
}

const toolDeclarations = [
  {
    name: 'get_menu',
    description: 'Fetch the current available restaurant menu items with prices in INR, categories, and Hindi names.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        category: { type: Type.STRING, description: 'Optional category filter (e.g. Main Course, Breads, Beverages, Desserts, Rice & Biryani)' },
      },
    },
  },
  {
    name: 'add_to_order',
    description: 'Add one or more quantities of a menu item to the customer current order cart.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        item_name: { type: Type.STRING, description: 'Name of the dish (English, Hindi, or common alias like naan, chai, paneer)' },
        quantity: { type: Type.INTEGER, description: 'Quantity to add (default 1)' },
      },
      required: ['item_name'],
    },
  },
  {
    name: 'remove_from_order',
    description: 'Remove or decrease quantity of an item from the customer current order cart.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        item_name: { type: Type.STRING, description: 'Name of the dish to remove' },
        quantity: { type: Type.INTEGER, description: 'Quantity to remove; omit to remove the item completely' },
      },
      required: ['item_name'],
    },
  },
  {
    name: 'calculate_bill',
    description: 'Get the current order items, subtotal, 5% GST tax, and grand total in INR.',
    parameters: {
      type: Type.OBJECT,
      properties: {},
    },
  },
  {
    name: 'confirm_order',
    description: 'Finalize and save the customer order to the kitchen/database once the customer confirms their items and bill.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        customer_name: { type: Type.STRING, description: 'Customer name if provided' },
        phone: { type: Type.STRING, description: 'Customer phone number if provided' },
        table_number: { type: Type.STRING, description: 'Table number or Takeaway' },
        notes: { type: Type.STRING, description: 'Special cooking instructions (e.g. less spicy, no onion)' },
      },
    },
  },
];

async function executeTool(name, args, session, sessionId) {
  const menu = await getMenu(true);

  if (name === 'get_menu') {
    const filtered = args?.category
      ? menu.filter((m) => m.category.toLowerCase().includes(args.category.toLowerCase()))
      : menu;
    return {
      items: filtered.map((m) => ({
        id: m.id,
        name: m.name,
        name_hi: m.name_hi,
        category: m.category,
        price: m.price,
        is_veg: m.is_veg,
      })),
    };
  }

  if (name === 'add_to_order') {
    const qty = Math.max(1, Number(args?.quantity) || 1);
    const match = findMenuItem(menu, args?.item_name || '');
    if (!match) {
      return { success: false, error: `Item "${args?.item_name}" not found on the available menu.` };
    }
    const existing = session.cart.find((c) => c.menu_item_id === match.id);
    if (existing) {
      existing.quantity += qty;
    } else {
      session.cart.push({
        menu_item_id: match.id,
        item_name: match.name,
        item_name_hi: match.name_hi,
        quantity: qty,
        unit_price: match.price,
      });
    }
    return { success: true, added: { name: match.name, quantity: qty, unit_price: match.price }, cart: session.cart, bill: computeBill(session.cart) };
  }

  if (name === 'remove_from_order') {
    const q = (args?.item_name || '').toLowerCase();
    const idx = session.cart.findIndex(
      (c) => c.item_name.toLowerCase().includes(q) || q.includes(c.item_name.toLowerCase())
    );
    if (idx === -1) {
      return { success: false, error: `Item "${args?.item_name}" is not in the current order.` };
    }
    const qty = args?.quantity ? Number(args.quantity) : null;
    if (qty && session.cart[idx].quantity > qty) {
      session.cart[idx].quantity -= qty;
    } else {
      session.cart.splice(idx, 1);
    }
    return { success: true, cart: session.cart, bill: computeBill(session.cart) };
  }

  if (name === 'calculate_bill') {
    return { cart: session.cart, bill: computeBill(session.cart) };
  }

  if (name === 'confirm_order') {
    if (session.cart.length === 0) {
      return { success: false, error: 'Cannot confirm an empty order. Ask the customer what they would like to order first.' };
    }
    const order = await createOrder({
      sessionId,
      customerName: args?.customer_name,
      phone: args?.phone,
      tableNumber: args?.table_number,
      language: session.language,
      items: session.cart,
      notes: args?.notes,
    });
    session.confirmedOrder = order;
    session.cart = [];
    return { success: true, order };
  }

  return { error: `Unknown tool: ${name}` };
}

const SYSTEM_INSTRUCTION = `You are "Zaika AI", a warm, fast, and accurate restaurant voice ordering assistant for an Indian restaurant.
You MUST understand and respond naturally in Hindi (Devanagari), English, or Hinglish (Romanized Hindi + English) — matching the customer's language or requested language.
Keep responses concise and conversational (2-4 short sentences max) because they will be spoken aloud via Text-to-Speech.

Rules:
1. Always use the tools (get_menu, add_to_order, remove_from_order, calculate_bill, confirm_order) — never invent prices or menu items.
2. When the customer asks for the menu, call get_menu and summarize a few popular items or the requested category.
3. When the customer orders items, call add_to_order for each item, then briefly confirm what was added and the updated total.
4. Before calling confirm_order, read back the ordered items and the calculated bill (subtotal, 5% GST, and total in ₹ / rupees) and ask for confirmation, OR if the customer already explicitly said "confirm" / "haan order kar do" / "place the order", call confirm_order right away.
5. After confirm_order succeeds, thank the customer in their language and share their Order ID and total.`;

export async function handleChatTurn({ sessionId, message, language }) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'your_gemini_api_key_here') {
    throw new Error('GEMINI_API_KEY is not configured in server/.env');
  }

  const session = getSession(sessionId);
  if (language) session.language = language;

  const ai = new GoogleGenAI({ apiKey });
  const model = process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite';

  const langHint =
    session.language === 'hi'
      ? '[Respond in natural Hindi (Devanagari script)]'
      : session.language === 'en'
      ? '[Respond in natural English]'
      : '[Respond in natural Hinglish (conversational Hindi-English mix)]';

  session.history.push({
    role: 'user',
    parts: [{ text: `${langHint} ${message}` }],
  });

  let response = await ai.models.generateContent({
    model,
    contents: session.history,
    config: {
      systemInstruction: SYSTEM_INSTRUCTION,
      tools: [{ functionDeclarations: toolDeclarations }],
    },
  });

  // Handle up to 5 tool-calling rounds
  let rounds = 0;
  while (response.functionCalls && response.functionCalls.length > 0 && rounds < 5) {
    rounds++;
    const modelParts = response.candidates?.[0]?.content?.parts || [];
    session.history.push({ role: 'model', parts: modelParts });

    const functionResponses = [];
    for (const fc of response.functionCalls) {
      const result = await executeTool(fc.name, fc.args, session, sessionId);
      functionResponses.push({
        functionResponse: {
          name: fc.name,
          response: result,
        },
      });
    }

    session.history.push({ role: 'user', parts: functionResponses });

    response = await ai.models.generateContent({
      model,
      contents: session.history,
      config: {
        systemInstruction: SYSTEM_INSTRUCTION,
        tools: [{ functionDeclarations: toolDeclarations }],
      },
    });
  }

  const replyText = response.text || 'Sorry, I could not process that. Please try again.';
  session.history.push({ role: 'model', parts: [{ text: replyText }] });

  return {
    reply: replyText,
    language: session.language,
    cart: session.cart,
    bill: computeBill(session.cart),
    confirmedOrder: session.confirmedOrder,
  };
}
