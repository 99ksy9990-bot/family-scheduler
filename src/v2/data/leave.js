import { holidaysForYear } from '../../lib/holidays'

// 연차는 8월 1일에 새로 시작해 다음 해 7월 31일까지 씀 (사용자 2026-12-24: 7월 말 기준 19개)
const FIRST_TOTALS = { 2026: 19 }
const leaveYearOf = (key) => Number(key.slice(0, 4)) - (key.slice(5, 7) < '08' ? 1 : 0)

// 날짜(YYYY-MM-DD)가 속한 연차 기간의 { year, total, used, left }. 총 일수를 모르는 지난 기간은 total·left가 null
export function leaveSummary(work, key) {
  const year = leaveYearOf(key)
  const totals = { ...FIRST_TOTALS, ...work?.leaveTotals }
  const known = Object.keys(totals).map(Number).filter((y) => y <= year).sort((a, b) => b - a)[0] // 새 기간에 따로 안 적었으면 전 기간과 같게
  const total = known === undefined ? null : totals[known]
  const used = Object.entries(work?.leaves || {}).reduce((sum, [date, kind]) => {
    if (leaveYearOf(date) !== year || !work.weekdays.includes(new Date(`${date}T00:00:00`).getDay())) return sum // 원래 쉬는 날은 안 셈
    if (work.skipHolidays !== false && holidaysForYear(Number(date.slice(0, 4))).has(date)) return sum
    return sum + (kind === 'full' ? 1 : 0.5)
  }, 0)
  return { year, total, used, left: total === null ? null : total - used }
}

export const leftText = ({ left }) => left === null ? '' : left < 0 ? `${-left}일 넘음` : `${left}일 남음`
export const leaveText = (sum) => sum.total === null ? `${sum.used}일 사용` : `${sum.total}일 중 ${sum.used}일 사용 · ${leftText(sum)}`
