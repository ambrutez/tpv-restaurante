import express from 'express';
import { createServer } from 'http';
import { Server } from 'socket.io';
import Database from 'better-sqlite3';
import cors from 'cors';
import path from 'path';
import fs from 'fs';

const app = express();
const httpServer = createServer(app);
const io = new Server(httpServer, {
  cors: { origin: '*', methods: ['GET', 'POST', 'PATCH', 'DELETE'] },
});

app.use(cors());
app.use(express.json());

// ─── Database ─────────────────────────────────────────────────────────────────

const dataDir = process.env.DATA_DIR || path.join(process.cwd(), 'data');
if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true });

const db = new Database(path.join(dataDir, 'tpv.db'));
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

db.exec(`
  CREATE TABLE IF NOT EXISTS tables (
    id        INTEGER PRIMARY KEY AUTOINCREMENT,
    name      TEXT    NOT NULL,
    capacity  INTEGER DEFAULT 4,
    status    TEXT    DEFAULT 'free'
  );

  CREATE TABLE IF NOT EXISTS categories (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    name       TEXT NOT NULL,
    destination TEXT NOT NULL CHECK(destination IN ('kitchen','bar')),
    sort_order INTEGER DEFAULT 0,
    emoji      TEXT DEFAULT ''
  );

  CREATE TABLE IF NOT EXISTS menu_items (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    name        TEXT    NOT NULL,
    price       REAL    NOT NULL,
    category_id INTEGER NOT NULL REFERENCES categories(id),
    available   INTEGER DEFAULT 1
  );

  CREATE TABLE IF NOT EXISTS tickets (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    table_id   INTEGER NOT NULL REFERENCES tables(id),
    opened_at  TEXT    DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now')),
    closed_at  TEXT,
    status     TEXT    DEFAULT 'open' CHECK(status IN ('open','closed'))
  );

  CREATE TABLE IF NOT EXISTS order_items (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    ticket_id     INTEGER NOT NULL REFERENCES tickets(id),
    menu_item_id  INTEGER NOT NULL,
    item_name     TEXT    NOT NULL,
    item_price    REAL    NOT NULL,
    quantity      INTEGER DEFAULT 1,
    notes         TEXT    DEFAULT '',
    destination   TEXT    NOT NULL CHECK(destination IN ('kitchen','bar')),
    status        TEXT    DEFAULT 'pending'
                          CHECK(status IN ('pending','preparing','ready','served')),
    ordered_at    TEXT    DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now'))
  );
`);

// ─── Seed ─────────────────────────────────────────────────────────────────────

function seed() {
  const count = (db.prepare('SELECT COUNT(*) as c FROM tables').get() as { c: number }).c;
  if (count > 0) return;

  const addTable = db.prepare('INSERT INTO tables (name, capacity) VALUES (?, ?)');
  for (let i = 1; i <= 10; i++) addTable.run(`Mesa ${i}`, 4);
  addTable.run('Terraza 1', 6);
  addTable.run('Terraza 2', 6);
  addTable.run('Barra', 8);

  const addCat = db.prepare('INSERT INTO categories (name, destination, sort_order, emoji) VALUES (?, ?, ?, ?)');
  const cats: [string, 'kitchen' | 'bar', number, string][] = [
    ['Entrantes',          'kitchen', 1, '🥗'],
    ['Primeros',           'kitchen', 2, '🍲'],
    ['Segundos',           'kitchen', 3, '🍖'],
    ['Postres',            'kitchen', 4, '🍮'],
    ['Bebidas',            'bar',     1, '🥤'],
    ['Cervezas y Vinos',   'bar',     2, '🍷'],
    ['Cafés',              'bar',     3, '☕'],
    ['Copas',              'bar',     4, '🍸'],
  ];
  const catId: Record<string, number> = {};
  for (const [name, dest, order, emoji] of cats) {
    catId[name] = Number(addCat.run(name, dest, order, emoji).lastInsertRowid);
  }

  const addItem = db.prepare('INSERT INTO menu_items (name, price, category_id) VALUES (?, ?, ?)');
  const items: [string, number, number][] = [
    ['Pan con tomate',       3.50, catId['Entrantes']],
    ['Croquetas caseras',    8.00, catId['Entrantes']],
    ['Patatas bravas',       6.50, catId['Entrantes']],
    ['Jamón ibérico',       14.00, catId['Entrantes']],
    ['Boquerones en vinagre', 9.00, catId['Entrantes']],
    ['Tabla de quesos',     12.00, catId['Entrantes']],
    ['Ensalada mixta',       9.00, catId['Primeros']],
    ['Gazpacho',             7.50, catId['Primeros']],
    ['Sopa del día',         7.00, catId['Primeros']],
    ['Paella (p/p)',        15.00, catId['Primeros']],
    ['Entrecot de ternera', 20.00, catId['Segundos']],
    ['Pollo asado',         14.00, catId['Segundos']],
    ['Merluza a la plancha',16.00, catId['Segundos']],
    ['Arroz con bogavante', 24.00, catId['Segundos']],
    ['Solomillo ibérico',   22.00, catId['Segundos']],
    ['Crema catalana',       5.50, catId['Postres']],
    ['Tarta de queso',       6.00, catId['Postres']],
    ['Helado (2 bolas)',     4.50, catId['Postres']],
    ['Tiramisú',             6.00, catId['Postres']],
    ['Agua 0,5L',            1.50, catId['Bebidas']],
    ['Agua 1L',              2.50, catId['Bebidas']],
    ['Refresco',             2.50, catId['Bebidas']],
    ['Zumo natural',         3.00, catId['Bebidas']],
    ['Cerveza caña',         2.00, catId['Cervezas y Vinos']],
    ['Cerveza botella',      2.50, catId['Cervezas y Vinos']],
    ['Vino tinto copa',      3.00, catId['Cervezas y Vinos']],
    ['Vino blanco copa',     3.00, catId['Cervezas y Vinos']],
    ['Botella de vino',     15.00, catId['Cervezas y Vinos']],
    ['Cava copa',            4.50, catId['Cervezas y Vinos']],
    ['Café solo',            1.50, catId['Cafés']],
    ['Café con leche',       1.80, catId['Cafés']],
    ['Cortado',              1.60, catId['Cafés']],
    ['Cappuccino',           2.50, catId['Cafés']],
    ['Té / Infusión',        2.00, catId['Cafés']],
    ['Gin tonic',            9.00, catId['Copas']],
    ['Whisky con hielo',     8.00, catId['Copas']],
    ['Ron cola',             8.00, catId['Copas']],
    ['Combinado',            8.00, catId['Copas']],
  ];
  for (const [name, price, cat] of items) addItem.run(name, price, cat);

  console.log('Database seeded with initial data.');
}

seed();

// ─── Broadcast ────────────────────────────────────────────────────────────────

const broadcast = (event: string, data?: unknown) => io.emit(event, data);

// ─── Routes ───────────────────────────────────────────────────────────────────

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', time: new Date().toISOString() });
});

// Tables
app.get('/api/tables', (_req, res) => {
  const tables = db.prepare(`
    SELECT t.*,
      (SELECT COUNT(*) FROM tickets tk
       WHERE tk.table_id = t.id AND tk.status = 'open') AS has_ticket,
      COALESCE((
        SELECT SUM(oi.item_price * oi.quantity)
        FROM order_items oi
        JOIN tickets tk ON oi.ticket_id = tk.id
        WHERE tk.table_id = t.id AND tk.status = 'open'
      ), 0) AS current_total,
      (SELECT COUNT(*) FROM order_items oi
       JOIN tickets tk ON oi.ticket_id = tk.id
       WHERE tk.table_id = t.id AND tk.status = 'open'
         AND oi.status = 'ready') AS ready_count
    FROM tables t
    ORDER BY t.id
  `).all();
  res.json(tables);
});

// Categories
app.get('/api/categories', (_req, res) => {
  res.json(db.prepare('SELECT * FROM categories ORDER BY destination, sort_order').all());
});

// Menu
app.get('/api/menu', (_req, res) => {
  const items = db.prepare(`
    SELECT mi.*, c.name AS category_name, c.destination, c.emoji AS category_emoji
    FROM menu_items mi
    JOIN categories c ON mi.category_id = c.id
    ORDER BY c.destination, c.sort_order, mi.name
  `).all();
  res.json(items);
});

// Get ticket for a table (with items)
app.get('/api/tickets/table/:tableId', (req, res) => {
  const ticket = db.prepare(
    `SELECT * FROM tickets WHERE table_id = ? AND status = 'open'`
  ).get(req.params.tableId) as { id: number } | undefined;

  if (!ticket) return res.json(null);

  const items = db.prepare(
    `SELECT * FROM order_items WHERE ticket_id = ? ORDER BY ordered_at`
  ).all(ticket.id);

  res.json({ ...ticket, items });
});

// Open (or retrieve) ticket for a table
app.post('/api/tickets', (req, res) => {
  const { table_id } = req.body as { table_id: number };
  if (!table_id) return res.status(400).json({ error: 'table_id required' });

  let ticket = db.prepare(
    `SELECT * FROM tickets WHERE table_id = ? AND status = 'open'`
  ).get(table_id) as { id: number } | undefined;

  if (!ticket) {
    const r = db.prepare('INSERT INTO tickets (table_id) VALUES (?)').run(table_id);
    ticket = db.prepare('SELECT * FROM tickets WHERE id = ?').get(r.lastInsertRowid) as { id: number };
    db.prepare(`UPDATE tables SET status = 'occupied' WHERE id = ?`).run(table_id);
    broadcast('tables_updated');
  }

  const items = db.prepare('SELECT * FROM order_items WHERE ticket_id = ?').all(ticket.id);
  res.json({ ...ticket, items });
});

// Add items to ticket
app.post('/api/tickets/:ticketId/items', (req, res) => {
  const { ticketId } = req.params;
  const { items } = req.body as {
    items: { menu_item_id: number; quantity: number; notes?: string }[]
  };

  if (!Array.isArray(items) || items.length === 0)
    return res.status(400).json({ error: 'items array required' });

  const ticket = db.prepare(
    `SELECT * FROM tickets WHERE id = ? AND status = 'open'`
  ).get(ticketId);
  if (!ticket) return res.status(404).json({ error: 'Ticket not found or closed' });

  const getItem = db.prepare(`
    SELECT mi.*, c.destination FROM menu_items mi
    JOIN categories c ON mi.category_id = c.id WHERE mi.id = ?
  `);
  const insertOI = db.prepare(`
    INSERT INTO order_items
      (ticket_id, menu_item_id, item_name, item_price, quantity, notes, destination)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);

  db.transaction(() => {
    for (const item of items) {
      const mi = getItem.get(item.menu_item_id) as {
        name: string; price: number; destination: string
      } | undefined;
      if (!mi) continue;
      insertOI.run(ticketId, item.menu_item_id, mi.name, mi.price,
        item.quantity || 1, item.notes || '', mi.destination);
    }
  })();

  broadcast('orders_updated');
  res.json(db.prepare('SELECT * FROM order_items WHERE ticket_id = ? ORDER BY ordered_at').all(ticketId));
});

// Update item status
app.patch('/api/items/:itemId/status', (req, res) => {
  const { status } = req.body as { status: string };
  const valid = ['pending', 'preparing', 'ready', 'served'];
  if (!valid.includes(status)) return res.status(400).json({ error: 'Invalid status' });

  db.prepare('UPDATE order_items SET status = ? WHERE id = ?').run(status, req.params.itemId);
  broadcast('orders_updated');
  res.json(db.prepare('SELECT * FROM order_items WHERE id = ?').get(req.params.itemId));
});

// Kitchen orders (all active)
app.get('/api/orders/kitchen', (_req, res) => {
  res.json(db.prepare(`
    SELECT oi.*, t.name AS table_name
    FROM order_items oi
    JOIN tickets tk ON oi.ticket_id = tk.id
    JOIN tables t ON tk.table_id = t.id
    WHERE oi.destination = 'kitchen' AND oi.status != 'served' AND tk.status = 'open'
    ORDER BY oi.ordered_at
  `).all());
});

// Bar orders (all active)
app.get('/api/orders/bar', (_req, res) => {
  res.json(db.prepare(`
    SELECT oi.*, t.name AS table_name
    FROM order_items oi
    JOIN tickets tk ON oi.ticket_id = tk.id
    JOIN tables t ON tk.table_id = t.id
    WHERE oi.destination = 'bar' AND oi.status != 'served' AND tk.status = 'open'
    ORDER BY oi.ordered_at
  `).all());
});

// Close ticket
app.post('/api/tickets/:ticketId/close', (req, res) => {
  const ticket = db.prepare('SELECT * FROM tickets WHERE id = ?')
    .get(req.params.ticketId) as { table_id: number } | undefined;
  if (!ticket) return res.status(404).json({ error: 'Not found' });

  db.prepare(`
    UPDATE tickets SET status = 'closed', closed_at = strftime('%Y-%m-%dT%H:%M:%SZ','now')
    WHERE id = ?
  `).run(req.params.ticketId);
  db.prepare(`UPDATE tables SET status = 'free' WHERE id = ?`).run(ticket.table_id);

  broadcast('tables_updated');
  broadcast('orders_updated');
  res.json({ success: true });
});

// Admin: active tickets summary
app.get('/api/admin/active', (_req, res) => {
  res.json(db.prepare(`
    SELECT tk.*, t.name AS table_name,
      COALESCE(SUM(oi.item_price * oi.quantity), 0) AS total,
      COUNT(oi.id) AS item_count
    FROM tickets tk
    JOIN tables t ON tk.table_id = t.id
    LEFT JOIN order_items oi ON oi.ticket_id = tk.id
    WHERE tk.status = 'open'
    GROUP BY tk.id
    ORDER BY tk.opened_at
  `).all());
});

// Admin: closed tickets history
app.get('/api/admin/history', (_req, res) => {
  res.json(db.prepare(`
    SELECT tk.*, t.name AS table_name,
      COALESCE(SUM(oi.item_price * oi.quantity), 0) AS total
    FROM tickets tk
    JOIN tables t ON tk.table_id = t.id
    LEFT JOIN order_items oi ON oi.ticket_id = tk.id
    WHERE tk.status = 'closed'
    GROUP BY tk.id
    ORDER BY tk.closed_at DESC
    LIMIT 50
  `).all());
});

// Menu management
app.post('/api/menu/items', (req, res) => {
  const { name, price, category_id } = req.body as {
    name: string; price: number; category_id: number
  };
  if (!name || !price || !category_id)
    return res.status(400).json({ error: 'name, price, category_id required' });
  const r = db.prepare('INSERT INTO menu_items (name, price, category_id) VALUES (?, ?, ?)')
    .run(name, price, category_id);
  res.json(db.prepare('SELECT * FROM menu_items WHERE id = ?').get(r.lastInsertRowid));
});

app.patch('/api/menu/items/:id', (req, res) => {
  const { name, price, available } = req.body as {
    name?: string; price?: number; available?: number
  };
  const item = db.prepare('SELECT * FROM menu_items WHERE id = ?').get(req.params.id) as {
    name: string; price: number; available: number
  } | undefined;
  if (!item) return res.status(404).json({ error: 'Not found' });

  db.prepare('UPDATE menu_items SET name = ?, price = ?, available = ? WHERE id = ?')
    .run(name ?? item.name, price ?? item.price, available ?? item.available, req.params.id);
  res.json(db.prepare('SELECT * FROM menu_items WHERE id = ?').get(req.params.id));
});

app.delete('/api/menu/items/:id', (req, res) => {
  db.prepare('DELETE FROM menu_items WHERE id = ?').run(req.params.id);
  res.json({ success: true });
});

// Table management
app.post('/api/tables', (req, res) => {
  const { name, capacity } = req.body as { name: string; capacity?: number };
  if (!name) return res.status(400).json({ error: 'name required' });
  const r = db.prepare('INSERT INTO tables (name, capacity) VALUES (?, ?)').run(name, capacity || 4);
  res.json(db.prepare('SELECT * FROM tables WHERE id = ?').get(r.lastInsertRowid));
});

app.delete('/api/tables/:id', (req, res) => {
  db.prepare('DELETE FROM tables WHERE id = ?').run(req.params.id);
  broadcast('tables_updated');
  res.json({ success: true });
});

// ─── Socket.io ────────────────────────────────────────────────────────────────

io.on('connection', (socket) => {
  console.log('Client connected:', socket.id);
  socket.on('disconnect', () => console.log('Client disconnected:', socket.id));
});

// ─── Start ────────────────────────────────────────────────────────────────────

const PORT = parseInt(process.env.PORT || '3001');
httpServer.listen(PORT, '0.0.0.0', () => {
  console.log(`TPV server running on port ${PORT}`);
});
