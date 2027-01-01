import {
  actionable,
  areas,
  inRange,
  kindLabels,
  range,
  reflectionKinds,
  units,
  type Area,
  type Data,
  type Entry,
  type Period,
} from './model'

type ReportRow = Record<string, string | number | undefined>
type Sheet = { name: string; rows: ReportRow[] }
export type ReportScope = {
  data: Data
  rows: Entry[]
  area: Area | 'All'
  date: string
  period: Period
}

function record(r: Entry, titles: Map<string, string>): ReportRow {
  return {
    Date: r.date,
    Entry: r.title,
    Type: kindLabels[r.kind] ?? r.kind,
    Status: r.done ? 'Completed' : actionable(r) || r.todo ? 'Open' : 'Logged',
    'Time (IST)': r.time,
    'Due date': r.dueDate,
    Priority: actionable(r) || r.todo ? r.priority : undefined,
    Category: r.category,
    Value: units[r.kind] || r.amount ? r.amount : undefined,
    Unit: units[r.kind],
    [r.kind === 'Holding' ? 'Market value' : 'Target']: r.target,
    Period: r.period,
    'Business idea': r.project && titles.get(r.project),
    'Account / card': r.accountId && titles.get(r.accountId),
    Destination: r.toId && titles.get(r.toId),
    Holding: r.holdingId && titles.get(r.holdingId),
    Method: r.method,
    'Credit limit': r.limit,
    'Statement day': r.statementDay,
    'Payment day': r.dueDay,
    Quantity: r.quantity,
    'Unit price': r.price,
    Ticker: r.symbol,
    Exchange: r.exchange,
    SIP: r.sip === undefined ? undefined : r.sip ? 'Yes' : 'No',
    'Serving (g)': r.grams,
    Source: r.source,
    'End date': r.end,
    Weekdays: r.days.map((d) => ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][d]).join(', '),
    Archived: r.archived ? 'Yes' : undefined,
    'Calendar (min)': r.calendar?.duration,
    'Reminders (min before)': r.calendar?.reminders.join(', '),
    'Microsoft To Do': r.todo ? 'Yes' : undefined,
    Notes: r.notes,
  }
}

export function reportSheets(
  { data, rows, area, date, period }: ReportScope,
  includeReflections: boolean,
) {
  const span = range(date, period)
  const titles = new Map(data.rows.map((r) => [r.id, r.title]))
  const sheets: Sheet[] = []
  const checks: ReportRow[] = []
  for (const name of areas) {
    if (area !== 'All' && area !== name) continue
    const entries: ReportRow[] = []
    for (const r of rows) {
      if (r.area !== name) continue
      if (inRange(r.date, span)) entries.push(record(r, titles))
      if (r.kind === 'Habit') {
        for (const day of r.checks) {
          if (inRange(day, span)) checks.push({ Date: day, Entry: r.title, Area: name })
        }
      }
    }
    if (entries.length) sheets.push({ name, rows: entries })
  }
  if (checks.length) sheets.push({ name: 'Habit checks', rows: checks })
  if (includeReflections) {
    const notes: ReportRow[] = []
    for (const [day, values] of Object.entries(data.reflections)) {
      if (!inRange(day, span)) continue
      const row: ReportRow = { Date: day }
      for (const kind of reflectionKinds) row[kind] = values[kind]?.notes
      if (reflectionKinds.some((kind) => row[kind])) notes.push(row)
    }
    if (notes.length) sheets.push({ name: 'Daily reflections', rows: notes })
  }
  for (const sheet of sheets) sheet.rows.sort((a, b) => String(a.Date).localeCompare(String(b.Date)))
  return sheets
}

const present = (value: ReportRow[string]) => value !== undefined && value !== ''
const longText = new Set<string>(['Notes', ...reflectionKinds])

export async function excelReport(sheets: Sheet[]) {
  const { default: ExcelJS } = await import('exceljs')
  const book = new ExcelJS.Workbook()
  for (const { name, rows } of sheets) {
    const sheet = book.addWorksheet(name, { views: [{ state: 'frozen', xSplit: 1, ySplit: 1 }] })
    const columns = Array.from(new Set(rows.flatMap(Object.keys))).filter((key) =>
      rows.some((row) => present(row[key])),
    )
    sheet.columns = columns.map((header) => ({
      header,
      width: longText.has(header) ? 58 : header === 'Entry' ? 36 : Math.max(17, header.length + 5),
    }))
    const top = sheet.getRow(1)
    top.height = 24
    top.eachCell((cell) => {
      cell.font = { bold: true, color: { argb: 'FFFFFFFF' } }
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF115648' } }
      cell.alignment = { vertical: 'middle' }
    })
    for (const row of rows) {
      const line = sheet.addRow(
        columns.map((key) => {
          const value = row[key]
          if (value && ['Date', 'End date', 'Due date'].includes(key))
            return new Date(`${value}T00:00:00Z`)
          return value
        }),
      )
      line.eachCell((cell) => {
        if (cell.value instanceof Date) cell.numFmt = 'dd mmm yyyy'
        cell.alignment = { vertical: 'top', wrapText: true }
      })
    }
    sheet.autoFilter = { from: 'A1', to: { row: sheet.rowCount, column: columns.length } }
  }
  return new Blob([await book.xlsx.writeBuffer()], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  })
}

export async function wordReport(sheets: Sheet[], period: string) {
  const { Document, HeadingLevel, Packer, Paragraph, TextRun } = await import('docx')
  const children = [new Paragraph({ text: `Daymark · ${period}`, heading: HeadingLevel.TITLE })]
  for (const sheet of sheets) {
    children.push(new Paragraph({ text: sheet.name, heading: HeadingLevel.HEADING_1 }))
    let previousDate
    for (const { Date: date, Entry: title, ...fields } of sheet.rows) {
      if (date !== previousDate) {
        children.push(new Paragraph({ text: String(date), heading: HeadingLevel.HEADING_2 }))
        previousDate = date
      }
      if (title)
        children.push(
          new Paragraph({
            spacing: { before: 180 },
            children: [new TextRun({ text: String(title), bold: true, color: '115648' })],
          }),
        )
      const details = Object.entries(fields)
        .filter(([key, value]) => present(value) && !longText.has(key))
        .map(([key, value]) => `${key}: ${value}`)
      if (details.length) children.push(new Paragraph({ text: details.join('   ·   ') }))
      for (const key of longText) {
        const text = fields[key]
        if (!text) continue
        children.push(new Paragraph({ children: [new TextRun({ text: key, bold: true })] }))
        for (const line of String(text).split('\n')) children.push(new Paragraph({ text: line }))
      }
    }
  }
  return Packer.toBlob(new Document({ sections: [{ children }] }))
}
