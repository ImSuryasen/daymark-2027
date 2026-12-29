import { useState } from 'react'
import { rupees, type Draft, type Entry, type Kind } from './model'

const labels: Partial<Record<Kind, string>> = {
  Account: 'Opening cash balance',
  Card: 'Opening amount billed',
  Holding: 'Opening cost',
  Investment: 'Total paid',
  Sale: 'Net proceeds',
  Settlement: 'Payment',
  Transfer: 'Transfer amount',
  Saving: 'Amount',
  Reserve: 'Amount',
}
export function amountLabel(kind: Kind) {
  return labels[kind] ? `${labels[kind]} (₹)` : 'Amount (₹)'
}

export function FinanceFields({
  r,
  rows,
  patch,
}: {
  r: Draft
  rows: Entry[]
  patch: (value: Partial<Draft>) => void
}) {
  const { kind } = r
  const [opening, setOpening] = useState(!!r.id && !r.accountId && (r.amount ?? 0) >= 0)
  const [withdraw, setWithdraw] = useState((r.amount ?? 0) < 0)
  const bank = rows.filter((a) => a.kind === 'Account')
  const cards = rows.filter((a) => a.kind === 'Card')
  const holdings = rows.filter((a) => a.kind === 'Holding')
  const fund = kind === 'Reserve' || kind === 'Saving'
  const trade = kind === 'Investment' || kind === 'Sale'
  const spend = kind === 'Expense' || kind === 'Refund'
  const legacy = !!r.id && !rows.find((row) => row.id === r.id)?.accountId
  function select(
    label: string,
    field: 'accountId' | 'toId' | 'holdingId',
    choices: Entry[],
    required = true,
  ) {
    const list = choices.filter((a) => !a.archived || a.id === r[field])
    return (
      <label>
        {label}
        <select
          required={required}
          value={r[field] ?? ''}
          onChange={(e) => patch({ [field]: e.target.value || undefined })}
        >
          <option value="">{required ? 'Choose…' : 'Not linked'}</option>
          {list.map((a) => (
            <option key={a.id} value={a.id}>
              {a.title}
              {a.kind === 'Card' ? ' · Credit card' : ''}
              {a.archived ? ' (archived)' : ''}
            </option>
          ))}
        </select>
        {!list.length && (
          <small>
            Add{' '}
            {field === 'holdingId'
              ? 'a holding'
              : field === 'toId' && kind === 'Settlement'
                ? 'a credit card'
                : 'an account'}{' '}
            first.
          </small>
        )}
      </label>
    )
  }
  function number(
    label: string,
    field: 'limit' | 'statementDay' | 'dueDay' | 'price' | 'quantity',
    required = false,
  ) {
    const day = field === 'statementDay' || field === 'dueDay'
    return (
      <label>
        {label}
        <input
          type="number"
          min={day ? 1 : field === 'limit' ? 0.01 : field === 'quantity' && trade ? 0.000000001 : 0}
          max={day ? 31 : undefined}
          step={day ? 1 : 'any'}
          required={required}
          value={r[field] ?? ''}
          onChange={(e) =>
            patch({ [field]: e.target.value === '' ? undefined : e.target.valueAsNumber })
          }
        />
      </label>
    )
  }
  if (kind === 'Card')
    return (
      <>
        {number('Credit limit (₹)', 'limit', !r.id)}
        {number('Statement day (1–31)', 'statementDay', !r.id)}
        {number('Payment due day (1–31)', 'dueDay', !r.id)}
        <small className="full">
          Opening debt is already billed. New purchases through the statement day are due on the next
          payment day. Use a nickname, not a full card number.
        </small>
      </>
    )
  if (kind === 'Account')
    return (
      <small className="full">
        Use a nickname only. Exclude amounts already in separate savings or emergency pots. Enter a
        negative balance for an overdraft.
      </small>
    )
  if (kind === 'Holding')
    return (
      <>
        {number('Opening units', 'quantity', !r.id)}
        {(r.quantity !== undefined || !r.id) && number('Current price per unit (₹)', 'price')}
        <label>
          Ticker (optional)
          <input
            placeholder="e.g. INFY"
            value={r.symbol ?? ''}
            onChange={(e) => patch({ symbol: e.target.value })}
          />
        </label>
        <label>
          Exchange
          <select
            value={r.exchange ?? 'NSE'}
            onChange={(e) => patch({ exchange: e.target.value === 'BOM' ? 'BOM' : 'NSE' })}
          >
            <option value="NSE">NSE</option>
            <option value="BOM">BSE</option>
          </select>
        </label>
        <small className="full">
          For a new position, start with zero units and cost, then log purchases. Opening cost does not
          debit a bank. For a snapshot, add units before recording trades.
        </small>
      </>
    )
  if (fund)
    return (
      <>
        <label>
          Movement
          <select
            value={opening ? 'Opening balance' : withdraw ? 'Withdrawal' : 'Deposit'}
            onChange={(e) => {
              const out = e.target.value === 'Withdrawal',
                initial = e.target.value === 'Opening balance'
              setWithdraw(out)
              setOpening(initial)
              patch({
                amount: r.amount === undefined ? undefined : Math.abs(r.amount) * (out ? -1 : 1),
                accountId: initial ? undefined : r.accountId,
              })
            }}
          >
            <option>Deposit</option>
            <option>Withdrawal</option>
            <option>Opening balance</option>
          </select>
        </label>
        {!opening && select(withdraw ? 'Return to' : 'Transfer from', 'accountId', bank, !legacy)}
        <label>
          Amount (₹)
          <input
            type="number"
            required
            step="0.01"
            min="0"
            value={r.amount === undefined ? '' : Math.abs(r.amount)}
            onChange={(e) =>
              patch({
                amount: e.target.value === '' ? undefined : e.target.valueAsNumber * (withdraw ? -1 : 1),
              })
            }
          />
        </label>
        <small className="full">
          {opening
            ? 'Opening balances do not affect bank accounts.'
            : withdraw
              ? 'Returns money to your account without recording income.'
              : 'Moves money into a separate pot without recording spending.'}
        </small>
      </>
    )
  if (trade)
    return (
      <>
        {select('Holding', 'holdingId', holdings, kind === 'Sale' || !legacy || !!r.accountId)}
        {number('Units traded', 'quantity', !!r.holdingId || !legacy)}
        {select(
          kind === 'Sale' ? 'Receive into' : 'Pay from',
          'accountId',
          bank,
          kind === 'Sale' || !legacy || !!r.holdingId,
        )}
        {kind === 'Investment' && (
          <label className="inline">
            <input
              type="checkbox"
              checked={!!r.sip}
              onChange={(e) => patch({ sip: e.target.checked })}
            />{' '}
            SIP purchase
          </label>
        )}
        <small className="full">
          {r.quantity && r.amount ? `${rupees(r.amount / r.quantity)} per unit. ` : ''}Use the total
          after fees. Gains use average cost, not tax lots.
        </small>
      </>
    )
  if (spend)
    return (
      <>
        {select(
          kind === 'Refund' ? 'Refund to' : 'Paid with',
          'accountId',
          [...bank, ...cards],
          !legacy,
        )}
        <label>
          Method (optional)
          <input
            list="methods"
            placeholder="UPI, cash, card…"
            value={r.method ?? ''}
            onChange={(e) => patch({ method: e.target.value })}
          />
          <datalist id="methods">
            {['UPI', 'Debit card', 'Credit card', 'Cash', 'Bank transfer', 'Auto debit'].map((m) => (
              <option key={m}>{m}</option>
            ))}
          </datalist>
        </label>
      </>
    )
  if (kind === 'Income') return select('Received into', 'accountId', bank, !legacy)
  if (kind === 'Settlement' || kind === 'Transfer')
    return (
      <>
        {select('Pay from', 'accountId', bank, kind === 'Transfer' || !legacy)}
        {kind === 'Transfer'
          ? select(
              'Transfer to',
              'toId',
              bank.filter((b) => b.id !== r.accountId),
            )
          : select('Pay card', 'toId', cards, !legacy)}
        <small className="full">This moves money without recording another expense.</small>
      </>
    )
  return null
}
