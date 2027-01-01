import { useState } from 'react'
import { FileSpreadsheet, FileText } from 'lucide-react'
import { periodName, range } from './model'
import { excelReport, reportSheets, wordReport, type ReportScope } from './reports'
import { download, explain } from './storage'

export function ReportDownloads({ filtered, ...scope }: ReportScope & { filtered: boolean }) {
  const [period, select] = useState(scope.period === 'Day' ? 'Week' : scope.period)
  const [include, toggle] = useState(true)
  const [pending, wait] = useState(false)
  const [error, report] = useState('')
  const general = !filtered && scope.area === 'All'
  const label = periodName(scope.date, period)
  async function exportAs(format: 'xlsx' | 'docx') {
    wait(true)
    report('')
    try {
      const sheets = reportSheets({ ...scope, period }, include && general)
      if (!sheets.length) throw Error('No records for this export period and filters.')
      const file = format === 'xlsx' ? await excelReport(sheets) : await wordReport(sheets, label)
      const { start, end } = range(scope.date, period)
      download(`Daymark-${scope.area}-${start}_${end}.${format}`, file)
    } catch (e) {
      report(explain(e))
    } finally {
      wait(false)
    }
  }
  return (
    <div className="report-downloads">
      <div className="row wrap">
        <div className="inline wrap">
          <b>Export</b>
          <select
            aria-label="Export period"
            value={period}
            onChange={(e) => select(e.target.value as typeof period)}
          >
            <option>Week</option>
            <option>Month</option>
            <option>Year</option>
          </select>
          <span>{label}</span>
          {general && (
            <label className="inline">
              <input type="checkbox" checked={include} onChange={(e) => toggle(e.target.checked)} />
              Daily reflections
            </label>
          )}
        </div>
        <div className="inline">
          <button disabled={pending} className="secondary" onClick={() => exportAs('xlsx')}>
            <FileSpreadsheet size={16} /> Excel
          </button>
          <button disabled={pending} className="primary" onClick={() => exportAs('docx')}>
            <FileText size={16} /> Word
          </button>
        </div>
      </div>
      {pending && <small role="status">Preparing download…</small>}
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
    </div>
  )
}
