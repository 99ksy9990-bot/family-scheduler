import MemberAvatars from '../../components/MemberAvatars'
import { personColor } from '../../data/kinds'
import { useEffect, useState } from 'react'
import { Check, ChevronDown } from 'lucide-react'
import Sheet from '../../components/Sheet'
import { GroupedList, GroupedRow } from '../../components/GroupedList'
import { iso } from '../../../lib/dates'
import { taskRows, toggleTask, renameCategory, skipTask, splitItems } from '../../data/tasks'
import { assignedMemberIds } from '../../../lib/legacyState'
import CharacterAvatar from '../../components/CharacterAvatar'
import TaskForm from './TaskForm'
import { getMe } from '../../data/me'

// 분류 그림: 이름에 들어간 낱말로 고름, 모르는 분류는 기본 그림
const catIcon = (name = '') => /장|쇼핑|마트|구매/.test(name) ? 'cart' : /집|청소|빨래|설거지/.test(name) ? 'home' : /긴급|급|중요/.test(name) ? 'bell' : /학교|숙제|공부|학원/.test(name) ? 'school' : /병원|약국|^약$|치과/.test(name) ? 'hospital' : 'event'
// 2026-11-05 → 11/5(목)
const shortDate = (d) => { if (!d) return ''; const t = new Date(`${d}T00:00:00`); return `${t.getMonth() + 1}/${t.getDate()}(${'일월화수목금토'[t.getDay()]})` }

export default function Tasks({ editCategories, setEditCategories, onAdd, state, updateState, canEdit, today }) {
  const [category, setCategory] = useState('all')
  const [view, setView] = useState(0) // 0 할 일, 1 끝낸 일
  const [month, setMonth] = useState('') // 끝낸 일: '' 최근 7일, 'YYYY-MM' 그 달 전체
  const [selected, setSelected] = useState(null)
  const [editing, setEditing] = useState(null)
  const [undo, setUndo] = useState(null)
  const [celebrating, setCelebrating] = useState(null)
  const [message, setMessage] = useState('')
  const [noteRow, setNoteRow] = useState(null) // 끝낸 일에 한마디 남기기
  const [noteText, setNoteText] = useState('')
  const [buyerId, setBuyerId] = useState(() => { try { return localStorage.getItem('family-scheduler-cart-buyer') || getMe() } catch { return getMe() } }) // 장보기 맡을 사람 (이 폰에 기억)
  const categories = [...new Set([...state.taskCategories, ...state.tasks.map((task) => task.category).filter(Boolean)])]
  const profilesFor = (task) => {
    const ids = assignedMemberIds(task, 'assignees', 'assignee')
    if (ids.includes('family')) return state.profiles.filter((profile) => profile.active !== false).length ? state.profiles.filter((profile) => profile.active !== false) : [{ id: 'family', name: '가족' }]
    return [...new Set(ids)].map((id) => state.profiles.find((profile) => profile.id === id) || { id, name: '가족' })
  }
  const q = '' // 찾기는 위쪽 검색으로 (중복 삭제)
  // 남은 일은 홈 화면 개수와 같은 셈으로 (놓친 반복 할 일 포함)
  const rows = [...taskRows(state.tasks, today, category), ...taskRows(state.tasks, today, category, true).filter((row) => row.done)].filter((row) => !q || [row.title, row.category].join(' ').toLowerCase().includes(q))
  useEffect(() => {
    if (!celebrating) return
    const timer = window.setTimeout(() => setCelebrating(null), 5000)
    return () => window.clearTimeout(timer)
  }, [celebrating])
  useEffect(() => {
    if (!undo?.brief) return
    const timer = window.setTimeout(() => setUndo(null), 6000)
    return () => window.clearTimeout(timer)
  }, [undo])
  const noteOf = (row) => { const t = state.tasks.find((x) => x.id === row.sourceTaskId); return (row.occurrenceDate ? t?.doneNotes?.[row.occurrenceDate] : t?.doneNote) || '' }
  // 완료한 사람: 체크한 사람이 기록돼 있으면 그 사람, 없으면 맡은 사람
  // 끝낸 일도 누가 눌렀는지 대신 맡은 사람 얼굴로 (사용자 2026-11-23)
  const openNote = (row) => { setNoteRow(row); setNoteText(noteOf(row)) }
  const saveNote = (target = noteRow) => {
    const text = noteText.trim(); const noteRow_ = target
    updateState((current) => ({ ...current, tasks: current.tasks.map((t) => t.id !== noteRow_.sourceTaskId ? t : noteRow_.occurrenceDate ? { ...t, doneNotes: { ...(t.doneNotes || {}), [noteRow_.occurrenceDate]: text } } : { ...t, doneNote: text }) }))
    setNoteRow(null)
  }
  const toggle = (row) => {
    if (updateState((current) => ({ ...current, tasks: toggleTask(current.tasks, row, today, getMe()) })) && !row.done) { setCelebrating({ ...row, pop: (row.title.length + new Date(today).getDate()) % 8 }); openNote(row) }
  }
  // 이번만 빼기: 반복은 그대로 두고 그날 것만
  const skip = (row) => {
    const set = (on) => updateState((current) => ({ ...current, tasks: skipTask(current.tasks, row.sourceTaskId, row.occurrenceDate, on) }))
    if (set(true)) setUndo({ brief: true, text: `${shortDate(row.occurrenceDate)} 것만 뺐어요.`, restore: () => set(false) })
  }
  // 장보기 빠르게 넣기: 쉼표로 나눠 여러 개, 고른 어른이 맡음
  const buyers = state.profiles.filter((profile) => profile.active !== false && profile.type !== 'child')
  const buyer = (buyers.find((profile) => profile.id === buyerId) || buyers[0])?.id || 'family'
  const pickBuyer = (id) => { setBuyerId(id); try { localStorage.setItem('family-scheduler-cart-buyer', id) } catch { /* 기억 못 해도 이번엔 적용 */ } }
  const cart = categories.find((name) => catIcon(name) === 'cart')
  const quickAdd = (event) => {
    event.preventDefault()
    const form = event.currentTarget
    const items = splitItems(String(new FormData(form).get('items'))).map((title) => ({ id: crypto.randomUUID(), title, category: cart, assignee: buyer, assignees: [buyer], startDate: iso(today), dueDate: '', time: '', end: '', reminder: 'none', reminders: [], done: false, completedDates: [], skippedDates: [], createdDate: iso(today) }))
    if (!items.length || !updateState((current) => ({ ...current, tasks: [...current.tasks, ...items] }))) return
    form.reset()
    const ids = new Set(items.map((item) => item.id))
    setUndo({ brief: true, text: `${items.length}개 넣었어요.`, restore: () => updateState((current) => ({ ...current, tasks: current.tasks.filter((task) => !ids.has(task.id)) })) })
  }
  const remove = (row) => {
    const source = state.tasks.find((task) => task.id === row.sourceTaskId)
    if (!source) return
    if (updateState((current) => ({ ...current, tasks: current.tasks.filter((task) => task.id !== source.id) }))) setUndo({ text: '할 일을 삭제했어요.', restore: () => updateState((current) => ({ ...current, tasks: [...current.tasks.filter((task) => task.id !== source.id), source] })) })
  }
  const weekAgo = iso(new Date(today.getFullYear(), today.getMonth(), today.getDate() - 7))
  // 끝낸 일 날짜: 시작일 · 완료일 (같은 날이면 '당일 완료')
  const doneDates = (row) => {
    const start = row.occurrenceDate || row.startDate || row.dueDate || ''
    const end = row.occurrenceDate ? state.tasks.find((t) => t.id === row.sourceTaskId)?.doneAt?.[row.occurrenceDate] || '' : row.completedDate || ''
    const md = (d) => d.slice(5).replace('-', '/')
    if (start && end) return start === end ? `${md(start)} · 당일 완료` : `${md(start)} 시작 · ${md(end)} 완료`
    return start ? `${md(start)} 시작` : end ? `${md(end)} 완료` : ''
  }
  const doneOn = (row) => row.occurrenceDate || row.completedDate || ''
  // 두 묶음: 남은 일(날짜 있는 것 먼저, 없는 것 아래), 끝낸 일(7일 안, 오래된 건 검색으로)
  const months = Array.from({ length: 12 }, (_, i) => iso(new Date(today.getFullYear(), today.getMonth() - i, 1)).slice(0, 7)) // 최근 12달
  const groups = [
    ['할 일', rows.filter((row) => !row.done).sort((x, y) => (x.dueDate || '9') .localeCompare(y.dueDate || '9'))],
    ['끝낸 일', rows.filter((row) => row.done && (month ? doneOn(row).startsWith(month) : q || doneOn(row) >= weekAgo)).sort((x, y) => doneOn(y).localeCompare(doneOn(x)))],
  ]
  // 진행 막대는 아래 두 목록 개수와 똑같이 셈
  const doneToday = groups[1][1].length
  const openCount = groups[0][1].length
  const total = openCount + doneToday
  const active = state.profiles.filter((profile) => profile.active !== false)
  // 같은 사람 조합끼리 한 묶음: 혼자 하는 일은 그 사람, 함께 하는 일은 '아빠·엄마' 묶음 하나로 (사용자 요청 2026-12-03)
  const rank = (p) => { const i = active.findIndex((a) => a.id === p.id); return i < 0 ? 99 : i }
  const people = [...groups[0][1].reduce((map, row) => {
    const who = [...profilesFor(row)].sort((a, b) => rank(a) - rank(b))
    const key = who.map((p) => p.id).join('+')
    if (!map.has(key)) map.set(key, [who, []])
    map.get(key)[1].push(row)
    return map
  }, new Map()).values()].sort(([a], [b]) => rank(a[0]) - rank(b[0]) || a.length - b.length)
  const renderRow = (row) => <li className="todo-row" key={row.id}>
        {row.done && profilesFor(row).length > 1 ? <span className="todo-cat todo-who"><MemberAvatars item={{ members: profilesFor(row).map((p) => p.id) }} profiles={state.profiles} /></span> : row.done && profilesFor(row).length === 1 && profilesFor(row)[0].id !== 'family' ? <span className="todo-cat todo-who"><CharacterAvatar profile={profilesFor(row)[0]} size={36} expression="done" /></span> : <img className="todo-cat" src={`/icons/kind/${catIcon(row.category)}.png`} alt="" width={30} height={30} />}
        <label className="round-check"><input type="checkbox" aria-label={`${row.title} 완료`} checked={row.done} disabled={!canEdit} onChange={() => toggle(row)} /><span aria-hidden="true">{row.done && <Check size={16} />}</span></label>
        <button className="todo-body" onClick={() => { setSelected(row); setNoteText(noteOf(row)); setCelebrating(null); setNoteRow(null) }}><strong className={row.done ? 'task-done' : row.dueDate && row.dueDate < iso(today) ? 'task-late' : ''}>{row.title}</strong><small>{row.done ? [doneDates(row), row.category].filter(Boolean).join(' · ') : [[shortDate(row.occurrenceDate || row.startDate || row.dueDate), row.time].filter(Boolean).join(' '), row.category, row.occurrenceDate ? '반복' : ''].filter(Boolean).join(' · ')}</small>{row.done && noteOf(row) && <small className="todo-note">“{noteOf(row)}”</small>}</button>
      </li>
  return <section className="home-tasks" aria-label="할 일 목록">
    {total > 0 && <div className="task-progress"><div className="task-progress-text"><strong>{openCount ? `${total}개 중 ${doneToday}개 끝` : '오늘 할 일 다 끝!'}</strong><span className="task-progress-faces">{active.map((profile) => <CharacterAvatar key={profile.id} profile={profile} size={30} expression={openCount ? 'basic' : 'done'} />)}</span></div><div className="task-progress-bar" aria-hidden="true"><i style={{ width: `${Math.round((doneToday / total) * 100)}%` }} /><img className="progress-buddy" src={`/characters/chiikawa_${openCount ? 'busy' : 'sunny'}.webp`} alt="" style={{ left: `${Math.min(96, Math.max(4, Math.round((doneToday / total) * 100)))}%` }} /></div></div>}
    <div className="task-section-heading"><h2 className="house-section-title visually-hidden">할 일 <small data-testid="task-count">{rows.filter((row) => !row.done).length ? `${rows.filter((row) => !row.done).length}개 남음` : '다 끝냈어요'}</small></h2></div>
    <div className="ui-segments task-view" role="group" aria-label="보기">{groups.map(([title, items], i) => <button key={title} type="button" aria-pressed={view === i} onClick={() => { setView(i); setNoteRow(null) }}>{title} {items.length}</button>)}</div>
    {view === 1 && <div className="task-chips" role="group" aria-label="끝낸 기간">{[['', '최근 7일'], [months[0], '이번 달'], [months[1], '지난달']].map(([m, label]) => <button key={label} type="button" aria-pressed={month === m} onClick={() => setMonth(m)}>{label}</button>)}<label className={`task-chip-more${months.slice(2).includes(month) ? ' on' : ''}`}><select aria-label="끝낸 달 고르기" value={months.slice(2).includes(month) ? month : ''} onChange={(event) => setMonth(event.target.value)}><option value="" disabled>더보기</option>{months.slice(2).map((m) => <option key={m} value={m}>{`${m.slice(0, 4) === months[0].slice(0, 4) ? "" : `${m.slice(2, 4)}년 `}${Number(m.slice(5))}월`}</option>)}</select><ChevronDown size={14} aria-hidden="true" /></label></div>}
    <div className="task-chips"><button aria-pressed={category === 'all'} onClick={() => setCategory('all')}>전체</button>{categories.map((name) => <button key={name} aria-pressed={category === name} onClick={() => setCategory(name)}>{name}</button>)}</div>
    {view === 0 && cart && canEdit && ['all', cart].includes(category) && <form className="quick-add" onSubmit={quickAdd}><img src="/icons/kind/cart.png" alt="" width={26} height={26} /><input name="items" aria-label="장보기 빠르게 넣기" placeholder="우유, 계란, 두부" maxLength={300} autoComplete="off" enterKeyHint="done" />{buyers.length > 1 && <label className="quick-who"><select aria-label="장보기 맡을 사람" value={buyer} onChange={(event) => pickBuyer(event.target.value)}>{buyers.map((profile) => <option key={profile.id} value={profile.id}>{profile.name}</option>)}</select><ChevronDown size={14} aria-hidden="true" /></label>}<button>넣기</button></form>}
    {[groups[view]].map(([title, items]) => <div className="task-group" key={title}>
      {!items.length ? <div className="empty-state">{view === 1 ? '아직 끝낸 일이 없어요.' : '할 일이 없어요.'}{view === 0 && onAdd && <button className="empty-add" onClick={onAdd}>할 일 추가</button>}</div>
        : view === 0 && people.length ? people.map(([who, list]) => { const name = who.length > 2 && who.length === active.length ? '가족 전체' : who.map((p) => p.name).join('·'); return <div key={who.map((p) => p.id).join('+')} className="task-person" style={who.length === 1 ? { '--pc': personColor(who[0]) } : undefined}><h3 className="person-group-head">{who.length === 1 ? <CharacterAvatar profile={who[0]} size={44} expression="basic" /> : <span className="task-group-faces" aria-hidden="true"><MemberAvatars item={{ members: who.map((p) => p.id) }} profiles={state.profiles} /></span>}{name}<small>{list.length}</small></h3><GroupedList label={`${name} 할 일`}>{list.map(renderRow)}</GroupedList></div> })
        : <GroupedList label={title}>{items.map(renderRow)}</GroupedList>}
    </div>)}
<p className="quiet task-hint">반복 할 일은 이달 말까지, 월말에는 2주 뒤까지 보여요.</p>
{editCategories && <Sheet title="분류 편집" onClose={() => setEditCategories(false)}><div className="settings-content">{categories.map((name) => <form key={name} className="category-form" onSubmit={(event) => { event.preventDefault(); const next = String(new FormData(event.currentTarget).get('name')).trim(); if (!next || (next !== name && categories.includes(next))) { setMessage('다른 분류 이름을 입력해 주세요.'); return }; updateState((current) => renameCategory({ ...current, taskCategories: categories }, name, next)); if (category === name) setCategory(next) }}><input name="name" aria-label={`${name} 분류 이름`} defaultValue={name} required /><button disabled={!canEdit}>이름 저장</button><button type="button" disabled={!canEdit || categories.length < 2} onClick={() => { const rest = categories.filter((value) => value !== name); const used = state.tasks.filter((task) => task.category === name).length; if (used && !window.confirm(`'${name}' 할 일 ${used}개는 '${rest[0]}'(으)로 옮겨요. 삭제할까요?`)) return; updateState((current) => ({ ...current, taskCategories: rest, tasks: current.tasks.map((task) => task.category === name ? { ...task, category: rest[0] } : task) })); if (category === name) setCategory('all') }}>삭제</button></form>)}<form className="category-form" onSubmit={(event) => { event.preventDefault(); const value = String(new FormData(event.currentTarget).get('name')).trim(); if (!value || categories.includes(value)) { setMessage('새 분류 이름을 입력해 주세요.'); return }; updateState((current) => ({ ...current, taskCategories: [...categories, value] })); event.currentTarget.reset() }}><input name="name" aria-label="새 분류" required /><button disabled={!canEdit}>분류 추가</button></form></div></Sheet>}
    {selected && <Sheet title={selected.title} onClose={() => setSelected(null)}><div className="settings-content task-detail">
      <p className="task-detail-meta">{[selected.category, selected.done ? `${profilesFor(selected).map((p) => p.name).join('·')} 완료` : selected.dueDate ? shortDate(selected.dueDate) : '날짜 없음', selected.done ? '' : profilesFor(selected).map((p) => p.name).join('·')].filter(Boolean).join(' · ')}</p>
      {selected.done && <form className="note-card" onSubmit={(e) => { e.preventDefault(); saveNote(selected); setSelected(null) }}><label htmlFor="note-detail">한마디</label><textarea id="note-detail" rows={3} maxLength={100} placeholder="예: 다음 달에 다시 갱신" value={noteText} disabled={!canEdit} onChange={(e) => setNoteText(e.target.value)} /><button type="submit" className="primary-button" disabled={!canEdit}>저장</button></form>}
      <GroupedList label="할 일 관리"><GroupedRow title="할 일 수정" className="task-detail-edit" onClick={canEdit ? () => { setEditing(state.tasks.find((task) => task.id === selected.sourceTaskId)); setSelected(null) } : undefined} />{selected.occurrenceDate && !selected.done && <GroupedRow title="이번만 빼기" className="task-detail-edit" onClick={canEdit ? () => { skip(selected); setSelected(null) } : undefined} />}<GroupedRow title={`할 일 삭제${selected.occurrenceDate ? ' (반복 전체)' : ''}`} className="task-detail-delete" onClick={canEdit ? () => { remove(selected); setSelected(null) } : undefined} /></GroupedList>
    </div></Sheet>}
    {celebrating && <div role="status" className="task-celebration">{profilesFor(celebrating).map((profile) => <CharacterAvatar key={profile.id} profile={profile} size={40} expression="done" />)}<img className="friends-pop" src={['/friends/cheer.webp', '/friends/dance.webp', '/friends/stars.webp', '/friends/sing.webp', '/characters/chiikawa_done.webp', '/characters/usagi_sunny.webp', '/characters/siren_sunny.webp', '/characters/knight_done.webp'][celebrating.pop || 0]} alt="" width={48} height={48} />잘했어요! 할 일을 마쳤어요.<button className="celebrate-undo" onClick={() => { updateState((current) => ({ ...current, tasks: toggleTask(current.tasks, celebrating, today) })); setCelebrating(null) }}>되돌리기</button></div>}
    {undo && <div className="undo-toast" role="status">{undo.text}<button onClick={() => { undo.restore(); setUndo(null) }}>되돌리기</button><button aria-label="알림 닫기" onClick={() => setUndo(null)}>닫기</button></div>}
    {noteRow && <form className="note-bar note-card" onSubmit={(e) => { e.preventDefault(); saveNote() }}><label htmlFor="note-quick">한마디 남기기</label><textarea id="note-quick" rows={2} maxLength={100} placeholder="예: 다음 달에 다시 갱신" value={noteText} onChange={(e) => setNoteText(e.target.value)} /><div className="note-actions"><button type="button" onClick={() => setNoteRow(null)}>닫기</button><button type="submit" className="primary-button">저장</button></div></form>}
    {message && <p role="status">{message}</p>}
    {editing && <TaskForm task={editing} state={state} updateState={updateState} today={today} onClose={() => { setEditing(null) }} />}
  </section>
}
