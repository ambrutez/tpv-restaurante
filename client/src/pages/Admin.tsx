import { useEffect, useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import socket from '../socket';
import type { Ticket, MenuItem, Category } from '../types';

type Tab = 'mesas' | 'carta' | 'historial';

export default function Admin() {
  const navigate = useNavigate();
  const [tab, setTab] = useState<Tab>('mesas');
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [history, setHistory] = useState<Ticket[]>([]);
  const [menuItems, setMenuItems] = useState<MenuItem[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);

  // New item form
  const [newName, setNewName] = useState('');
  const [newPrice, setNewPrice] = useState('');
  const [newCat, setNewCat] = useState<number | ''>('');
  const [editItem, setEditItem] = useState<MenuItem | null>(null);

  const fetchActive = useCallback(async () => {
    const r = await fetch('/api/admin/active');
    setTickets(await r.json());
  }, []);

  const fetchHistory = useCallback(async () => {
    const r = await fetch('/api/admin/history');
    setHistory(await r.json());
  }, []);

  const fetchMenu = useCallback(async () => {
    const [mR, cR] = await Promise.all([
      fetch('/api/menu'),
      fetch('/api/categories'),
    ]);
    setMenuItems(await mR.json());
    setCategories(await cR.json());
  }, []);

  useEffect(() => {
    fetchActive();
    fetchMenu();
    socket.on('tables_updated', fetchActive);
    socket.on('orders_updated', fetchActive);
    return () => {
      socket.off('tables_updated', fetchActive);
      socket.off('orders_updated', fetchActive);
    };
  }, [fetchActive, fetchMenu]);

  useEffect(() => {
    if (tab === 'historial') fetchHistory();
  }, [tab, fetchHistory]);

  async function closeTicket(ticket: Ticket) {
    if (!confirm(`¿Cerrar ${ticket.table_name}? Total: ${(ticket.total ?? 0).toFixed(2)}€`)) return;
    await fetch(`/api/tickets/${ticket.id}/close`, { method: 'POST' });
    fetchActive();
  }

  async function toggleAvailable(item: MenuItem) {
    await fetch(`/api/menu/items/${item.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ available: item.available ? 0 : 1 }),
    });
    fetchMenu();
  }

  async function addItem() {
    if (!newName || !newPrice || !newCat) return;
    await fetch('/api/menu/items', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: newName, price: parseFloat(newPrice), category_id: newCat }),
    });
    setNewName(''); setNewPrice(''); setNewCat('');
    fetchMenu();
  }

  async function saveEdit() {
    if (!editItem) return;
    await fetch(`/api/menu/items/${editItem.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: editItem.name, price: editItem.price }),
    });
    setEditItem(null);
    fetchMenu();
  }

  async function deleteItem(id: number) {
    if (!confirm('¿Eliminar este artículo?')) return;
    await fetch(`/api/menu/items/${id}`, { method: 'DELETE' });
    fetchMenu();
  }

  const totalDay = history.reduce((s, t) => s + (t.total ?? 0), 0);
  const catMap = categories.reduce((m, c) => ({ ...m, [c.id]: c }), {} as Record<number, Category>);

  return (
    <div className="min-h-screen bg-gray-100 flex flex-col">
      <header className="bg-blue-600 text-white px-4 py-4 flex items-center gap-3 shadow">
        <button onClick={() => navigate('/')} className="text-2xl">←</button>
        <h1 className="text-xl font-bold flex-1">📊 Administración</h1>
      </header>

      {/* Tabs */}
      <div className="bg-white border-b flex">
        {(['mesas', 'carta', 'historial'] as Tab[]).map(t => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={`flex-1 py-3 font-medium text-sm capitalize border-b-2 transition-colors
              ${tab === t ? 'border-blue-600 text-blue-600' : 'border-transparent text-gray-500'}`}
          >
            {t === 'mesas' ? '🪑 Mesas' : t === 'carta' ? '📋 Carta' : '📜 Historial'}
          </button>
        ))}
      </div>

      <div className="flex-1 overflow-y-auto p-4">

        {/* ── Mesas tab ──────────────────────────────────────────────── */}
        {tab === 'mesas' && (
          <div className="space-y-3">
            {tickets.length === 0 ? (
              <div className="text-center text-gray-500 py-10">
                <p className="text-4xl mb-2">🪑</p>
                <p>No hay mesas ocupadas</p>
              </div>
            ) : (
              tickets.map(ticket => (
                <div key={ticket.id} className="card p-4">
                  <div className="flex items-start justify-between">
                    <div>
                      <h3 className="font-bold text-lg">{ticket.table_name}</h3>
                      <p className="text-sm text-gray-500">
                        Abierta a las {new Date(ticket.opened_at).toLocaleTimeString('es', {
                          hour: '2-digit', minute: '2-digit'
                        })}
                      </p>
                      <p className="text-sm text-gray-600">{ticket.item_count} artículos</p>
                    </div>
                    <div className="text-right">
                      <p className="text-2xl font-bold text-orange-600">
                        {(ticket.total ?? 0).toFixed(2)}€
                      </p>
                      <button
                        onClick={() => closeTicket(ticket)}
                        className="mt-2 text-sm bg-red-500 text-white px-4 py-2 rounded-xl"
                      >
                        💳 Cobrar
                      </button>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {/* ── Carta tab ──────────────────────────────────────────────── */}
        {tab === 'carta' && (
          <div className="space-y-4">
            {/* Add item form */}
            <div className="card p-4 space-y-3">
              <h3 className="font-bold">Añadir artículo</h3>
              <input
                type="text"
                placeholder="Nombre"
                value={newName}
                onChange={e => setNewName(e.target.value)}
                className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm"
              />
              <div className="flex gap-2">
                <input
                  type="number"
                  placeholder="Precio €"
                  value={newPrice}
                  step="0.50"
                  onChange={e => setNewPrice(e.target.value)}
                  className="flex-1 border border-gray-200 rounded-xl px-3 py-2 text-sm"
                />
                <select
                  value={newCat}
                  onChange={e => setNewCat(Number(e.target.value))}
                  className="flex-1 border border-gray-200 rounded-xl px-3 py-2 text-sm"
                >
                  <option value="">Categoría</option>
                  {categories.map(c => (
                    <option key={c.id} value={c.id}>{c.emoji} {c.name}</option>
                  ))}
                </select>
              </div>
              <button
                onClick={addItem}
                disabled={!newName || !newPrice || !newCat}
                className="btn-primary w-full disabled:opacity-40"
              >+ Añadir</button>
            </div>

            {/* Items list grouped by category */}
            {categories.map(cat => {
              const catItems = menuItems.filter(m => m.category_id === cat.id);
              if (catItems.length === 0) return null;
              return (
                <div key={cat.id} className="card overflow-hidden">
                  <div className="bg-gray-50 px-4 py-2 border-b">
                    <h3 className="font-semibold">{cat.emoji} {cat.name}</h3>
                  </div>
                  <div className="divide-y">
                    {catItems.map(item => (
                      <div key={item.id} className="px-4 py-3 flex items-center gap-2">
                        {editItem?.id === item.id ? (
                          <div className="flex-1 flex gap-2">
                            <input
                              value={editItem.name}
                              onChange={e => setEditItem({ ...editItem, name: e.target.value })}
                              className="flex-1 border border-gray-200 rounded-lg px-2 py-1 text-sm"
                            />
                            <input
                              type="number"
                              value={editItem.price}
                              step="0.50"
                              onChange={e => setEditItem({ ...editItem, price: parseFloat(e.target.value) })}
                              className="w-20 border border-gray-200 rounded-lg px-2 py-1 text-sm"
                            />
                            <button onClick={saveEdit} className="text-green-600 font-bold">✓</button>
                            <button onClick={() => setEditItem(null)} className="text-gray-400">✕</button>
                          </div>
                        ) : (
                          <>
                            <div className="flex-1">
                              <span className={`font-medium text-sm ${!item.available ? 'line-through text-gray-400' : ''}`}>
                                {item.name}
                              </span>
                              <span className="text-orange-600 text-sm ml-2">{item.price.toFixed(2)}€</span>
                            </div>
                            <button
                              onClick={() => toggleAvailable(item)}
                              className={`text-xs px-2 py-1 rounded-full ${item.available
                                ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-500'}`}
                            >
                              {item.available ? 'Disponible' : 'Agotado'}
                            </button>
                            <button
                              onClick={() => setEditItem(item)}
                              className="text-blue-500 p-1"
                            >✏️</button>
                            <button
                              onClick={() => deleteItem(item.id)}
                              className="text-red-500 p-1"
                            >🗑️</button>
                          </>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* ── Historial tab ──────────────────────────────────────────── */}
        {tab === 'historial' && (
          <div className="space-y-3">
            <div className="card p-4 flex justify-between items-center">
              <span className="font-medium text-gray-600">Total del día (últimas 50)</span>
              <span className="text-2xl font-bold text-green-600">{totalDay.toFixed(2)}€</span>
            </div>
            {history.map(ticket => (
              <div key={ticket.id} className="card p-4 flex justify-between items-center">
                <div>
                  <p className="font-semibold">{ticket.table_name}</p>
                  <p className="text-xs text-gray-500">
                    {ticket.closed_at
                      ? new Date(ticket.closed_at).toLocaleString('es', {
                          day: '2-digit', month: '2-digit',
                          hour: '2-digit', minute: '2-digit'
                        })
                      : '—'}
                  </p>
                </div>
                <span className="text-lg font-bold text-gray-700">{(ticket.total ?? 0).toFixed(2)}€</span>
              </div>
            ))}
            {history.length === 0 && (
              <div className="text-center text-gray-500 py-10">
                <p className="text-4xl mb-2">📜</p>
                <p>Sin tickets cerrados hoy</p>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
