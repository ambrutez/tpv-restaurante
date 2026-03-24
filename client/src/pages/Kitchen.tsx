import { useEffect, useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import socket from '../socket';
import type { OrderItem } from '../types';

const STATUS_NEXT: Record<string, { label: string; next: string; color: string }> = {
  pending:   { label: 'Pendiente',   next: 'preparing', color: 'bg-yellow-400 text-yellow-900' },
  preparing: { label: 'Preparando',  next: 'ready',     color: 'bg-blue-400 text-white' },
  ready:     { label: '✅ Listo',    next: 'served',    color: 'bg-green-400 text-white' },
};

function groupByTable(items: OrderItem[]): Record<string, OrderItem[]> {
  return items.reduce((acc, item) => {
    const key = item.table_name ?? `ticket_${item.ticket_id}`;
    if (!acc[key]) acc[key] = [];
    acc[key].push(item);
    return acc;
  }, {} as Record<string, OrderItem[]>);
}

export default function Kitchen() {
  const navigate = useNavigate();
  const [items, setItems] = useState<OrderItem[]>([]);
  const [filter, setFilter] = useState<'all' | 'pending' | 'preparing'>('all');
  const [lastUpdate, setLastUpdate] = useState<Date>(new Date());

  const fetchOrders = useCallback(async () => {
    const r = await fetch('/api/orders/kitchen');
    setItems(await r.json());
    setLastUpdate(new Date());
  }, []);

  useEffect(() => {
    fetchOrders();
    socket.on('orders_updated', fetchOrders);
    return () => { socket.off('orders_updated', fetchOrders); };
  }, [fetchOrders]);

  async function advance(item: OrderItem) {
    const next = STATUS_NEXT[item.status]?.next;
    if (!next) return;
    await fetch(`/api/items/${item.id}/status`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: next }),
    });
    await fetchOrders();
  }

  async function advanceAll(tableItems: OrderItem[], status: string) {
    const toAdvance = tableItems.filter(i => i.status === status);
    await Promise.all(toAdvance.map(i => advance(i)));
  }

  const filtered = items.filter(i =>
    filter === 'all' ? true : i.status === filter
  );

  const grouped = groupByTable(filtered);
  const tables = Object.keys(grouped).sort();

  const pendingCount = items.filter(i => i.status === 'pending').length;
  const preparingCount = items.filter(i => i.status === 'preparing').length;

  return (
    <div className="min-h-screen bg-gray-900 flex flex-col">
      <header className="bg-red-600 text-white px-4 py-4 flex items-center gap-3 shadow">
        <button onClick={() => navigate('/')} className="text-2xl">←</button>
        <h1 className="text-xl font-bold flex-1">🍳 Cocina</h1>
        <div className="flex gap-2 text-sm">
          {pendingCount > 0 && (
            <span className="bg-yellow-400 text-yellow-900 rounded-full px-2 py-0.5 font-bold">
              {pendingCount} nuevo{pendingCount !== 1 ? 's' : ''}
            </span>
          )}
          {preparingCount > 0 && (
            <span className="bg-blue-400 text-white rounded-full px-2 py-0.5 font-bold">
              {preparingCount} haciendo
            </span>
          )}
        </div>
      </header>

      {/* Filter tabs */}
      <div className="bg-gray-800 flex">
        {(['all', 'pending', 'preparing'] as const).map(f => (
          <button
            key={f}
            onClick={() => setFilter(f)}
            className={`flex-1 py-3 text-sm font-medium transition-colors
              ${filter === f ? 'bg-red-600 text-white' : 'text-gray-400 hover:text-white'}`}
          >
            {f === 'all' ? 'Todos' : f === 'pending' ? '⏳ Pendientes' : '🔥 Preparando'}
          </button>
        ))}
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {tables.length === 0 ? (
          <div className="text-center text-gray-500 py-20">
            <p className="text-5xl mb-3">✅</p>
            <p className="text-xl">Sin pedidos pendientes</p>
            <p className="text-sm mt-1">
              Actualizado {lastUpdate.toLocaleTimeString('es', { hour: '2-digit', minute: '2-digit' })}
            </p>
          </div>
        ) : (
          tables.map(tableName => {
            const tableItems = grouped[tableName];
            const hasPending = tableItems.some(i => i.status === 'pending');
            const hasPreparing = tableItems.some(i => i.status === 'preparing');

            return (
              <div key={tableName} className="bg-gray-800 rounded-2xl overflow-hidden">
                <div className="flex items-center justify-between px-4 py-3 bg-gray-700">
                  <h2 className="text-white font-bold text-lg">{tableName}</h2>
                  <div className="flex gap-2">
                    {hasPending && (
                      <button
                        onClick={() => advanceAll(tableItems, 'pending')}
                        className="text-xs bg-yellow-400 text-yellow-900 px-3 py-1 rounded-full font-bold"
                      >Todo → Preparando</button>
                    )}
                    {hasPreparing && (
                      <button
                        onClick={() => advanceAll(tableItems, 'preparing')}
                        className="text-xs bg-green-400 text-white px-3 py-1 rounded-full font-bold"
                      >Todo → Listo</button>
                    )}
                  </div>
                </div>

                <div className="divide-y divide-gray-700">
                  {tableItems.map(item => {
                    const s = STATUS_NEXT[item.status];
                    return (
                      <div key={item.id} className="px-4 py-3 flex items-center gap-3">
                        <div className="flex-1">
                          <p className="text-white font-semibold">
                            <span className="text-orange-400 mr-1">{item.quantity}×</span>
                            {item.item_name}
                          </p>
                          {item.notes && (
                            <p className="text-gray-400 text-sm italic">📝 {item.notes}</p>
                          )}
                        </div>
                        {s && (
                          <button
                            onClick={() => advance(item)}
                            className={`${s.color} px-3 py-2 rounded-xl text-sm font-bold whitespace-nowrap`}
                          >
                            {s.label} →
                          </button>
                        )}
                        {item.status === 'ready' && (
                          <span className="text-green-400 text-2xl">✅</span>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })
        )}
      </div>

      <div className="p-3 bg-gray-800 text-center text-gray-500 text-xs">
        Actualizado {lastUpdate.toLocaleTimeString('es')}
        {' · '}
        <button onClick={fetchOrders} className="underline">Refrescar</button>
      </div>
    </div>
  );
}
