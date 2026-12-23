import { test, expect } from './ui-fixture.js'

const seed = (page) => page.evaluate(() => {
  const put = (key, value) => localStorage.setItem(`family-scheduler-${key}`, JSON.stringify(value))
  put('profiles-v1', [{ id: 'k', name: '연두', type: 'child', characterId: 'little', growth: [{ date: '2026-05-01', height: 120.5, weight: 23 }] }])
  put('periods-v1', [{ id: 's', member: 'k', season: '학기', start: '2026-08-20', end: '2026-12-31' }])
  put('child-schedules-v1', [{ id: 'l', member: 'k', title: '피아노', season: '학기', weekdays: [1], time: '15:00', end: '16:00' }])
  put('anniversaries-v1', [{ id: 'a', name: '할머니', kind: '생일', calendarType: 'solar', month: 11, day: 21, members: [] }])
})

test('찾기에 학원과 기념일도 나오고 누르면 그 날짜로 감', async ({ page }) => {
  await page.clock.runFor(500)
  await seed(page)
  await page.reload()
  const find = async (text) => { await page.getByRole('button', { name: '검색', exact: true }).click(); await page.getByRole('searchbox').fill(text) }
  await find('생신')
  await expect(page.locator('.search-results')).toContainText('할머니 생신')
  await expect(page.locator('.search-results')).toContainText('11월 21일')
  await page.getByRole('searchbox').fill('피아노')
  const lesson = page.locator('.search-results button')
  await expect(lesson).toContainText('수업·학원 · 연두')
  await expect(lesson).toContainText('11월 9일') // 다음 월요일
  if (process.env.SHOT) { await page.clock.runFor(500); await page.screenshot({ path: `${process.env.SHOT}-search.png` }) }
  await lesson.click()
  await expect(page.locator('.calendar-day[aria-pressed="true"], .calendar-day[aria-selected="true"], .calendar-day[aria-current="date"]').first()).toBeVisible()
  await expect(page.locator('main')).toContainText('피아노')
})

test('키만 재면 몸무게는 비워 두고, 다음에 잰 값은 마지막 값과 비교', async ({ page }) => {
  await page.clock.runFor(500)
  await seed(page)
  await page.reload()
  await page.locator('.bottom-nav').getByRole('button', { name: '가족', exact: true }).click()
  await page.getByRole('list', { name: '구성원', exact: true }).getByRole('button', { name: /^연두/ }).click()
  const add = async (values) => {
    await page.getByRole('button', { name: /키·몸무게 기록/ }).click()
    for (const [label, value] of Object.entries(values)) await page.getByLabel(label, { exact: true }).fill(value)
    if (process.env.SHOT) { await page.locator('.growth-form').evaluate((el) => el.scrollIntoView({ block: 'center' })); await page.screenshot({ path: `${process.env.SHOT}-form${Object.keys(values).length}.png` }) }
    await page.getByRole('button', { name: '저장', exact: true }).click()
  }
  const saved = () => page.evaluate(() => JSON.parse(localStorage.getItem('family-scheduler-profiles-v1'))[0].growth[0])
  await page.getByRole('button', { name: /키·몸무게 기록/ }).click()
  await expect(page.getByLabel('몸무게(kg)')).toHaveValue('')
  await expect(page.getByLabel('몸무게(kg)')).toHaveAttribute('placeholder', '지난번 23')
  await page.getByRole('button', { name: '취소', exact: true }).click()
  await add({ 날짜: '2026-10-06', '키(cm)': '122' })
  await page.clock.runFor(500)
  expect(await saved()).toEqual({ date: '2026-10-06', height: 122 })
  await expect(page.getByText('키 +1.5cm', { exact: true })).toBeVisible()
  await add({ '키(cm)': '123' })
  await add({ '몸무게(kg)': '24' }) // 같은 날 나중에 몸무게만 넣어도 키는 남음
  await page.clock.runFor(500)
  expect(await saved()).toEqual({ date: '2026-11-05', height: 123, weight: 24 })
  await expect(page.getByText('30일 만에 키 +1cm', { exact: true })).toBeVisible()
  await expect(page.getByText('188일 만에 몸무게 +1kg', { exact: true })).toBeVisible()
  if (process.env.SHOT) { await page.locator('.growth-change').first().evaluate((el) => el.scrollIntoView({ block: 'center' })); await page.screenshot({ path: `${process.env.SHOT}-rows.png` }) }
})
