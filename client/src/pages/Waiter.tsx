import { useEffect, useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import socket from '../socket';
import type { Table, Ticket, MenuItem, Category, CartItem, OrderItem } from '../types';

type View = 'tables' | 'table_detail' | 'menu_browser';

const STATUS_LABEL: Record<string, string> = {
  pending: 'Pendiente',
  preparing: 'Preparando',
  ready: '✅ Listo',
  served: 'Servido',
};

const STATUS_COLOR: Record<string, string> = {
  pending: 'bg-yellow-100 text-yellow-800',
  preparing: 'bg-blue-100 text-blue-800',
  ready: 'bg-green-100 text-green-800',
  served: 'bg-gray-100 text-gray-500',
};

export default function Waiter() {
  const navigate = useNavigate();
  const [view, setView] = useState<View>('tables');
  const [tables, setTables] = useState<Table[]>([]);
  const [selectedTable, setSelectedTable] = useState<Table | null>(null);
  const [ticket, setTicket] = useState<Ticket | null>(null);
  const [menuItems, setMenuItems] = useState<MenuItem[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [activeCat, setActiveCat] = useState<number | null>(null);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [noteItem, setNoteItem] = useState<number | null>(null);
  const [noteText, setNoteText] = useState('');
  const [sending, setSending] = useState(false);

  const fetchTables = useCallback(async () => {
    const r = await fetch('/api/tables');
    setTables(await r.json());
  }, []);

  const fetchTicket = useCallback(async (tableId: number) => {
    const r = await fetch(`/api/tickets/table/${tableId}`);
    const data = await r.json();
    setTicket(data);
  }, []);

  useEffect(() => {
    fetchTables();
    fetch('/api/menu').then(r => r.json()).then(setMenuItems);
    fetch('/api/categories').then(r => r.json()).then((cats: Category[]) => {
      setCategories(cats);
      if (cats.length > 0) setActiveCat(cats[0].id);
    });
  }, [fetchTables]);

  useEffect(() => {
    socket.on('tables_updated', fetchTables);
    socket.on('orders_updated', () => {
      if (selectedTable) fetchTicket(selectedTable.id);
    });
    return () => {
      socket.off('tables_updated', fetchTables);
      socket.off('orders_updated');
    };
  }, [fetchTables, fetchTicket, selectedTable]);

  async function openTable(table: Table) {
    setSelectedTable(table);
    await fetchTicket(table.id);
    setView('table_detail');
  }

  async function ensureTicket() {
    if (ticket) return ticket;
    const r = await fetch('/api/tickets', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ table_id: selectedTable!.id }),
    });
    const t = await r.json();
    setTicket(t);
    return t as Ticket;
  }

  async function sendCart() {
    if (cart.length === 0) return;
    setSending(true);
    const t = await ensureTicket();
    await fetch(`/api/tickets/${t.id}/items`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        items: cart.map(c => ({
          menu_item_id: c.menu_item_id,
          quantity: c.quantity,
          notes: c.notes,
        })),
      }),
    });
    setCart([]);
    await fetchTicket(selectedTable!.id);
    setSending(false);
    setView('table_detail');
  }

  async function markServed(item: OrderItem) {
    await fetch(`/api/items/${item.id}/status`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'served' }),
    });
    await fetchTicket(selectedTable!.id);
  }

  async function closeTable() {
    if (!ticket) return;
    if (!confirm(`¿Cerrar ${selectedTable?.name}? Total: ${total.toFixed(2)}€`)) return;
    await fetch(`/api/tickets/${ticket.id}/close`, { method: 'POST' });
    setTicket(null);
    setView('tables');
    fetchTables();
  }

  function addToCart(item: MenuItem) {
    setCart(prev => {
      const existing = prev.find(c => c.menu_item_id === item.id);
      if (existing) {
        return prev.map(c => c.menu_item_id === item.id
          ? { ...c, quantity: c.quantity + 1 } : c);
      }
      return [...prev, { menu_item_id: item.id, name: item.name, price: item.price, quantity: 1, notes: '' }];
    });
  }

  function changeQty(id: number, delta: number) {
    setCart(prev => {
      const updated = prev.map(c => c.menu_item_id === id
        ? { ...c, quantity: c.quantity + delta } : c);
      return updated.filter(c => c.quantity > 0);
    });
  }

  const filteredItems = activeCat
    ? menuItems.filter(m => m.category_id === activeCat && m.available)
    : [];

  const total = ticket?.items
    .filter(i => i.status !== 'served' || true)
    .reduce((s, i) => s + i.item_price * i.quantity, 0) ?? 0;

  const cartTotal = cart.reduce((s, c) => s + c.price * c.quantity, 0);
  const cartCount = cart.reduce((s, c) => s + c.quantity, 0);

  const activeItems = ticket?.items.filter(i => i.status !== 'served') ?? [];
  const readyItems = ticket?.items.filter(i => i.status === 'ready') ?? [];

  // ── Tables View ────────────────────────────────────────────────────────────

  if (view === 'tables') {
    return (
      <div className="min-h-screen bg-gray-100 flex flex-col">
        <header className="bg-orange-500 text-white px-4 py-4 flex items-center gap-3 shadow">
          <button onClick={() => navigate('/')} className="text-2xl">←</button>
          <h1 className="text-xl font-bold">Mesas</h1>
        </header>

        <div className="flex-1 p-4 grid grid-cols-3 gap-3 content-start">
          {tables.map(table => (
            <button
              key={table.id}
              onClick={() => openTable(table)}
              className={`card p-4 flex flex-col items-center gap-1 transition-all active:scale-95
                ${table.status === 'occupied' ? 'border-2 border-orange-400' : ''}`}
            >
              <span className="text-2xl">{table.status === 'occupied' ? '🔴' : '🟢'}</span>
              <span className="font-bold text-sm">{table.name}</span>
              {table.status === 'occupied' && (
                <span className="text-xs text-orange-600 font-semibold">
                  {table.current_total.toFixed(2)}€
                </span>
              )}
              {table.ready_count > 0 && (
                <span className="text-xs bg-green-500 text-white px-2 py-0.5 rounded-full">
                  ✅ {table.ready_count}
                </span>
              )}
            </button>
          ))}
        </div>

        <div className="p-4 bg-white border-t flex gap-3 text-sm">
          <span className="flex items-center gap-1"><span>🟢</span> Libre</span>
          <span className="flex items-center gap-1"><span>🔴</span> Ocupada</span>
          <span className="flex items-center gap-1"><span>✅</span> Platos listos</span>
        </div>
      </div>
    );
  }

  // ── Table Detail View ──────────────────────────────────────────────────────

  if (view === 'table_detail') {
    return (
      <div className="min-h-screen bg-gray-100 flex flex-col">
        <header className="bg-orange-500 text-white px-4 py-4 flex items-center gap-3 shadow">
          <button onClick={() => { setView('tables'); setSelectedTable(null); setTicket(null); }}
            className="text-2xl">←</button>
          <h1 className="text-xl font-bold flex-1">{selectedTable?.name}</h1>
          <span className="text-orange-200 font-mono">{total.toFixed(2)}€</span>
        </header>

        <div className="flex-1 overflow-y-auto p-4 space-y-3">
          {readyItems.length > 0 && (
            <div className="bg-green-50 border-2 border-green-400 rounded-2xl p-3">
              <p className="font-bold text-green-700 mb-2">🔔 Platos listos para servir</p>
              {readyItems.map(item => (
                <div key={item.id} className="flex items-center justify-between py-1">
                  <span className="font-medium">{item.quantity}× {item.item_name}</span>
                  <button
                    onClick={() => markServed(item)}
                    className="text-xs bg-green-500 text-white px-3 py-1 rounded-full"
                  >Servido</button>
                </div>
              ))}
            </div>
          )}

          {activeItems.length > 0 ? (
            <div className="card divide-y divide-gray-100">
              {activeItems.map(item => (
                <div key={item.id} className="px-4 py-3 flex items-center gap-2">
                  <div className="flex-1">
                    <p className="font-medium">{item.quantity}× {item.item_name}</p>
                    {item.notes && <p className="text-xs text-gray-500 italic">{item.notes}</p>}
                    <p className="text-xs text-gray-500">
                      {(item.item_price * item.quantity).toFixed(2)}€
                    </p>
                  </div>
                  <span className={`text-xs px-2 py-1 rounded-full font-medium ${STATUS_COLOR[item.status]}`}>
                    {STATUS_LABEL[item.status]}
                  </span>
                </div>
              ))}
            </div>
          ) : (
            !ticket && (
              <div className="text-center text-gray-500 py-10">
                <p className="text-4xl mb-2">📋</p>
                <p>Mesa libre — empieza un pedido</p>
              </div>
            )
          )}
        </div>

        <div className="p-4 space-y-2 bg-white border-t">
          <button
            onClick={() => setView('menu_browser')}
            className="btn-primary w-full text-lg"
          >
            + Añadir pedido
          </button>
          {ticket && (
            <button onClick={closeTable} className="btn-danger w-full">
              💳 Cobrar y cerrar mesa — {total.toFixed(2)}€
            </button>
          )}
        </div>
      </div>
    );
  }

  // ── Menu Browser View ──────────────────────────────────────────────────────

  return (
    <div className="min-h-screen bg-gray-100 flex flex-col">
      <header className="bg-orange-500 text-white px-4 py-4 flex items-center gap-3 shadow">
        <button onClick={() => { setView('table_detail'); setCart([]); }} className="text-2xl">←</button>
        <h1 className="text-xl font-bold flex-1">Añadir — {selectedTable?.name}</h1>
        {cartCount > 0 && (
          <span className="bg-white text-orange-500 rounded-full px-3 py-1 font-bold text-sm">
            {cartCount} | {cartTotal.toFixed(2)}€
          </span>
        )}
      </header>

      {/* Category tabs */}
      <div className="bg-white shadow-sm overflow-x-auto">
        <div className="flex gap-0 min-w-max">
          {categories.map(cat => (
            <button
              key={cat.id}
              onClick={() => setActiveCat(cat.id)}
              className={`px-4 py-3 font-medium text-sm whitespace-nowrap border-b-2 transition-colors
                ${activeCat === cat.id
                  ? 'border-orange-500 text-orange-600'
                  : 'border-transparent text-gray-600'}`}
            >
              {cat.emoji} {cat.name}
            </button>
          ))}
        </div>
      </div>

      {/* Items grid */}
      <div className="flex-1 overflow-y-auto p-4 grid grid-cols-2 gap-3">
        {filteredItems.map(item => {
          const cartEntry = cart.find(c => c.menu_item_id === item.id);
          return (
            <div key={item.id} className="card p-3 flex flex-col gap-2">
              <div className="flex-1">
                <p className="font-semibold text-sm leading-tight">{item.name}</p>
                <p className="text-orange-600 font-bold">{item.price.toFixed(2)}€</p>
              </div>

              {cartEntry ? (
                <div>
                  <div className="flex items-center justify-between bg-orange-50 rounded-xl px-2 py-1">
                    <button
                      onClick={() => changeQty(item.id, -1)}
                      className="text-xl font-bold text-orange-600 w-8 h-8 flex items-center justify-center"
                    >−</button>
                    <span className="font-bold text-orange-600">{cartEntry.quantity}</span>
                    <button
                      onClick={() => addToCart(item)}
                      className="text-xl font-bold text-orange-600 w-8 h-8 flex items-center justify-center"
                    >+</button>
                  </div>
                  <button
                    onClick={() => { setNoteItem(item.id); setNoteText(cartEntry.notes); }}
                    className="text-xs text-gray-500 mt-1 w-full text-left truncate"
                  >
                    {cartEntry.notes ? `📝 ${cartEntry.notes}` : '+ nota'}
                  </button>
                </div>
              ) : (
                <button
                  onClick={() => addToCart(item)}
                  className="btn-primary py-2 text-sm"
                >Añadir</button>
              )}
            </div>
          );
        })}
      </div>

      {/* Cart button */}
      {cart.length > 0 && (
        <div className="p-4 bg-white border-t">
          <button
            onClick={sendCart}
            disabled={sending}
            className="btn-primary w-full text-lg"
          >
            {sending ? 'Enviando...' : `📤 Enviar pedido — ${cartTotal.toFixed(2)}€`}
          </button>
        </div>
      )}

      {/* Note modal */}
      {noteItem !== null && (
        <div className="fixed inset-0 bg-black/50 flex items-end z-50">
          <div className="bg-white rounded-t-3xl w-full p-6 space-y-4">
            <h3 className="font-bold text-lg">Nota para el artículo</h3>
            <input
              autoFocus
              type="text"
              value={noteText}
              onChange={e => setNoteText(e.target.value)}
              placeholder="ej. sin cebolla, poco hecho..."
              className="w-full border-2 border-gray-200 rounded-xl px-4 py-3 text-lg focus:border-orange-400 outline-none"
            />
            <div className="flex gap-3">
              <button onClick={() => setNoteItem(null)} className="btn-secondary flex-1">Cancelar</button>
              <button
                onClick={() => {
                  if (noteItem !== null) {
                    setCart(prev => prev.map(c =>
                      c.menu_item_id === noteItem ? { ...c, notes: noteText } : c
                    ));
                  }
                  setNoteItem(null);
                }}
                className="btn-primary flex-1"
              >Guardar</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
