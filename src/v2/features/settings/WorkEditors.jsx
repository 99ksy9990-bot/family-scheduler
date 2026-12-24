import { NativeChip } from '../../components/EventForm'
import { useRef, useState } from 'react'
import { addDays, iso } from '../../../lib/dates'
import { holidaysForYear } from '../../../lib/holidays'
import { DEFAULT_SHIFT_TYPES } from '../../../lib/legacyState'
import { LEAVES } from '../../data/schedule'
import { leaveSummary, leftText } from '../../data/leave'
import MonthHead from '../../components/MonthHead'

const DAYS = ['일', '월', '화', '수', '목', '금', '토']

// 상주 근무: 요일·시간·공휴일 쉼. 프로필 regularWork 필드(추가 필드)에 저장.
export function RegularWorkEditor({ profile, canEdit, onSave, onCancel }) {
  const init = profile.regularWork || { weekdays: [1, 2, 3, 4, 5], start: '08:00', end: '17:00', skipHolidays: true }
  const [w, setW] = useState(init)
  const toggle = (d) => setW((v) => ({ ...v, weekdays: v.weekdays.includes(d) ? v.weekdays.filter((x) => x !== d) : [...v.weekdays, d].sort() }))
  return <div className="work-editor">
    <ul className="grouped-list form-like">
      <li className="grouped-row"><span className="grouped-body"><strong>요일</strong></span><span className="day-pick" role="group" aria-label="근무 요일">{DAYS.map((n, d) => <button type="button" key={d} aria-pressed={w.weekdays.includes(d)} onClick={() => toggle(d)}>{n}</button>)}</span></li>
      <li className="grouped-row"><span className="grouped-body"><strong>시작</strong></span><NativeChip label="시작" type="time" value={w.start} onChange={(v) => setW({ ...w, start: v })} /></li>
      <li className="grouped-row"><span className="grouped-body"><strong>끝</strong></span><NativeChip label="끝" type="time" value={w.end} onChange={(v) => setW({ ...w, end: v })} /></li>
      <li className="grouped-row"><label className="grouped-body switch-row"><strong>공휴일은 쉬어요</strong><input type="checkbox" role="switch" className="ios-switch" checked={w.skipHolidays !== false} onChange={(e) => setW({ ...w, skipHolidays: e.target.checked })} /></label></li>
    </ul>
    <div className="work-actions">
      <button className="primary-button" disabled={!canEdit || !w.weekdays.length || !w.start || !w.end} onClick={() => onSave(w)}>저장</button>
      {profile.regularWork && <button className="danger-button" disabled={!canEdit} onClick={() => onSave(null)}>상주 근무 끄기</button>}
      <button onClick={onCancel}>취소</button>
    </div>
  </div>
}

// 교대 근무표: 근무 종류를 고르고 날짜를 톡톡 눌러 칠하기. shifts 컬렉션(옛 앱과 같은 형식)에 바로 저장.
export function ShiftMonthEditor({ profile, state, updateState, canEdit }) {
  const types = state.workSettings.shiftTypes?.length ? state.workSettings.shiftTypes : DEFAULT_SHIFT_TYPES
  const [cursor, setCursor] = useState(() => iso(new Date())) // 지금 넣을 날: 근무를 누르면 이 날에 넣고 다음 날로
  const [month, setMonth] = useState(() => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), 1) })
  const touch = useRef(null) // 좌우로 밀어 달 넘기기
  const swipeStart = (e) => { touch.current = { x: e.touches[0].clientX, y: e.touches[0].clientY } }
  const swipeEnd = (e) => { if (!touch.current) return; const dx = e.changedTouches[0].clientX - touch.current.x; const dy = e.changedTouches[0].clientY - touch.current.y; touch.current = null; if (Math.abs(dx) > 55 && Math.abs(dx) > Math.abs(dy) * 1.5) setMonth(new Date(month.getFullYear(), month.getMonth() + (dx < 0 ? 1 : -1), 1)) }
  const mine = new Map(state.shifts.filter((s) => s.member === profile.id).map((s) => [s.date, s.shift]))
  const start = addDays(month, -month.getDay())
  const weeks = Math.ceil((month.getDay() + new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate()) / 7)
  const cells = Array.from({ length: weeks * 7 }, (_, i) => addDays(start, i))
  const holidays = holidaysForYear(month.getFullYear())
  const [undo, setUndo] = useState([]) // 되돌리기: [날짜, 이전 근무]
  const write = (key, shift) => updateState((current) => ({ ...current, shifts: [...current.shifts.filter((x) => !(x.member === profile.id && x.date === key)), ...(shift ? [{ id: crypto.randomUUID(), member: profile.id, date: key, shift }] : [])] }))
  const back = () => { const [key, prev] = undo[undo.length - 1]; write(key, prev); setUndo(undo.slice(0, -1)); setCursor(key); const d = new Date(`${key}T00:00:00`); setMonth(new Date(d.getFullYear(), d.getMonth(), 1)) }
  const put = (shift) => {
    if (!canEdit) return
    const key = cursor
    setUndo((u) => [...u.slice(-30), [key, mine.get(key) || null]])
    write(key, shift)
    if (!shift) return
    const next = addDays(new Date(`${key}T00:00:00`), 1)
    setCursor(iso(next))
    if (next.getMonth() !== month.getMonth()) setMonth(new Date(next.getFullYear(), next.getMonth(), 1))
  }
  // 이 달 근무 합계: 빠진 날이 없는지 확인용
  const monthDays = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate()
  const monthShifts = Array.from({ length: monthDays }, (_, i) => mine.get(iso(addDays(month, i))))
  const code = (id) => id === 'off' ? 'OFF' : types.find((t) => t.id === id)?.code || ''
  const sums = [...types.map((t) => [code(t.id), monthShifts.filter((s) => s === t.id).length]), ['빈 날', monthShifts.filter((s) => !s).length]].filter(([, n]) => n)
  return <div className="work-editor">
    <MonthHead month={month} onChange={setMonth} />
    <p className="work-sum" aria-label="이 달 근무 합계">{sums.map(([name, n]) => <span key={name} className={name === '빈 날' ? 'empty' : undefined}>{name} <b>{n}</b></span>)}</p>
    <div className="shift-grid" onTouchStart={swipeStart} onTouchEnd={swipeEnd}>
      {DAYS.map((d) => <span key={d} className="shift-wd">{d}</span>)}
      {cells.map((d) => { const key = iso(d); const s = mine.get(key); return <button type="button" key={key} className={`shift-cell${d.getMonth() !== month.getMonth() ? ' other' : ''}${d.getDay() === 0 || holidays.has(key) ? ' sun' : ''}`} data-shift={s || ''} data-today={key === iso(new Date()) || undefined} aria-label={`${d.getMonth() + 1}월 ${d.getDate()}일 ${s ? code(s) : '비어 있음'}`} aria-current={key === cursor ? 'date' : undefined} onClick={() => setCursor(key)}><span>{d.getDate()}</span><b>{s ? code(s) : ''}</b></button> })}
    </div>
    <p className="quiet shift-hint"><b>{Number(cursor.slice(5, 7))}월 {Number(cursor.slice(8))}일</b> 근무를 누르세요. 넣으면 다음 날로 넘어가요. 날짜를 눌러 고칠 날을 고를 수 있어요.{mine.get(cursor) && <> <button type="button" className="text-button" onClick={() => put(null)}>이 날 지우기</button></>}{undo.length > 0 && <> <button type="button" className="text-button" onClick={back}>되돌리기</button></>}</p>
    <div className="shift-brush shift-brush-dock" role="group" aria-label="근무 종류">{types.map((t) => <button type="button" key={t.id} data-shift={t.id} disabled={!canEdit} onClick={() => put(t.id)}><b>{t.id === 'off' ? 'OFF' : t.code}</b><small>{t.id === 'off' ? '휴무' : t.start}</small></button>)}</div>
  </div>
}

// 연차·반차: 종류를 고르고 날짜를 눌러 표시. profile.regularWork.leaves에 저장.
export function LeaveMonthEditor({ profile, canEdit, onSave }) {
  const [brush, setBrush] = useState('full')
  const [month, setMonth] = useState(() => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), 1) })
  const touch = useRef(null) // 좌우로 밀어 달 넘기기
  const swipeStart = (e) => { touch.current = { x: e.touches[0].clientX, y: e.touches[0].clientY } }
  const swipeEnd = (e) => { if (!touch.current) return; const dx = e.changedTouches[0].clientX - touch.current.x; const dy = e.changedTouches[0].clientY - touch.current.y; touch.current = null; if (Math.abs(dx) > 55 && Math.abs(dx) > Math.abs(dy) * 1.5) setMonth(new Date(month.getFullYear(), month.getMonth() + (dx < 0 ? 1 : -1), 1)) }
  const leaves = profile.regularWork?.leaves || {}
  const start = addDays(month, -month.getDay())
  const weeks = Math.ceil((month.getDay() + new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate()) / 7)
  const cells = Array.from({ length: weeks * 7 }, (_, i) => addDays(start, i))
  const holidays = holidaysForYear(month.getFullYear())
  const leave = leaveSummary(profile.regularWork, iso(month)) // 보고 있는 달이 속한 기간
  const saveTotal = (value) => { const n = Number(value); if (value !== '' && n >= 0 && n <= 60) onSave({ ...profile.regularWork, leaveTotals: { ...profile.regularWork.leaveTotals, [leave.year]: n } }) }
  const paint = (date) => {
    if (!canEdit) return
    const key = iso(date)
    const next = { ...leaves }
    if (next[key] === brush) delete next[key]; else next[key] = brush
    onSave({ ...profile.regularWork, leaves: next })
  }
  return <div className="work-editor">
    <div className="leave-sum"><div><strong>{leftText(leave) || `${leave.used}일 사용`}</strong>{leave.total !== null && <small>{leave.used}일 사용 (예정 포함)</small>}<small>{String(leave.year).slice(2)}년 8월 ~ {String(leave.year + 1).slice(2)}년 7월</small></div><label>총<input key={leave.year} type="number" inputMode="decimal" step="0.5" min="0" max="60" aria-label="총 연차 일수" defaultValue={leave.total ?? ''} disabled={!canEdit} onChange={(e) => saveTotal(e.target.value)} />일</label></div>
    <div className="shift-brush" role="group" aria-label="휴가 종류">{Object.entries(LEAVES).map(([id, t]) => <button type="button" key={id} data-shift="off" aria-pressed={brush === id} onClick={() => setBrush(id)}><b>{t.code}</b><small>{t.off}</small></button>)}</div>
    <p className="quiet">종류를 고르고 날짜를 누르세요. 같은 날을 다시 누르면 지워져요.</p>
    <MonthHead month={month} onChange={setMonth} />
    <div className="shift-grid" onTouchStart={swipeStart} onTouchEnd={swipeEnd}>
      {DAYS.map((d) => <span key={d} className="shift-wd">{d}</span>)}
      {cells.map((d) => { const key = iso(d); const l = LEAVES[leaves[key]]; return <button type="button" key={key} className={`shift-cell${d.getMonth() !== month.getMonth() ? ' other' : ''}${d.getDay() === 0 || holidays.has(key) ? ' sun' : ''}`} data-shift={l ? 'off' : ''} data-leave={leaves[key] || undefined} data-today={key === iso(new Date()) || undefined} aria-label={`${d.getMonth() + 1}월 ${d.getDate()}일 ${l ? l.label : '비어 있음'}`} onClick={() => paint(d)}><span>{d.getDate()}</span><b>{l ? l.code : ''}</b></button> })}
    </div>
  </div>
}
