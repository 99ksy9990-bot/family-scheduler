import { test, expect } from './ui-fixture.js'

test('구성원 화면에서 키·몸무게 기록 추가하고 변화 표시', async ({ page }) => {
  await page.clock.runFor(500)
  await page.evaluate(() => {
    localStorage.setItem('family-scheduler-profiles-v1', JSON.stringify([{ id: 'k', name: '연두', type: 'child', characterId: 'little', birthDate: '2019-03-01', sex: 'F', growth: [{ date: '2025-11-01', height: 116.2, weight: 21.4 }, { date: '2026-02-01', height: 118, weight: 22 }, { date: '2026-05-01', height: 120.5, weight: 23 }] }]))
  })
  await page.reload()
  await page.locator('.bottom-nav').getByRole('button', { name: '가족', exact: true }).click()
  await page.getByRole('list', { name: '구성원', exact: true }).getByRole('button', { name: /^연두/ }).click()
  await page.getByRole('button', { name: /키·몸무게 기록/ }).click()
  if (process.env.SHOT) { await page.locator('.growth-form').scrollIntoViewIfNeeded(); await page.screenshot({ path: process.env.SHOT + '-form.png' }) }
  await page.getByLabel('키(cm)').fill('123.1')
  await page.getByLabel('몸무게(kg)').fill('24.2')
  await page.getByRole('button', { name: '저장', exact: true }).click()
  await expect(page.getByText('키 +2.6cm · 몸무게 +1.2kg')).toBeVisible()
  await expect(page.getByText('26.11.05 · 188일 만에')).toBeVisible()
  await page.clock.runFor(500)
  const growth = await page.evaluate(() => JSON.parse(localStorage.getItem('family-scheduler-profiles-v1'))[0].growth)
  expect(growth).toContainEqual({ date: '2026-11-05', height: 123.1, weight: 24.2 })
  await expect(page.getByRole('img', { name: '키 변화 116.2cm에서 123.1cm' })).toBeVisible()
  await expect(page.locator('.growth-peer')).toContainText('키 123.1cm · 또래 평균 124.7cm · 상위 62%')
  if (process.env.SHOT) { await page.locator('.growth-chart').scrollIntoViewIfNeeded(); await page.evaluate(() => window.scrollBy(0, 120)); await page.screenshot({ path: process.env.SHOT + '-list.png' }) }
  page.once('dialog', (d) => d.dismiss())
  await page.getByRole('button', { name: '26.11.05 기록 지우기' }).click()
  await expect(page.getByText('키 +2.6cm · 몸무게 +1.2kg')).toBeVisible() // 취소하면 그대로
  page.once('dialog', (d) => d.accept())
  await page.getByRole('button', { name: '26.11.05 기록 지우기' }).click()
  await expect(page.getByText('키 +2.6cm · 몸무게 +1.2kg')).toHaveCount(0)
})

test('또래 비교는 공식 성장도표 50백분위와 백분위 위치를 씀', async () => {
  const { compareToPeers, ageMonths } = await import('../../src/v2/data/growth.js')
  expect(ageMonths('2018-03-10', '2026-03-09')).toBe(95)
  expect(ageMonths('2018-03-10', '2026-03-10')).toBe(96)
  expect(compareToPeers('height', 'M', '2023-01-01', '2026-01-01', 96.5)).toMatchObject({ median: 96.5, top: 50 })
  expect(compareToPeers('height', 'M', '1990-01-01', '2026-01-01', 175)).toBeNull() // 어른은 비교 안 함
})

test('기념일 생일(양력·음력)에서 생년월일을 가져옴', async () => {
  const { birthFromAnniversary } = await import('../../src/v2/data/growth.js')
  expect(birthFromAnniversary({ baseYear: 2019, month: 3, day: 1, calendarType: 'solar' })).toBe('2019-03-01')
  expect(birthFromAnniversary({ baseYear: 2019, month: 1, day: 1, calendarType: 'lunar' })).toBe('2019-02-05') // 2019 설날
  expect(birthFromAnniversary({ month: 3, day: 1 })).toBe('') // 태어난 해가 없으면 못 가져옴
})

test('연차 입력 달력에 오늘 동그라미 표시', async ({ page }) => {
  await page.clock.runFor(500)
  await page.evaluate(() => {
    localStorage.setItem('family-scheduler-profiles-v1', JSON.stringify([{ id: 'd', name: '아빠', type: 'adult', characterId: 'dad', regularWork: { weekdays: [1, 2, 3, 4, 5], start: '08:00', end: '17:00', skipHolidays: true, leaves: { '2026-11-12': 'full' } } }]))
  })
  await page.reload()
  await page.locator('.bottom-nav').getByRole('button', { name: '가족', exact: true }).click()
  await page.getByRole('list', { name: '구성원', exact: true }).getByRole('button', { name: /^아빠/ }).click()
  await page.getByRole('button', { name: /연차·반차/ }).click()
  await expect(page.locator('.shift-cell[data-today="true"]')).toHaveAttribute('aria-label', /^11월 5일/)
  if (process.env.SHOT) { await page.locator('.shift-grid').scrollIntoViewIfNeeded(); await page.screenshot({ path: process.env.SHOT + '-leave.png' }) }
})

test('기념일 이름이 달력 날짜 칸에 보임', async ({ page }) => {
  await page.clock.runFor(500)
  await page.evaluate(() => {
    localStorage.setItem('family-scheduler-anniversaries-v1', JSON.stringify([
      { id: 'a1', name: '아빠 생일', kind: '생일', calendarType: 'lunar', month: 9, day: 25, baseYear: 1985 },
      { id: 'a2', name: '결혼기념일', kind: '기념일', calendarType: 'solar', month: 11, day: 21, baseYear: 2015 },
      { id: 'a3', name: '할머니 생신', kind: '생일', calendarType: 'solar', month: 11, day: 5 },
    ]))
  })
  await page.reload()
  await page.locator('.bottom-nav').getByRole('button', { name: '달력', exact: true }).click()
  await expect(page.getByRole('button', { name: /^2026-11-21 결혼기념일/ })).toHaveAttribute('data-anniv', 'true')
  await expect(page.locator('.anniv-label')).toHaveCount(0) // 이름은 칸에 안 넣음
  await expect(page.getByRole('button', { name: /^2026-11-05 할머니 생신/ })).toHaveAttribute('data-anniv', 'true') // 오늘과 겹쳐도 기념일 색
  await expect(page.getByRole('button', { name: /^2026-11-04 아빠 생일/ })).toBeVisible() // 음력 9/25 → 양력 11/4
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT + '-anniv.png' })
})
