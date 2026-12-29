import test from 'node:test'
import assert from 'node:assert/strict'
import { ledger, runningBalances } from './ledger.ts'
import { entry, schema, stats, type Draft } from './model.ts'
import { financeCSV, readFinance } from './storage.ts'

const start = '2027-01-01'
const tx = (kind: Draft['kind'], amount: number, fields: Partial<Draft> = {}) =>
  entry({ area: 'Finance', kind, title: kind, amount, date: start, ...fields })
const bank = tx('Account', 10000, { id: 'bank' })
const card = tx('Card', 100, { id: 'card', statementDay: 25, dueDay: 10, limit: 1000 })
const validate = (rows: Draft[]) => schema.parse({ version: 1, rows })

test('a purchase is counted once, payments and refunds pay oldest bills first', () => {
  const rows = [
    bank,
    card,
    tx('Expense', 500, { accountId: 'card', date: '2027-01-25' }),
    tx('Expense', 90, { accountId: 'card', date: '2027-01-26' }),
    tx('Settlement', 200, { accountId: 'bank', toId: 'card', date: '2027-01-27' }),
    tx('Refund', 50, { accountId: 'card', date: '2027-01-28' }),
  ]
  const result = ledger(rows, start, '2027-01-31')
  const c = result.cards[0]!
  assert.deepEqual([c.billed, c.unbilled, c.due, c.nextDue], [350, 90, '2027-02-10', 350])
  assert.equal(result.cash, 9800)
  assert.equal(result.netWorth, 9360)
  assert.equal(stats(rows, start, 'Month').expense, 540)
  assert.deepEqual([...runningBalances(rows, card).values()], [600, 690, 490, 440])
  assert.equal(ledger(rows, start, '2027-01-25').debt, 600)
})

test('short months clamp the statement and overpayments create credit instead of negative debt', () => {
  const rows = [
    bank,
    { ...card, amount: 0, statementDay: 31 },
    tx('Expense', 90, { accountId: 'card', date: '2027-02-28' }),
  ]
  const bill = ledger(rows, start, '2027-02-28').cards[0]!
  assert.deepEqual([bill.billed, bill.due], [90, '2027-03-10'])
  rows.push(tx('Settlement', 100, { accountId: 'bank', toId: 'card', date: '2027-03-02' }))
  const result = ledger(rows, start, '2027-03-04')
  assert.deepEqual([result.debt, result.cardCredit, result.netWorth], [0, 10, 9910])
})

test('bank transfers and separate funds conserve wealth and preserve archived account history', () => {
  const rows = [
    bank,
    tx('Account', 0, { id: 'other', archived: true }),
    tx('Transfer', 300, { accountId: 'bank', toId: 'other' }),
    tx('Reserve', 600, { accountId: 'bank' }),
    tx('Reserve', -200, { accountId: 'bank' }),
    tx('Saving', 75, { accountId: 'other', category: 'Travel' }),
    tx('Saving', -25, { accountId: 'bank', category: 'Travel' }),
  ]
  const result = ledger(rows, start, start)
  assert.deepEqual(
    result.banks.map((b) => b.balance),
    [9325, 225],
  )
  assert.equal(result.pots.get('Travel'), 50)
  assert.equal(result.netWorth, 10000)
  assert.equal(stats(rows, start, 'Month').expense, 0)
  assert.throws(() => validate(rows.slice(1)), /linked account/)
  assert.throws(
    () => validate([bank, tx('Transfer', 10, { accountId: 'bank', toId: 'bank' })]),
    /different accounts/,
  )
  assert.throws(
    () => validate([bank, tx('Income', 10, { accountId: 'bank', date: '2026-12-20' })]),
    /opened/,
  )
  assert.throws(
    () => validate([...rows, tx('Saving', -60, { accountId: 'bank', category: 'Travel' })]),
    /insufficient/,
  )
})

test('fractional SIP buys, average-cost sales, mark to market and finance export reconcile', () => {
  const position = tx('Holding', 100, {
    id: 'fund',
    quantity: 2,
    price: 70,
    category: 'ETF',
    symbol: 'XX',
    exchange: 'NSE',
  })
  const trade = { accountId: 'bank', holdingId: 'fund' }
  const rows = [
    bank,
    position,
    tx('Investment', 50, { ...trade, quantity: 0.5, sip: true }),
    tx('Sale', 80, { ...trade, quantity: 1 }),
  ]
  const result = ledger(readFinance(financeCSV(rows)), start, start)
  const h = result.holdings[0]!
  assert.deepEqual([h.cost, h.quantity, h.value, h.gain, h.realised], [90, 1.5, 105, 15, 20])
  assert.equal(result.cash, 10030)
  assert.equal(result.netWorth, 10135)
  assert.equal(stats(rows, start, 'Day').expense, 0)
  assert.throws(() => validate([...rows, tx('Sale', 250, { ...trade, quantity: 2 })]), /Cannot sell/)
  assert.throws(() => validate(rows.filter((r) => r !== position)), /linked account/)
})

test('legacy snapshot cost and existing contribution logs are not counted twice', () => {
  const rows = [tx('Holding', 400), tx('Investment', 100), tx('Holding', 500, { target: 570 })]
  const result = ledger(rows, start, start)
  assert.deepEqual([result.cost, result.portfolio, result.unpriced], [900, 970, 1])
  const old =
    'id,kind,title,date,category,amount,target,notes,priority,time,done,archived,period,days,checks,end,remote,synced\r\na,Account,Opening,2027-01-01,,200,,,Normal,,false,false,,,,,,'
  assert.equal(ledger(readFinance(old), start, start).cash, 200)
})
