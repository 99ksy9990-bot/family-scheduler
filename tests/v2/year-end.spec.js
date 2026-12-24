import { test, expect } from './ui-fixture.js'
import { taskRows, splitItems } from '../../src/v2/data/tasks.js'
import { leaveSummary } from '../../src/v2/data/leave.js'

const shot = async (page, name) => { if (process.env.SHOTS) { await page.clock.runFor(500); await page.screenshot({ path: `${process.env.SHOTS}/${name}.png` }) } }

test('연차: 8월부터 다음 해 7월까지, 반차 0.5일, 원래 쉬는 날은 빼고 셈', () => {
  const work = { weekdays: [1, 2, 3, 4, 5], leaves: { '2026-07-31': 'full', '2026-08-03': 'full', '2026-12-24': 'am', '2026-12-25': 'full', '2026-12-26': 'full', '2027-07-30': 'full', '2027-08-02': 'full' } }
  expect(leaveSummary(work, '2026-12-24')).toEqual({ year: 2026, total: 19, used: 2.5, left: 16.5 })
  expect(leaveSummary(work, '2027-08-01')).toEqual({ year: 2027, total: 19, used: 1, left: 18 })
  expect(leaveSummary({ ...work, leaveTotals: { 2027: 20 } }, '2027-09-01').total).toBe(20)
  expect(leaveSummary(work, '2026-07-01')).toEqual({ year: 2025, total: null, used: 1, left: null })
})

test('반복 할 일은 가장 가까운 한 번만(월말에는 2주 뒤까지 찾음), 쉼표로 나누기', () => {
  const task = { id: 'r', title: '분리수거', dueDate: '2026-12-03', recurrence: { frequency: 'weekly' } }
  const dates = (completedDates) => taskRows([{ ...task, completedDates }], new Date(2026, 11, 24)).map((row) => row.occurrenceDate)
  expect(dates(['2026-12-17'])).toEqual(['2026-12-24'])
  expect(dates(['2026-12-17', '2026-12-24', '2026-12-31'])).toEqual(['2027-01-07'])
  expect(dates(['2026-12-17', '2026-12-24', '2026-12-31', '2027-01-07'])).toEqual([])
  expect(splitItems(' 우유, 계란,,두부 ,우유')).toEqual(['우유', '계란', '두부'])
})

test('장보기 빠른 입력·가족 전체 묶음·이번만 빼기', async ({ page }) => {
  await page.clock.runFor(500)
  await page.evaluate(() => {
    localStorage.setItem('family-scheduler-profiles-v1', JSON.stringify([['d', '아빠', 'dad'], ['m', '엄마', 'mom'], ['b', '초롱', 'big'], ['k', '연두', 'little']].map(([id, name, characterId]) => ({ id, name, type: 'dmbk'.indexOf(id) < 2 ? 'adult' : 'child', characterId }))))
    localStorage.setItem('family-scheduler-tasks', JSON.stringify([{ id: 'r', title: '분리수거', assignees: ['d'], category: '집안일', dueDate: '2026-11-05', recurrence: { frequency: 'weekly' }, done: false }, { id: 'f', title: '대청소', assignees: ['family'], category: '집안일', dueDate: '', done: false }, { id: 'miss', title: '물 주기', assignees: ['k'], category: '집안일', dueDate: '2026-11-03', recurrence: { frequency: 'weekly' }, done: false }]))
    localStorage.setItem('family-scheduler-task-categories', JSON.stringify(['긴급', '장보기', '집안일']))
  })
  await page.reload()
  await page.getByRole('navigation').getByRole('button', { name: '할 일', exact: true }).click()
  // 그제 놓친 반복 할 일도 목록에 나오고, 체크하면 끝낸 일로
  const missed = page.getByRole('list', { name: '연두 할 일' }).locator('.todo-row').first()
  await expect(missed).toContainText('11/3(화)')
  await expect(page.getByRole('list', { name: '가족 전체 할 일' }).locator('.todo-row')).toHaveCount(1)
  await expect(page.getByLabel('장보기 맡을 사람')).toHaveValue('d')
  await page.getByLabel('장보기 맡을 사람').selectOption({ label: '엄마' })
  await page.getByLabel('장보기 빠르게 넣기').fill('우유, 계란, 두부')
  await page.getByRole('button', { name: '넣기', exact: true }).click()
  const family = page.getByRole('list', { name: '엄마 할 일' })
  await expect(family.locator('.todo-row')).toHaveCount(3)
  await expect(page.getByLabel('장보기 빠르게 넣기')).toHaveValue('')
  await shot(page, 'tasks')
  await family.scrollIntoViewIfNeeded()
  await page.evaluate(() => window.scrollBy(0, 250))
  await shot(page, 'family')
  await page.getByRole('button', { name: '되돌리기' }).click()
  await expect(family).toHaveCount(0)
  const dad = page.getByRole('list', { name: '아빠 할 일' }).locator('.todo-row')
  await expect(dad).toHaveCount(1)
  await dad.first().locator('.todo-body').click()
  await shot(page, 'detail')
  await page.getByRole('button', { name: '이번만 빼기' }).click()
  await expect(dad).toContainText('11/12(목)') // 빼면 그다음 것이 나옴
  await expect(page.getByText('11/5(목) 것만 뺐어요.')).toBeVisible()
  await page.getByRole('button', { name: '되돌리기' }).click()
  await expect(dad).toContainText('11/5(목)')
})

test('연차 남은 일수와 근무표 한 달 합계', async ({ page }) => {
  await page.clock.runFor(500)
  await page.evaluate(() => {
    localStorage.setItem('family-scheduler-profiles-v1', JSON.stringify([{ id: 'd', name: '아빠', type: 'adult', characterId: 'dad', regularWork: { weekdays: [1, 2, 3, 4, 5], start: '08:00', end: '17:00', leaves: { '2026-11-09': 'full', '2026-11-10': 'am' } } }, { id: 'm', name: '엄마', type: 'adult', characterId: 'mom' }]))
    localStorage.setItem('family-scheduler-work-settings-v1', JSON.stringify({ enabled: true, workerIds: ['m'] }))
    const ids = ['day', 'evening', 'night', 'off']
    localStorage.setItem('family-scheduler-shifts', JSON.stringify(Array.from({ length: 28 }, (_, i) => ({ id: `s${i}`, member: 'm', date: `2026-11-${String(i + 1).padStart(2, '0')}`, shift: ids[i % 4] }))))
  })
  await page.reload()
  const open = async (name) => { await page.locator('.bottom-nav').getByRole('button', { name: '가족', exact: true }).click(); await page.getByRole('list', { name: '구성원', exact: true }).getByRole('button', { name: new RegExp(`^${name}`) }).click() }
  await open('아빠')
  await page.getByRole('button', { name: /연차·반차.*19일 중 1\.5일 사용 · 17\.5일 남음/ }).click()
  await shot(page, 'leave')
  await page.getByLabel('총 연차 일수').fill('20')
  await expect(page.locator('.leave-sum')).toContainText('18.5일 남음')
  await page.locator('.crumbs').getByRole('button', { name: '가족' }).click()
  await open('엄마')
  await page.getByRole('button', { name: /교대 근무표/ }).first().click()
  await expect(page.locator('.work-sum')).toContainText('OFF 7')
  await expect(page.locator('.work-sum')).toContainText('빈 날 2')
  await shot(page, 'shift')
})
