import type { Entry } from './model'

export const money = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100
const units = (n: number) => Math.round(n * 1e9) / 1e9

export function references(row: Entry, id: string) {
  return row.accountId === id || row.toId === id || row.holdingId === id
}

function movement(row: Entry, account: Entry) {
  if (account.kind === 'Card') return row.kind === 'Expense' ? row.amount : -row.amount
  return row.toId === account.id || ['Income', 'Refund', 'Sale'].includes(row.kind)
    ? row.amount
    : -row.amount
}

export function runningBalances(rows: Entry[], account: Entry) {
  const activity = rows
    .filter((r) => references(r, account.id))
    .sort((a, b) => a.date.localeCompare(b.date))
  let balance = account.amount
  return new Map(
    activity.map((r) => {
      balance = money(balance + movement(r, account))
      return [r.id, balance]
    }),
  )
}

// Clamp days like the 31st to the actual month end, including February.
function nextDay(date: string, day: number, inclusive: boolean) {
  const year = Number(date.slice(0, 4))
  const month = Number(date.slice(5, 7)) - 1
  const occurrence = (m: number) => {
    const last = new Date(Date.UTC(year, m + 1, 0)).getUTCDate()
    return new Date(Date.UTC(year, m, Math.min(day, last))).toISOString().slice(0, 10)
  }
  const candidate = occurrence(month)
  return candidate > date || (inclusive && candidate === date) ? candidate : occurrence(month + 1)
}

type Bill = { close: string; due: string; amount: number }
function cardBalance(card: Entry, movements: Entry[], end: string) {
  const bills: Bill[] = []
  let credit = 0
  if (card.amount) {
    bills.push({
      close: card.date,
      due: card.dueDay ? nextDay(card.date, card.dueDay, true) : card.date,
      amount: card.amount,
    })
  }
  for (const r of movements) {
    if (r.kind === 'Expense') {
      const charge = money(Math.max(0, r.amount - credit))
      credit = money(Math.max(0, credit - r.amount))
      const close = card.statementDay ? nextDay(r.date, card.statementDay, true) : r.date
      if (charge)
        bills.push({
          close,
          due: card.dueDay ? nextDay(close, card.dueDay, false) : close,
          amount: charge,
        })
    } else {
      credit = money(credit + r.amount)
      for (const bill of bills) {
        if (!credit) break
        const paid = Math.min(credit, bill.amount)
        bill.amount = money(bill.amount - paid)
        credit = money(credit - paid)
      }
    }
  }
  const unpaid = bills.filter((b) => b.amount > 0)
  const billed = money(unpaid.reduce((n, b) => n + (b.close <= end ? b.amount : 0), 0))
  const unbilled = money(unpaid.reduce((n, b) => n + (b.close > end ? b.amount : 0), 0))
  const due = unpaid[0]?.due
  const nextDue = money(unpaid.reduce((n, b) => n + (b.due === due ? b.amount : 0), 0))
  return {
    row: card,
    balance: money(billed + unbilled - credit),
    billed,
    unbilled,
    due,
    nextDue,
    statement: card.statementDay ? nextDay(end, card.statementDay, false) : undefined,
  }
}

function position(holding: Entry, trades: Entry[], start: string) {
  let cost = holding.amount
  let quantity = holding.quantity ?? 0
  let realised = 0
  for (const trade of trades) {
    const size = trade.quantity
    if (!size || holding.quantity === undefined || (quantity === 0 && cost > 0))
      throw Error(`Enter opening units for ${holding.title} and units for each trade.`)
    if (trade.kind === 'Sale') {
      if (size > quantity)
        throw Error(`Cannot sell more than ${quantity} units of ${holding.title} on ${trade.date}.`)
      const basis = size === quantity ? cost : money((cost * size) / quantity)
      if (trade.date >= start) realised = money(realised + trade.amount - basis)
      quantity = units(quantity - size)
      cost = money(cost - basis)
    } else {
      cost = money(cost + trade.amount)
      quantity = units(quantity + size)
    }
  }
  const value =
    holding.quantity === undefined
      ? holding.target
      : quantity === 0
        ? 0
        : holding.price === undefined
          ? undefined
          : money(quantity * holding.price)
  return {
    row: holding,
    cost,
    quantity,
    realised,
    value,
    gain: value === undefined ? undefined : money(value - cost),
  }
}

export function ledger(rows: Entry[], start: string, end: string) {
  const history = rows
    .filter((r) => r.area === 'Finance' && r.date <= end)
    .sort((a, b) => a.date.localeCompare(b.date))
  const banks = history
    .filter((r) => r.kind === 'Account')
    .map((row) => {
      let balance = row.amount
      for (const r of history) {
        if (references(r, row.id)) balance = money(balance + movement(r, row))
      }
      return { row, balance }
    })
  const cards = history
    .filter((r) => r.kind === 'Card')
    .map((card) =>
      cardBalance(
        card,
        history.filter((r) => r.accountId === card.id || r.toId === card.id),
        end,
      ),
    )
  const holdings = history
    .filter((r) => r.kind === 'Holding')
    .map((h) =>
      position(
        h,
        history.filter((r) => r.holdingId === h.id),
        start,
      ),
    )
  const pots = new Map<string, number>()
  let reserve = 0
  for (const r of history) {
    if (r.kind === 'Reserve') reserve = money(reserve + r.amount)
    if (r.kind === 'Saving') {
      const name = r.category.trim() || 'General savings'
      pots.set(name, money((pots.get(name) ?? 0) + r.amount))
    }
  }
  const cash = money(banks.reduce((n, b) => n + b.balance, 0))
  const debt = money(cards.reduce((n, b) => n + Math.max(b.balance, 0), 0))
  const cardCredit = money(cards.reduce((n, b) => n + Math.max(-b.balance, 0), 0))
  const savings = money([...pots.values()].reduce((n, v) => n + v, 0))
  const cost = money(holdings.reduce((n, h) => n + h.cost, 0))
  const portfolio = money(holdings.reduce((n, h) => n + (h.value ?? h.cost), 0))
  const unpriced = holdings.filter((h) => h.value === undefined && (h.cost > 0 || h.quantity > 0)).length
  const realised = money(holdings.reduce((n, h) => n + h.realised, 0))
  return {
    banks,
    cards,
    holdings,
    pots,
    cash,
    debt,
    cardCredit,
    reserve,
    savings,
    cost,
    portfolio,
    unpriced,
    realised,
    netWorth: money(cash + cardCredit + reserve + savings + portfolio - debt),
  }
}

export function validateLinks(rows: Entry[]) {
  const finance = rows.filter((r) => r.area === 'Finance')
  const lookup = new Map(finance.map((r) => [r.id, r]))
  const funds = new Map<string, number>()
  for (const row of finance.sort((a, b) => a.date.localeCompare(b.date))) {
    const check = (id: string, allowed: string[]) => {
      const linked = lookup.get(id)
      if (!linked || !allowed.includes(linked.kind))
        throw Error(`Check the linked account, card or holding for "${row.title}".`)
      if (linked.date > row.date) throw Error(`${row.title} is dated before ${linked.title} opened.`)
    }
    if (row.accountId)
      check(row.accountId, ['Expense', 'Refund'].includes(row.kind) ? ['Account', 'Card'] : ['Account'])
    if (row.toId) check(row.toId, row.kind === 'Settlement' ? ['Card'] : ['Account'])
    if (row.holdingId) check(row.holdingId, ['Holding'])
    if (row.kind === 'Transfer' && (!row.accountId || !row.toId || row.accountId === row.toId))
      throw Error('Choose two different accounts for a transfer.')
    if (row.kind === 'Settlement' && Boolean(row.accountId) !== Boolean(row.toId))
      throw Error('Choose both a paying account and a credit card.')
    if (row.kind === 'Sale' && (!row.holdingId || !row.accountId))
      throw Error('Select a holding and a receiving account.')
    if (row.kind === 'Investment' && Boolean(row.holdingId) !== Boolean(row.accountId))
      throw Error('Link both a holding and a paying account.')
    if (row.kind === 'Saving' || row.kind === 'Reserve') {
      const pot =
        row.kind === 'Reserve' ? 'Reserve' : `Savings: ${row.category.trim() || 'General savings'}`
      const balance = money((funds.get(pot) ?? 0) + row.amount)
      if (row.accountId && row.amount < 0 && balance < 0)
        throw Error(`${pot} has insufficient funds on ${row.date}. Check earlier deposits.`)
      funds.set(pot, balance)
    }
  }
  if (finance.some((r) => r.holdingId)) ledger(finance, '0001-01-01', '9999-12-31')
}
