import { schema, shift, type Draft, areas } from './model'

export const sampleDate = '2027-06-16'
export function sample() {
  const rows: Draft[] = [
    {
      id: 'bank',
      area: 'Finance',
      kind: 'Account',
      title: 'Everyday account',
      amount: 34000,
      date: '2026-12-31',
    },
    {
      id: 'cash',
      area: 'Finance',
      kind: 'Account',
      title: 'Cash wallet',
      amount: 6400,
      date: '2026-12-31',
    },
    {
      id: 'card',
      area: 'Finance',
      kind: 'Card',
      title: 'Travel rewards',
      amount: 0,
      limit: 120000,
      statementDay: 24,
      dueDay: 12,
      date: '2026-12-31',
    },
    {
      id: 'index',
      area: 'Finance',
      kind: 'Holding',
      title: 'Index portfolio',
      category: 'Mutual funds',
      quantity: 500,
      price: 124,
      amount: 50000,
      date: '2026-12-31',
    },
    {
      id: 'equity',
      area: 'Finance',
      kind: 'Holding',
      title: 'Example equity',
      category: 'Stocks',
      quantity: 40,
      price: 870,
      amount: 32000,
      date: '2026-12-31',
    },
    {
      area: 'Finance',
      kind: 'Saving',
      title: 'Travel opening balance',
      category: 'Travel',
      amount: 16000,
      date: '2026-12-31',
    },
    {
      area: 'Finance',
      kind: 'Budget',
      title: 'Monthly pay',
      category: 'Income',
      amount: 98000,
      date: '2027-01-01',
    },
    {
      area: 'Finance',
      kind: 'Budget',
      title: 'Groceries',
      category: 'Living',
      amount: 25000,
      date: '2027-01-01',
    },
    {
      area: 'Finance',
      kind: 'Budget',
      title: 'Rent',
      category: 'Living',
      amount: 31000,
      date: '2027-01-01',
    },
    {
      area: 'Finance',
      kind: 'Budget',
      title: 'Reserve transfer',
      category: 'Reserve',
      amount: 8500,
      date: '2027-01-01',
    },
    {
      area: 'Finance',
      kind: 'Budget',
      title: 'Index contribution',
      category: 'SIP',
      amount: 10000,
      date: '2027-01-01',
    },
  ]
  const income = [64000, 71000, 68000, 89000, 83000, 98000, 89000, 103000, 96000, 113000, 108000, 125000]
  const expense = [39000, 45000, 32000, 53000, 48000, 62000, 54000, 56000, 42000, 68000, 57000, 65000]
  income.forEach((amount, i) => {
    const month = `2027-${String(i + 1).padStart(2, '0')}`
    rows.push(
      {
        area: 'Finance',
        kind: 'Income',
        title: 'Monthly earnings',
        amount,
        accountId: 'bank',
        date: month + '-01',
      },
      {
        area: 'Finance',
        kind: 'Expense',
        title: 'Household rent',
        category: 'Rent',
        accountId: 'bank',
        amount: expense[i]! - 20000,
        date: month + '-12',
      },
      {
        area: 'Finance',
        kind: 'Expense',
        title: 'Market',
        category: 'Groceries',
        accountId: 'card',
        amount: 11000,
        date: month + '-05',
      },
      {
        area: 'Finance',
        kind: 'Expense',
        title: 'Train tickets',
        category: 'Transport',
        accountId: 'bank',
        amount: 5500,
        date: month + '-07',
      },
      {
        area: 'Finance',
        kind: 'Expense',
        title: 'Cinema',
        category: 'Entertainment',
        accountId: 'card',
        amount: 3500,
        date: month + '-09',
      },
      {
        area: 'Finance',
        kind: 'Reserve',
        title: 'Monthly transfer',
        amount: 8500,
        accountId: 'bank',
        date: month + '-02',
      },
      {
        area: 'Finance',
        kind: 'Investment',
        title: 'Index SIP',
        accountId: 'bank',
        holdingId: 'index',
        quantity: 90,
        amount: 10000,
        sip: true,
        date: month + '-03',
      },
      {
        area: 'Finance',
        kind: 'Saving',
        title: 'Trip deposit',
        category: 'Travel',
        accountId: 'bank',
        amount: 3000,
        date: month + '-11',
      },
    )
    if (i > 0)
      rows.push({
        area: 'Finance',
        kind: 'Settlement',
        title: 'Rewards card payment',
        accountId: 'bank',
        toId: 'card',
        amount: 14500,
        date: month + '-04',
      })
  })
  areas.forEach((area, i) => {
    const date = '2027-12-31'
    rows.push(
      {
        area,
        kind: 'Goal',
        title: [
          'Build a travel fund',
          'Validate a product',
          'Active days',
          'Portfolio projects',
          'Complete coursework',
        ][i]!,
        date,
        target: 100,
        amount: [82, 48, 74, 65, 56][i],
        category: '%',
      },
      {
        area,
        kind: 'Habit',
        title: [
          'Review spending',
          'Customer outreach',
          'Morning walk',
          'Write a page',
          'Read 15 minutes',
        ][i]!,
        date: '2027-01-01',
        days: [1, 2, 3, 4, 5, 6, 0],
        checks: [0, 1, 2, 3, 4, 5, 6]
          .filter((n) => (n + i) % 4 !== 1)
          .map((n) => shift('2027-06-14', n)),
      },
    )
    for (let n = 0; n < 6; n++)
      rows.push({
        area,
        kind: 'Task',
        title: [
          [
            'Review card statement',
            'Reconcile last month',
            'Plan next deposit',
            'Update savings tracker',
            'Set a budget',
            'Record cash balance',
          ],
          [
            'Interview a pilot user',
            'Review new feedback',
            'Run discovery call',
            'Sketch the prototype',
            'Write a brief',
            'Review competitors',
          ],
          [
            'Evening strength training',
            'Plan meals',
            'Book gym slot',
            'Log sleep',
            'Prep breakfast',
            'Go cycling',
          ],
          [
            'Draft a case study',
            'Practise presentation',
            'Review notes',
            'Outline portfolio',
            'Plan a workshop',
            'Update CV',
          ],
          [
            'Read module three',
            'Submit project outline',
            'Prepare for quiz',
            'Write revision notes',
            'Watch lecture',
            'Meet study group',
          ],
        ][i]![n]!,
        date: shift(sampleDate, n === 0 ? i : -(i + n * 4)),
        done: n > 0 && !(n === 1 && i < 2),
        priority: i % 2 ? 'Normal' : 'High',
      })
  })
  rows.push(
    { area: 'Health', kind: 'Workout', title: 'Cycling', amount: 35, date: sampleDate },
    {
      area: 'Business',
      kind: 'Idea',
      title: 'Neighbourhood studio',
      category: 'Validation',
      date: '2027-01-10',
    },
    { area: 'Academic', kind: 'Study', title: 'Product design', amount: 2, date: sampleDate },
  )
  return schema.parse({ version: 1, rows, reserveTarget: 150000 })
}
