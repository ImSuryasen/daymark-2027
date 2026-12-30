import test from 'node:test'
import assert from 'node:assert/strict'
import { entry } from './model.ts'
import { syncTasks, taskBody, type Graph } from './todo.ts'

const selected = entry({
  area: 'Finance',
  kind: 'Expense',
  title: 'Groceries',
  amount: 123.45,
  category: 'Food',
  notes: 'Weekly shop',
  date: '2027-01-01',
  priority: 'High',
  todo: true,
  dirty: true,
})

test('To Do dates and reminders are independent of the reporting date', () => {
  const titles = new Map<string, string>()
  const plain = taskBody(selected, titles)
  assert.equal(plain.dueDateTime, undefined)
  assert.equal(plain.reminderDateTime, undefined)
  assert.equal(plain.isReminderOn, false)
  assert.match(plain.body.content, /Weekly shop/)
  assert.match(plain.body.content, /123\.45/)
  assert.match(
    taskBody({ ...selected, notes: '<test> & more' }, titles).body.content,
    /&lt;test&gt; &amp; more/,
  )
  assert.equal(plain.importance, 'high')
  const dated = taskBody({ ...selected, dueDate: '2027-02-15' }, titles)
  assert.equal(dated.dueDateTime?.dateTime, '2027-02-15T00:00:00')
  assert.equal(dated.reminderDateTime, undefined)
  const timed = taskBody({ ...selected, time: '10:30' }, titles)
  assert.equal(timed.dueDateTime, undefined)
  assert.equal(timed.reminderDateTime?.dateTime, '2027-01-01T10:30:00')
  const both = taskBody({ ...selected, time: '10:30', dueDate: '2027-02-15' }, titles)
  assert.deepEqual(both.reminderDateTime, {
    dateTime: '2027-02-15T10:30:00',
    timeZone: 'India Standard Time',
  })
  assert.equal(taskBody(selected, titles, true).dueDateTime, null)
  assert.equal(taskBody(selected, titles, true).reminderDateTime, null)
})

test('checked entries go to the built-in Tasks list once; only linked completion is pulled', async () => {
  const writes: string[] = []
  const tasks = [
    {
      id: 'unrelated',
      status: 'completed',
      lastModifiedDateTime: 'today',
      body: { content: 'Outside Daymark' },
    },
  ]
  const graph: Graph = async (path, method = 'GET', body) => {
    if (path.startsWith('/me/todo/lists?'))
      return Response.json({
        value: [{ id: 'custom', displayName: 'Tasks', wellknownListName: 'none' }],
        '@odata.nextLink': '/page2',
      })
    if (path === '/page2')
      return Response.json({ value: [{ id: 'normal', wellknownListName: 'defaultList' }] })
    assert.ok(path.startsWith('/me/todo/lists/normal/tasks'))
    if (method === 'GET') return Response.json({ value: tasks })
    writes.push(method)
    const task = { ...JSON.parse(body!), id: 'linked', lastModifiedDateTime: 'now' }
    tasks[1] = task
    return Response.json(task)
  }
  const local = entry({ ...selected, id: 'old', kind: 'Task', todo: undefined, dirty: true })
  const off = entry({ ...selected, id: 'off', todo: false })
  const rows = [local, off, selected]
  assert.equal(await syncTasks([off, local], graph).then((r) => r.length), 2)
  const saved = await syncTasks(rows, graph, false)
  assert.equal(saved.length, 3)
  assert.equal(saved[2]?.remote, 'linked')
  assert.equal(saved[0]?.remote, undefined)
  assert.equal(saved[1]?.remote, undefined)
  await syncTasks(rows, graph, false)
  assert.deepEqual(writes, ['POST', 'PATCH'])
  tasks[1]!.status = 'completed'
  const updated = await syncTasks(saved, graph)
  assert.equal(updated[2]?.done, true)
  assert.equal(updated[2]?.kind, 'Expense')
  assert.equal(updated[2]?.amount, 123.45)
  assert.equal(updated.length, 3)
  assert.equal(writes.length, 2)
  const reopened = await syncTasks([{ ...updated[2]!, done: false, dirty: true }], graph, false)
  assert.equal(reopened[0]?.done, false)
  assert.equal(tasks[1]!.status, 'notStarted')
  assert.equal(tasks[0]?.body.content, 'Outside Daymark')
})

test('a missing default list never creates a custom list or posts to a different list', async () => {
  await assert.rejects(
    syncTasks([selected], async (_path, method) => {
      assert.equal(method, undefined)
      return Response.json({ value: [{ id: 'other', wellknownListName: 'none' }] })
    }),
    /built-in Tasks/,
  )
})
