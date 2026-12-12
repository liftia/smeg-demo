export type Category = 'starter' | 'main' | 'dessert' | 'drink'

export type Dish = { id: number; name: string; category: Category; priceCents: number; remaining?: number }

export type Table = { number: number; seats: number; orderId: number | null; ready?: boolean }

export type LineStatus = 'draft' | 'sent' | 'cancelled'

export type TicketStatus = 'todo' | 'in-progress' | 'ready' | 'served'

export type OrderLine = {
  id: number
  dishId: number
  dish: string
  quantity: number
  note: string | null
  status: LineStatus
  dispatch: number | null
  ticketStatus?: TicketStatus | null
  cancellable?: boolean
}

export type Order = {
  id: number
  table: number
  status: 'open' | 'paid'
  allergies: string[]
  lines: OrderLine[]
  dishWarnings?: { dishId: number; text: string }[]
}

export type Dispatch = { number: number; table: number; orderId: number; lines: number }

export type BillLine = { label: string; quantity: number; amount: number }

export type Bill = { lines: BillLine[]; total: number }
