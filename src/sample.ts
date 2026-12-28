import { schema, shift, type Draft, areas } from './model'

export const sampleDate = '2027-06-16'
export function sample() {
  const rows: Draft[] = []
  const income = [64000, 71000, 68000, 89000, 83000, 98000, 89000, 103000, 96000, 113000, 108000, 125000]
  const expense = [39000, 45000, 32000, 53000, 48000, 62000, 54000, 56000, 42000, 68000, 57000, 65000]
  income.forEach((amount, i) => {
    const month = `2027-${String(i + 1).padStart(2, '0')}`
    rows.push(
      { area: 'Finance', kind: 'Income', title: 'Monthly earnings', amount, date: month + '-01' },
      {
        area: 'Finance',
        kind: 'Expense',
        title: 'Household & travel',
        amount: expense[i]!,
        date: month + '-12',
      },
      { area: 'Finance', kind: 'Reserve', title: 'Monthly transfer', amount: 8500, date: month + '-02' },
    )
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
