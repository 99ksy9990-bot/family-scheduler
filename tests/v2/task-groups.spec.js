import { test, expect } from './ui-fixture.js'

test('함께 하는 할 일은 "아빠·엄마" 묶음 하나로, 오른쪽은 분류 그림', async ({ page }) => {
  await page.clock.runFor(500)
  await page.evaluate(() => {
    localStorage.setItem('family-scheduler-profiles-v1', JSON.stringify([{ id: 'd', name: '아빠', type: 'adult', characterId: 'dad' }, { id: 'm', name: '엄마', type: 'adult', characterId: 'mom' }]))
    localStorage.setItem('family-scheduler-tasks', JSON.stringify([
      { id: 't1', title: '은행 서류', assignees: ['d'], category: '긴급', dueDate: '2026-11-06', done: false },
      { id: 't2', title: '김장 장보기', assignees: ['m', 'd'], category: '장보기', dueDate: '2026-11-07', done: false },
    ]))
  })
  await page.reload()
  await page.getByRole('navigation').getByRole('button', { name: '할 일', exact: true }).click()
  await expect(page.getByRole('heading', { name: /^아빠·엄마/ })).toBeVisible()
  await expect(page.getByRole('list', { name: '아빠·엄마 할 일' })).toContainText('김장 장보기')
  await expect(page.getByRole('list', { name: '아빠 할 일' })).not.toContainText('김장 장보기') // 사람마다 따로 안 나옴
  await expect(page.getByRole('list', { name: '아빠·엄마 할 일' }).locator('img.todo-cat')).toHaveCount(1)
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT })
})
