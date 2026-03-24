export interface Table {
  id: number;
  name: string;
  capacity: number;
  status: 'free' | 'occupied';
  has_ticket: number;
  current_total: number;
  ready_count: number;
}

export interface Category {
  id: number;
  name: string;
  destination: 'kitchen' | 'bar';
  sort_order: number;
  emoji: string;
}

export interface MenuItem {
  id: number;
  name: string;
  price: number;
  category_id: number;
  category_name: string;
  destination: 'kitchen' | 'bar';
  category_emoji: string;
  available: number;
}

export type ItemStatus = 'pending' | 'preparing' | 'ready' | 'served';

export interface OrderItem {
  id: number;
  ticket_id: number;
  menu_item_id: number;
  item_name: string;
  item_price: number;
  quantity: number;
  notes: string;
  destination: 'kitchen' | 'bar';
  status: ItemStatus;
  ordered_at: string;
  // joined
  table_name?: string;
}

export interface Ticket {
  id: number;
  table_id: number;
  opened_at: string;
  closed_at: string | null;
  status: 'open' | 'closed';
  items: OrderItem[];
  // joined
  table_name?: string;
  total?: number;
  item_count?: number;
}

export interface CartItem {
  menu_item_id: number;
  name: string;
  price: number;
  quantity: number;
  notes: string;
}
