// 비서 정의 + 각 비서 정보 패널
import { $, $$, esc, uid, ymd, hhmm, won, state, ctx, save, toast, defaultSkin } from './core.js';
import { computeAlarms, offsetLabel, DEFAULT_SETTINGS } from './alarms.js';
import { naverLink, geocode, hereNow } from './maps.js';
import { spritePortrait } from './office.js';
import { exerciseOf, autoLine } from './health.js';
import { heartsHTML } from './bond.js';
import { pendingList, pendingHTML, bindPending } from './expense.js';
import { DEV_AGENTS, DEV_PERSONA, isDev, devStatus, devBadge, devMood, devFacts, devBrief, devPanel } from './dev.js';

const S = () => ({ ...DEFAULT_SETTINGS, ...state.data.settings });
const openItems = () => state.data.items.filter((i) => !i.done);
export const isOverdue = (i) => !i.done && i.due && i.due < ymd();
const demoNote = () => (state.mode === 'demo' ? '<span class="pill">데모</span> ' : '');
const changed = () => { save(); ctx.rerenderPanel(); ctx.refresh(); };
// ---------- 피부관리 (소라) ----------
const DOW_K = ['일', '월', '화', '수', '목', '금', '토'];
const SKIN_PARTS = [['am', '🌤️ 아침'], ['noon', '☀️ 점심'], ['pm', '🌙 저녁']];
const skin = () => {
  const s = (state.data.skin ||= defaultSkin());
  if (!Array.isArray(s.noon)) { const d = defaultSkin(); s.noon = d.noon; s.noonTime = d.noonTime; }
  if (s.done?.date !== ymd()) s.done = { date: ymd(), ids: [] };
  return s;
};
function skinToday() {
  const s = skin(), wd = new Date().getDay(), special = (s.weekly || []).filter((w) => w.days.includes(wd)).map((w) => w.name);
  const h = new Date().getHours(), part = h < 11 ? 'am' : h < 17 ? 'noon' : 'pm';
  const all = [...SKIN_PARTS.flatMap(([k]) => (s[k] || []).map((x) => k + ':' + x)), ...special.map((x) => 'sp:' + x)];
  const left = all.filter((k) => !s.done.ids.includes(k));
  const nextK = left.find((k) => k.startsWith(part + ':')) || left[0];
  return { total: all.length, left: left.length, special, next: nextK ? nextK.slice(nextK.indexOf(':') + 1) : '' };
}
// 순서·글자를 고칠 수 있는 목록 (▲▼로 순서, 칸에서 바로 글자 수정)
function editRows(key, names) {
  return `<div class="ed-list">${names.map((x, i) => `<div class="ed-row">
      <input class="field" data-ed="${key}:${i}" value="${esc(x)}" aria-label="${i + 1}번째 항목" />
      <button class="btn btn-small btn-ghost" data-up="${key}:${i}" ${i ? '' : 'disabled'} aria-label="위로">▲</button>
      <button class="btn btn-small btn-ghost" data-dn="${key}:${i}" ${i < names.length - 1 ? '' : 'disabled'} aria-label="아래로">▼</button>
      <button class="btn btn-small btn-ghost" data-x="${key}:${i}" aria-label="빼기">✕</button></div>`).join('')}
    <div class="inline"><input class="field grow" data-add-in="${key}" placeholder="항목 추가" /><button class="btn btn-small" data-add="${key}">추가</button></div></div>`;
}
// key → { arr, get(i)=이름, set(i,이름), make(이름), rename(옛, 새) }
function editTarget(key) {
  const r = state.data.routines, s = skin();
  if (key === 'rt') return { arr: r.list, get: (i) => r.list[i], set: (i, v) => { r.list[i] = v; }, make: (v) => v,
    rename: (o, n) => { r.checked = r.checked.map((x) => (x === o ? n : x)); const al = r.alarms || {}; if (al[o]) { al[n] = al[o]; delete al[o]; } } };
  if (key === 'wk') return { arr: (s.weekly ||= []), get: (i) => s.weekly[i].name, set: (i, v) => { s.weekly[i].name = v; }, make: (v) => ({ name: v, days: [new Date().getDay()] }),
    rename: (o, n) => { s.done.ids = s.done.ids.map((x) => (x === 'sp:' + o ? 'sp:' + n : x)); } };
  const arr = (s[key] ||= []);
  return { arr, get: (i) => arr[i], set: (i, v) => { arr[i] = v; }, make: (v) => v,
    rename: (o, n) => { s.done.ids = s.done.ids.map((x) => (x === key + ':' + o ? key + ':' + n : x)); } };
}
// ---------- 입력한 항목 고치기 (✏️ → 그 자리에서 칸으로 바뀜 → 저장/취소) ----------
// 종류(kind)마다 칸 정의: { k: 키, label, type: text|number|date|textarea|select, options, required, min, max, get(항목), set(값) }
export const MONEY_CATS = ['식비', '교통', '쇼핑', '생활', '고정지출', '기타'];
const dayField = (k, label) => ({ k, label, type: 'date', get: (v) => (v[k] ? '2000-' + v[k] : ''), set: (x) => (x ? x.slice(5) : '') });
const FIELDS = {
  ex: [{ k: 'date', label: '날짜', type: 'date', required: true }, { k: 'amount', label: '금액', type: 'number', required: true }, { k: 'cat', label: '분류', type: 'select', options: MONEY_CATS }, { k: 'memo', label: '메모' }],
  fx: [{ k: 'name', label: '이름', required: true }, { k: 'day', label: '납부일', type: 'number', min: 1, max: 31, required: true }, { k: 'amount', label: '금액', type: 'number', min: 0 }],
  sh: [{ k: 'text', label: '살 것', required: true, wide: true }],
  ct: [{ k: 'name', label: '이름', required: true }, { k: 'relation', label: '관계' }, dayField('birthday', '생일 (연도는 무시)'), dayField('anniversary', '기념일 (연도는 무시)'), { k: 'memo', label: '메모', wide: true }],
  nt: [{ k: 'text', label: '메모', type: 'textarea', required: true, wide: true }],
  mn: [{ k: 'title', label: '회의 이름', required: true, wide: true }, { k: 'text', label: '회의록', type: 'textarea', wide: true }],
  pj: [{ k: 'name', label: '이름', required: true }, { k: 'due', label: '마감', type: 'date', set: (x) => x || null }],
  pp: [{ k: 'name', label: '준비물', required: true, wide: true }],
  it: [{ k: 'title', label: '제목', required: true, wide: true }, { k: 'type', label: '종류', type: 'select', options: [['todo', '할 일'], ['review', '확인 필요']] }, { k: 'priority', label: '중요도', type: 'select', options: [['high', '중요'], ['normal', '보통'], ['low', '낮음']] },
    { k: 'due', label: '마감', type: 'date', set: (x) => x || null }, { k: 'note', label: '메모', wide: true }],
};
FIELDS.tk = FIELDS.it;   // 서연 창에서 고칠 때 (체크리스트 쪽과 동시에 열리지 않도록 이름만 다름)
let editKey = '', editDraft = {};
export const resetEdit = () => { editKey = ''; editDraft = {}; };
export const editBtn = (kind, id) => `<button class="btn btn-small btn-ghost ed-btn" data-edit="${kind}:${esc(String(id))}" aria-label="수정" title="수정">✏️</button>`;
// 고치는 중이면 입력 칸, 아니면 원래 줄
export function editable(kind, id, v, row) {
  if (editKey !== `${kind}:${id}`) return row;
  return `<li class="col ed-form" data-ed-form="${kind}"><div class="ed-grid">${FIELDS[kind].map((f) => {
    const val = String(editDraft[f.k] ?? (f.get ? f.get(v) : v[f.k]) ?? '');
    const at = `class="field" data-k="${f.k}" aria-label="${f.label}"`;
    const input = f.type === 'textarea' ? `<textarea ${at} rows="4">${esc(val)}</textarea>`
      : f.type === 'select' ? `<select ${at}>${f.options.map((o) => { const [x, t] = Array.isArray(o) ? o : [o, o]; return `<option value="${esc(x)}"${x === val ? ' selected' : ''}>${esc(t)}</option>`; }).join('')}</select>`
      : `<input ${at} type="${f.type || 'text'}" value="${esc(val)}" />`;
    return `<label${f.wide ? ' class="wide"' : ''}>${f.label}${input}</label>`;
  }).join('')}</div><div class="inline end"><button class="btn btn-small btn-ghost" data-ed-no>취소</button><button class="btn btn-small btn-primary" data-ed-ok>저장</button></div></li>`;
}
// find(id) → 항목. commit(항목, 새 값, id)을 주지 않으면 항목에 그대로 덮어씀. redraw: 다시 그리기, done: 저장까지
export function bindEdit(el, kind, find, { commit = (o, v) => { Object.assign(o, v); }, redraw = () => ctx.rerenderPanel(), done = changed } = {}) {
  $$(`[data-edit^="${kind}:"]`, el).forEach((b) => b.onclick = (e) => {
    e.stopPropagation(); editKey = b.dataset.edit; editDraft = {}; redraw();
    $(`[data-ed-form="${kind}"] .field`, el)?.focus();
  });
  const form = $(`[data-ed-form="${kind}"]`, el); if (!form) return;
  const id = editKey.slice(kind.length + 1), inputs = $$('[data-k]', form);
  inputs.forEach((i) => { i.oninput = () => { editDraft[i.dataset.k] = i.value; }; });   // 화면이 다시 그려져도 쓰던 내용 유지
  const submit = () => {
    const out = {};
    for (const f of FIELDS[kind]) {
      let v = inputs.find((i) => i.dataset.k === f.k).value.trim();
      if (f.required && !v) return toast(`'${f.label}' 칸을 채워 주세요`);
      if (f.type === 'number') {
        v = Number(v || 0);
        if (!Number.isFinite(v) || (f.required && !v) || v < (f.min ?? -Infinity) || v > (f.max ?? Infinity)) return toast(f.max ? `'${f.label}' 칸은 ${f.min}~${f.max} 사이로 넣어 주세요` : `'${f.label}' 칸을 확인해 주세요`);
      }
      out[f.k] = f.set ? f.set(v) : v;
    }
    const o = find(id);
    if (o && commit(o, out, id) === false) return;   // 겹치는 이름 등으로 저장하지 않음
    resetEdit(); done(); toast('고쳤어요');
  };
  $('[data-ed-ok]', form).onclick = submit;
  $('[data-ed-no]', form).onclick = () => { resetEdit(); redraw(); };
  form.onkeydown = (e) => { if (e.key === 'Enter' && !e.isComposing && e.target.tagName === 'INPUT') { e.preventDefault(); submit(); } };
}
// 다시 그려도 펼친 편집 칸은 열린 채로 둠
const openKeep = new Set();
let askAlarm = '';   // 알림 등록을 물어볼 루틴 이름
function keepOpen(el) {
  $$('details[data-keep]', el).forEach((d) => {
    d.open = openKeep.has(d.dataset.keep);
    d.ontoggle = () => { d.open ? openKeep.add(d.dataset.keep) : openKeep.delete(d.dataset.keep); };
  });
}
function bindEditRows(el) {
  const at = (b, attr) => { const [k, i] = b.dataset[attr].split(':'); return [editTarget(k), +i]; };
  $$('[data-ed]', el).forEach((inp) => inp.onchange = () => {
    const [t, i] = at(inp, 'ed'), v = inp.value.trim(), o = t.get(i);
    if (!v || v === o) { inp.value = o; return; }
    if (t.arr.some((_, j) => j !== i && t.get(j) === v)) { toast('같은 이름이 이미 있어요'); inp.value = o; return; }
    t.set(i, v); t.rename(o, v); changed();
  });
  const move = (attr, d) => $$(`[data-${attr}]`, el).forEach((b) => b.onclick = () => {
    const [t, i] = at(b, attr), j = i + d; if (j < 0 || j >= t.arr.length) return;
    [t.arr[i], t.arr[j]] = [t.arr[j], t.arr[i]]; changed();
  });
  move('up', -1); move('dn', 1);
  $$('[data-x]', el).forEach((b) => b.onclick = () => { const [t, i] = at(b, 'x'); t.arr.splice(i, 1); changed(); });
  $$('[data-add]', el).forEach((b) => b.onclick = () => {
    const k = b.dataset.add, t = editTarget(k), v = $(`[data-add-in="${k}"]`, el).value.trim();
    if (v && !t.arr.some((_, j) => t.get(j) === v)) { t.arr.push(t.make(v)); changed(); }
  });
}


// 직원 23명 (부서별). lead=팀장(본인 일 + 팀원 관리). color=UI 포인트색, body=예비 그림색, look=도트 사람 외형(머리 모양·색, 옷 색)
export const DEPTS = [
  { id: 'exec', name: '비서실' }, { id: 'work', name: '업무팀' }, { id: 'admin', name: '총무팀' }, { id: 'dev', name: '개발팀' },
  { id: 'care', name: '복지팀' }, { id: 'ext', name: '개인팀' },
];
export const AGENTS = [
  { id: 'chief', dept: 'exec', name: '은서', short: '비서실장', role: '비서실장', emoji: '👔', color: '#2f3a4f', body: '#8e9bb5', look: { hair: 'long', hc: '#3b2a22', shirt: '#f4f1ea' } },
  { id: 'mail', dept: 'exec', name: '하나', short: '메일', role: '메일 비서', emoji: '✉️', color: '#c8574d', body: '#f2958a', look: { hair: 'long', hc: '#3b2a22', shirt: '#f4f1ea' } },
  { id: 'calendar', dept: 'exec', name: '루나', short: '일정', role: '일정 비서', emoji: '📅', color: '#4a6fc4', body: '#8cb3f0', look: { hair: 'bun', hc: '#e9e2cf', shirt: '#2c3e6b' } },
  { id: 'alerts', dept: 'exec', name: '다은', short: '알림', role: '알림 담당', emoji: '🔔', color: '#d0763c', body: '#f3b98b', look: { hair: 'bob', hc: '#6b4a33', shirt: '#7fd6bf' } },
  { id: 'assist', dept: 'exec', name: '이슬', short: '수행', role: '수행 비서 · 오늘 한눈에', emoji: '🌸', color: '#b5577a', body: '#f2a7c3', look: { hair: 'wavy', hc: '#3b2a22', shirt: '#f6e3ea' } },
  { id: 'tasks', dept: 'work', lead: true, name: '서연', short: '할 일', role: '업무팀장 · 할 일 담당', emoji: '✅', color: '#3a8a5c', body: '#86cf9a', look: { hair: 'long', hc: '#7a4b2a', shirt: '#8d9096' } },
  { id: 'project', dept: 'work', name: '유정', short: '프로젝트', role: '프로젝트 매니저', emoji: '📂', color: '#6a5acd', body: '#ae9bf0', look: { hair: 'wavy', hc: '#6b3f26', shirt: '#f3b9b4' } },
  { id: 'minutes', dept: 'work', name: '채원', short: '회의록', role: '회의록 담당', emoji: '🗒️', color: '#2f7f8f', body: '#7cc5cf', look: { hair: 'pony', hc: '#2b2320', shirt: '#cfe3e6' } },
  { id: 'commute', dept: 'work', name: '가영', short: '근태', role: '근태 담당', emoji: '🕘', color: '#3c8c8c', body: '#68c9c3', look: { hair: 'short', hc: '#1f1f26', shirt: '#c9b48e' } },
  { id: 'route', dept: 'work', name: '수아', short: '출근길', role: '출근길 담당', emoji: '🌤️', color: '#3f88c5', body: '#9cc8ea', look: { hair: 'bob', hc: '#2b2320', shirt: '#9cc8ea' } },
  { id: 'money', dept: 'admin', lead: true, name: '지원', short: '지출', role: '총무팀장 · 지출 관리', emoji: '💰', color: '#b8862b', body: '#f5c65a', look: { hair: 'wavybob', hc: '#1f1f26', shirt: '#2b2b30' } },
  { id: 'bills', dept: 'admin', name: '민지', short: '납부', role: '납부 담당', emoji: '💳', color: '#9c4f7c', body: '#d99cc0', look: { hair: 'long', hc: '#4a3528', shirt: '#e8d9e3' } },
  { id: 'shopping', dept: 'admin', name: '예린', short: '구매', role: '구매 담당', emoji: '🛒', color: '#c0603a', body: '#f0a586', look: { hair: 'pony', hc: '#8a5a3c', shirt: '#f6e0b5' } },
  { id: 'routine', dept: 'care', lead: true, name: '소라', short: '루틴', role: '복지팀장 · 루틴 매니저', emoji: '🌿', color: '#5d9b4a', body: '#f6a96b', look: { hair: 'pony', hc: '#d9b06a', shirt: '#b9bcc2' } },
  { id: 'fitness', dept: 'care', name: '하린', short: '운동', role: '운동 코치', emoji: '🏃', color: '#d04a4a', body: '#f08a8a', look: { hair: 'wavy', hc: '#2b2320', shirt: '#efe6d6' } },
  { id: 'study', dept: 'care', name: '지아', short: '학습', role: '학습 코치', emoji: '📚', color: '#4b6cb7', body: '#a7b9e6', look: { hair: 'bob', hc: '#5a3a28', shirt: '#e8e1d0' } },
  { id: 'notes', dept: 'ext', lead: true, name: '리나', short: '기록', role: '개인팀장 · 기록 담당', emoji: '📝', color: '#8d5fa8', body: '#d39be0', look: { hair: 'wavy', hc: '#7a4a2e', shirt: '#c9b3e0' } },
  { id: 'contacts', dept: 'ext', name: '나연', short: '대외협력', role: '대외협력 담당', emoji: '🤝', color: '#b0567a', body: '#e7a1bb', look: { hair: 'bun', hc: '#4a3528', shirt: '#7a2f4c' } },
  ...DEV_AGENTS,
];
export const agentById = (id) => AGENTS.find((a) => a.id === id);

// ================= 대화창 대사 =================
// 비서마다 성격이 있는 인사(시간대별) + 실제 데이터로 만든 현황 + 무작위 잡담/팁.
// 오늘 처음 부를 때만 자기소개를 하고, 다음부터는 바로 본론.
const pickOne = (a) => a[Math.floor(Math.random() * a.length)];
const cut = (t, n = 18) => (t.length > n ? t.slice(0, n) + '…' : t);
const PERSONA = {
  chief: {
    intro: ['비서실장 {name}입니다. 오늘 하루도 잘 부탁드려요.', '{name}입니다. 팀 전체 상황은 제가 정리해 드릴게요.'],
    time: { morning: ['아침 브리핑 준비됐어요. 회의실에서 뵐까요?'], lunch: ['오전 업무는 순조로웠어요. 점심 맛있게 드세요.'], afternoon: ['오후에도 팀원들이 잘 움직이고 있어요.'], evening: ['오늘 하루 정리는 제가 할게요. 수고 많으셨어요.'], night: ['늦은 시간이에요. 내일 아침에 다시 브리핑할게요.'], weekend: ['주말이니 팀원들도 쉬엄쉬엄 하고 있어요.'] },
    chat: ['팀원 누구든 눌러서 바로 물어보셔도 돼요.', '급한 일은 빨간 표시로 먼저 보여 드려요.', '아침 브리핑은 제 방에서 언제든 다시 열 수 있어요.', '좋은 팀은 좋은 루틴에서 나와요.'],
  },
  assist: {
    intro: ['수행 비서 {name}예요. 오늘 하루를 한눈에 챙겨 드릴게요.', '{name}입니다. 사장님 옆에서 하루를 같이 챙길게요.'],
    time: { morning: ['오늘 하루 한눈에 정리해 뒀어요.', '좋은 아침이에요! 오늘 꼭 챙길 것부터 볼까요?'], lunch: ['오후에 챙길 것도 미리 봐 뒀어요.'], afternoon: ['남은 일정이랑 할 일, 제가 같이 볼게요.'], evening: ['오늘 마무리할 것만 남았어요.'], night: ['내일 아침에 다시 정리해 드릴게요. 푹 쉬세요.'] },
    chat: ['바쁠 땐 저한테 먼저 오세요. 오늘 챙길 것만 골라 드려요.', '일정·할 일·알림을 한 화면에 모아 두는 게 제 일이에요.', '다른 담당한테 바로 가고 싶으면 제 화면에서 눌러 주세요.', '오늘 하루는 짧게, 중요한 것만!'],
  },
  alerts: {
    intro: ['알림 담당 {name}이에요.', '{name}예요. 울려야 할 때 꼭 울려 드릴게요.'],
    time: { morning: ['오늘 울릴 알림들, 미리 점검해 뒀어요.'], lunch: ['오후 알림도 대기 중이에요.'], afternoon: ['다음 알림까지 차분히 기다리는 중이에요.'], evening: ['퇴근 전 정리 알림도 잊지 않았어요.'], night: ['오늘 알림은 거의 끝났어요.'], weekend: ['주말 알림은 꼭 필요한 것만 울릴게요.'] },
    chat: ['일정마다 1시간 전·10분 전·정각 중에 골라 켤 수 있어요.', '폰 푸시를 켜 두면 앱을 닫아도 알려 드려요.', '알림이 너무 많으면 말씀하세요. 줄여 드릴게요.', '중요한 알림일수록 담당 직원이 직접 찾아가요.'],
  },
  minutes: {
    intro: ['회의록 담당 {name}입니다.', '{name}이에요. 회의 내용은 제가 받아 적어요.'],
    time: { morning: ['오늘 회의, 안건부터 적어 둘까요?'], lunch: ['오전 회의 내용 정리해 뒀어요.'], afternoon: ['회의 끝나면 바로 저한테 와 주세요.'], evening: ['오늘 회의에서 나온 할 일, 빠진 거 없죠?'], night: ['회의록은 내일 다시 보면 더 잘 보여요.'], weekend: ['주말엔 회의 없는 게 최고죠.'] },
    chat: ['회의록에서 "-"로 시작하는 줄은 할 일로 보낼 수 있어요.', '결정 사항과 할 일만 적어도 충분해요.', '회의 끝나고 5분 안에 정리하는 게 비결이에요.', '누가 언제까지 할지 같이 적어 두면 좋아요.'],
  },
  route: {
    intro: ['출근길 담당 {name}이에요!', '{name}입니다. 날씨랑 길은 제가 볼게요.'],
    time: { morning: ['출근길 날씨부터 확인해 볼까요?', '준비물 하나씩 체크해요!'], lunch: ['오후에 비 소식 있으면 알려 드릴게요.'], afternoon: ['퇴근길도 미리 챙겨 둘게요.'], evening: ['퇴근길 조심히 가세요!'], night: ['내일 아침 준비물 미리 챙겨 두면 편해요.'], weekend: ['주말 나들이 날씨도 봐 드릴 수 있어요.'] },
    chat: ['집·회사 주소를 넣어 두면 길 안내 버튼이 생겨요.', '강수확률 50% 넘으면 우산 챙기라고 말씀드려요.', '준비물 목록은 매일 아침 새로 시작해요.', '출근 10분 일찍 나서면 하루가 여유로워요.'],
  },
  bills: {
    intro: ['납부 담당 {name}입니다.', '{name}예요. 내야 할 돈은 날짜 맞춰 챙겨요.'],
    time: { morning: ['오늘 납부할 게 있는지 먼저 볼게요.'], lunch: ['이번 주 납부 일정 확인해 뒀어요.'], afternoon: ['자동이체 안 되는 건 따로 알려 드릴게요.'], evening: ['내일 납부 예정도 미리 볼까요?'], night: ['연체만 없으면 오늘도 성공이에요.'], weekend: ['주말엔 은행 마감이 빨라요. 미리미리!'] },
    chat: ['고정지출은 납부일 오전 9시에 알려 드려요.', '말일보다 큰 날짜는 그달 말일로 계산해요.', '월세·통신비·구독료를 다 적어 두면 편해요.', '안 쓰는 구독은 과감히 정리해요.'],
  },
  shopping: {
    intro: ['구매 담당 {name}이에요.', '{name}입니다. 살 것 목록은 저한테 맡기세요.'],
    time: { morning: ['떨어진 생필품 있으면 바로 적어 두세요.'], lunch: ['점심 먹고 장볼 거리 생각나면 알려 주세요.'], afternoon: ['퇴근길에 살 것 정리해 둘게요.'], evening: ['장보러 가기 전에 목록 한번 볼까요?'], night: ['늦은 밤 쇼핑은 장바구니에만!'], weekend: ['주말 장보기 목록 준비됐어요.'] },
    chat: ['목록대로만 사면 충동구매가 확 줄어요.', '산 건 체크해서 지워 주세요.', '자주 사는 건 미리 넉넉히 적어 두세요.', '할인할 때 생필품을 사 두면 이득이에요.'],
  },
  fitness: {
    intro: ['운동 코치 {name}입니다! 같이 움직여요!', '{name}이에요! 오늘 몸 좀 풀어 볼까요?'],
    time: { morning: ['아침 스트레칭 5분이면 하루가 달라져요!'], lunch: ['점심 먹고 10분 산책 어때요?'], afternoon: ['한 시간에 한 번은 일어나서 움직여요!'], evening: ['퇴근하고 가볍게 운동 한 판?'], night: ['오늘 못 했으면 내일 아침에 해요. 괜찮아요!'], weekend: ['주말엔 평소보다 조금 더 길게!'] },
    chat: ['+10분 버튼으로 운동 시간을 쉽게 기록해요.', '일주일 150분이 목표예요!', '계단 오르기도 훌륭한 운동이에요.', '무리하지 말고 꾸준히가 제일이에요.'],
  },
  study: {
    intro: ['학습 코치 {name}예요.', '{name}입니다. 배움은 매일 조금씩!'],
    time: { morning: ['출근길에 10분 읽기 어때요?'], lunch: ['점심시간 15분, 한 챕터 읽기 딱 좋아요.'], afternoon: ['오늘 배운 것 하나만 메모해 둬요.'], evening: ['자기 전 30분 공부, 오늘도 해 볼까요?'], night: ['졸리면 무리하지 말고 내일 이어서 해요.'], weekend: ['주말엔 미뤄 둔 강의 하나 끝내 봐요.'] },
    chat: ['공부·독서 시간은 +10분 버튼으로 기록해요.', '매일 20분이 한 달이면 10시간이에요.', '배운 건 바로 설명해 보면 오래가요.', '책은 한 권을 끝까지 읽는 게 중요해요.'],
  },
  contacts: {
    intro: ['대외협력 담당 {name}입니다.', '{name}이에요. 소중한 사람들은 제가 챙겨요.'],
    time: { morning: ['오늘 생일인 분이 있는지 확인했어요.'], lunch: ['점심 약속 잡을 사람 떠오르세요?'], afternoon: ['오랜만에 연락해 볼 사람 있으세요?'], evening: ['내일 챙길 기념일도 미리 볼게요.'], night: ['안부 문자는 내일 아침에 보내도 좋아요.'], weekend: ['주말엔 가족·친구에게 안부 전해 봐요.'] },
    chat: ['생일·기념일 당일 아침과 전날 저녁에 알려 드려요.', '관계와 메모를 적어 두면 대화가 쉬워져요.', '짧은 안부 한 줄이 관계를 지켜요.', '선물 아이디어는 메모에 적어 두세요.'],
  },
  mail: {
    intro: ['안녕하세요, 메일 담당 {name}예요.', '메일함 지킴이 {name}입니다.'],
    time: { morning: ['좋은 아침이에요. 밤사이 온 메일부터 볼까요?', '아침 메일 정리 시간이에요!'], lunch: ['점심 전에 급한 메일만 훑어볼게요.'], afternoon: ['오후 메일도 꼼꼼히 보고 있어요.'], evening: ['퇴근 전에 답장할 건 없는지 볼까요?'], night: ['늦었어요. 메일은 내일 아침에 봐도 괜찮아요.'], weekend: ['주말이에요. 업무 메일은 잠시 쉬어도 돼요.'] },
    chat: ['광고 메일은 제가 걸러서 보고 있어요.', '중요한 메일은 체크리스트로 보내 두면 안 잊어버려요.', '답장은 짧고 빠르게! 그게 제 신조예요.', '메일함이 깨끗하면 마음도 가벼워요.'],
  },
  calendar: {
    intro: ['일정 담당 {name}예요. 시간은 제가 챙길게요.', '{name}입니다. 오늘 하루 시간표를 맡고 있어요.'],
    time: { morning: ['오늘 하루 흐름을 미리 그려 볼까요?'], lunch: ['점심시간이에요. 오후 일정 전에 잠깐 쉬세요.'], afternoon: ['오후 일정, 늦지 않게 알려 드릴게요.'], evening: ['내일 일정도 미리 확인해 두면 편해요.'], night: ['오늘 일정은 다 끝났어요. 푹 쉬세요.'], weekend: ['주말 약속도 잊지 않게 챙겨 둘게요.'] },
    chat: ['일정 1시간 전, 10분 전, 정각에 알려 드려요.', '일정 사이에 10분씩 여유를 두면 덜 지쳐요.', '알림 시점은 일정마다 바꿀 수 있어요.', '시간 약속은 신뢰의 시작이죠.'],
  },
  commute: {
    intro: ['출퇴근 담당 {name}입니다!', '{name}예요! 출근부터 퇴근까지 함께해요.'],
    time: { morning: ['출근길 조심하세요! 준비물은 다 챙기셨죠?', '오늘도 힘차게 출발해 봐요!'], lunch: ['점심 맛있게 드세요! 오후도 파이팅!'], afternoon: ['조금만 더 힘내면 퇴근이에요!'], evening: ['퇴근 시간이 다가와요. 오늘도 수고 많으셨어요!'], night: ['너무 늦게까지 일하지 마세요.'], weekend: ['주말이니까 출근 걱정은 접어 두세요!'] },
    chat: ['비 소식이 있으면 우산 챙기라고 말씀드릴게요.', '집·회사 주소를 넣어 두면 길 안내도 해 드려요.', '출근 버튼만 누르면 근무시간은 제가 계산해요.', '퇴근 30분 전에 정리 알림 보내 드릴게요.'],
  },
  tasks: {
    intro: ['할 일 담당 {name}이에요.', '{name}입니다. 해야 할 일은 저한테 맡겨 주세요.'],
    time: { morning: ['오늘 할 일, 중요한 것부터 하나씩 해치워요!'], lunch: ['오전에 꽤 많이 하셨어요. 잠깐 쉬어 가요.'], afternoon: ['오후 집중 시간! 하나만 더 끝내 볼까요?'], evening: ['못 끝낸 일은 내일로 넘겨도 괜찮아요.'], night: ['오늘 목록은 내일의 내가 처리할 거예요.'], weekend: ['주말엔 미뤄 둔 작은 일 하나만 해도 충분해요.'] },
    chat: ['완료 체크할 때마다 제가 박수 쳐 드려요.', '큰 일은 잘게 쪼개면 시작이 쉬워져요.', '마감이 있는 일은 마감일을 꼭 적어 주세요.', '확인만 하면 되는 일은 "확인해 줄 일"로 나눠 두세요.'],
  },
  project: {
    intro: ['프로젝트 담당 {name}입니다.', '{name}예요. 큰 그림은 제가 볼게요.'],
    time: { morning: ['오늘 프로젝트에서 딱 하나만 전진해 봐요.'], lunch: ['점심 먹고 진행률 한 칸 올려 볼까요?'], afternoon: ['오후엔 막힌 부분 하나를 풀어 봐요.'], evening: ['내일 할 다음 행동만 적어 두고 퇴근해요.'], night: ['프로젝트도 쉬어야 잘 굴러가요.'], weekend: ['주말엔 아이디어만 메모해 둬도 충분해요.'] },
    chat: ['다음 행동을 적어 두면 바로 체크리스트로 보낼 수 있어요.', '진행률은 10%씩만 올려도 충분해요.', '마감 3일 전부터 배지로 알려 드려요.', '완벽보다 완성이 먼저예요.'],
  },
  money: {
    intro: ['살림 담당 {name}이에요.', '{name}입니다. 지갑은 제가 지켜요.'],
    time: { morning: ['오늘 쓸 돈, 미리 정해 두면 덜 쓰게 돼요.'], lunch: ['점심값도 기록해 두면 한 달이 보여요.'], afternoon: ['오후 커피는… 오늘 몇 잔째예요?'], evening: ['오늘 지출, 잊기 전에 적어 둘까요?'], night: ['늦은 밤 쇼핑은 장바구니에만 담아 둬요.'], weekend: ['주말엔 지출이 늘기 쉬워요. 조심조심!'] },
    chat: ['고정지출은 납부일 아침에 알려 드려요.', '장보기 목록을 만들면 충동구매가 줄어요.', '작은 지출이 모여 큰돈이 돼요.', '이번 달 목표 지출을 정해 보는 건 어때요?'],
  },
  routine: {
    intro: ['건강 담당 {name}! 오늘도 힘내요!', '{name}예요! 몸과 마음은 제가 챙길게요!'],
    time: { morning: ['물 한 잔으로 하루를 시작해요!', '아침 스트레칭 어때요? 기분이 달라져요!'], lunch: ['점심 먹고 10분만 걸어 볼까요?'], afternoon: ['어깨 한번 쭉 펴요! 자세가 중요해요!'], evening: ['오늘 운동은 하셨어요? 10분이라도 좋아요!'], night: ['잘 자는 것도 건강 루틴이에요. 굿나잇!'], weekend: ['주말엔 몸을 조금 더 움직여 봐요!'] },
    chat: ['운동·공부 시간은 +10분 버튼으로 쉽게 기록해요.', '루틴은 매일 아침 새로 시작돼요.', '한 시간마다 일어나서 기지개 켜요!', '꾸준함이 최고의 비법이에요!'],
  },
  notes: {
    intro: ['기록 담당 {name}입니다.', '{name}예요. 생각은 흘러가기 전에 붙잡아요.'],
    time: { morning: ['오늘 떠오르는 생각, 저한테 먼저 들려주세요.'], lunch: ['점심 대화에서 좋은 아이디어 나왔어요?'], afternoon: ['회의 내용은 끝나자마자 적어 두면 좋아요.'], evening: ['오늘 하루를 세 줄로 남겨 볼까요?'], night: ['잠들기 전 떠오른 생각도 놓치지 마세요.'], weekend: ['주말의 생각이 월요일을 바꾸기도 해요.'] },
    chat: ['메모를 할 일로 바로 바꿀 수 있어요.', '짧게라도 적어 두면 나중에 큰 도움이 돼요.', '기록은 미래의 나에게 보내는 편지예요.', '좋은 아이디어는 샤워할 때 온다더라고요.'],
  },
};
Object.assign(PERSONA, DEV_PERSONA);
function timeSlot() {
  const d = new Date(), h = d.getHours();
  if (d.getDay() === 0 || d.getDay() === 6) return Math.random() < 0.6 ? 'weekend' : h < 11 ? 'morning' : h < 18 ? 'afternoon' : 'evening';
  return h < 6 ? 'night' : h < 11 ? 'morning' : h < 14 ? 'lunch' : h < 18 ? 'afternoon' : h < 22 ? 'evening' : 'night';
}
// 실제 데이터로 만든 현황 대사 (1~2줄)
const FACTS = {
  mail: () => {
    const m = state.mails;
    if (!m.length) return [pickOne(['안 읽은 메일이 없어요. 메일함이 반짝반짝해요!', '새 메일 없음! 오늘은 조용하네요.'])];
    const top = m[0];
    return [`안 읽은 메일이 ${m.length}통 있어요.`, `제일 최근 건 ${cut(top.from || '누군가', 10)}님이 보낸 '${cut(top.subject || '제목 없음')}'이에요.`];
  },
  calendar: () => {
    const up = upcoming(), all = state.events;
    if (!all.length) return ['오늘은 잡힌 일정이 없어요. 하고 싶은 일에 집중해 봐요.'];
    if (!up.length) return [`오늘 일정 ${all.length}건이 모두 끝났어요. 수고하셨어요!`];
    const n = up[0], m = Math.round((n.start - Date.now()) / 60000);
    const when = m <= 0 ? '지금 진행 중이에요' : m < 60 ? `${m}분 뒤에 시작해요` : `${hhmm(n.start)}에 시작해요`;
    return [`다음 일정은 '${cut(n.title)}', ${when}.`, ...(up.length > 1 ? [`그 뒤로도 ${up.length - 1}건이 더 있어요.`] : [])];
  },
  commute: () => {
    const l = todayLog(), s = S();
    if (l.out) return [`오늘은 ${hhmm(l.in)}에 출근해서 ${hhmm(l.out)}에 퇴근하셨어요.`];
    if (l.in) {
      const [eh, em] = s.workEnd.split(':').map(Number); const end = new Date(); end.setHours(eh, em, 0, 0);
      const left = Math.round((end - Date.now()) / 60000);
      return [`${hhmm(l.in)}에 출근하셨어요.`, left > 0 ? `퇴근까지 ${Math.floor(left / 60)}시간 ${left % 60}분 남았어요.` : '퇴근 시간이 지났어요! 퇴근 버튼 잊지 마세요.'];
    }
    if (!s.workdays.includes(new Date().getDay())) return [pickOne(['오늘은 쉬는 날이에요. 출퇴근 기록도 쉬어 가요!', '근무일이 아니에요. 푹 쉬고 재충전해요!'])];
    return [`아직 출근 전이에요. 출근 예정은 ${s.workStart}예요.`, `이번 주 근무시간은 ${weekHours().toFixed(1)}시간이에요.`];
  },
  tasks: () => {
    const o = openItems();
    if (!o.length) return [pickOne(['남은 일이 하나도 없어요! 대단해요!', '체크리스트 클리어! 오늘은 여유를 즐기세요.'])];
    const od = o.filter(isOverdue), today = o.filter((i) => i.due === ymd());
    const out = [`남은 일은 모두 ${o.length}건이에요.`];
    if (od.length) out.push(`'${cut(od[0].title)}'은 마감이 지났어요. 이것부터 봐요.`);
    else if (today.length) out.push(`오늘 마감은 '${cut(today[0].title)}'이에요.`);
    else out.push(`다음으로는 '${cut([...o].sort(sortItems)[0].title)}' 어때요?`);
    return out;
  },
  project: () => {
    const p = state.data.projects.filter((x) => x.progress < 100);
    if (!p.length) return [state.data.projects.length ? '진행 중인 프로젝트는 모두 끝났어요. 멋져요!' : '아직 등록된 프로젝트가 없어요. 하나 시작해 볼까요?'];
    const near = [...p].sort((a, b) => (a.due || '9999').localeCompare(b.due || '9999'))[0];
    const d = near.due ? daysLeft(near.due) : null;
    return [`'${cut(near.name)}' 진행률은 ${near.progress}%예요.`, d === null ? (near.next ? `다음 행동은 '${cut(near.next)}'이에요.` : '다음 행동을 하나 적어 볼까요?') : d < 0 ? `마감이 ${-d}일 지났어요. 일정을 다시 잡아 봐요.` : `마감까지 ${d}일 남았어요.`];
  },
  money: () => {
    const t = monthTotal(), m = state.data.money;
    const out = [`이번 달 지출은 ${won(t)}이에요.`];
    const today = m.expenses.filter((e) => e.date === ymd());
    out.push(today.length ? `오늘은 ${today.length}건, ${won(today.reduce((a, e) => a + Number(e.amount), 0))} 썼어요.` : '오늘은 아직 지출 기록이 없어요.');
    return out;
  },
  routine: () => {
    const r = state.data.routines, left = r.list.filter((x) => !r.checked.includes(x)), h = state.data.health.log[ymd()] || {};
    const sk = skinToday(), skl = sk.total && sk.left ? `피부관리 ${sk.total - sk.left}/${sk.total}${sk.special.length ? ` · 오늘 스페셜: ${sk.special.join(', ')}` : ''}${sk.next ? ` · 다음은 '${sk.next}'` : ''}` : '';
    return [left.length ? `오늘 루틴 ${r.checked.length}/${r.list.length}! '${cut(left[0], 12)}' 남았어요.` : '오늘 루틴 전부 완료! 최고예요!', skl].filter(Boolean);
  },
  chief: () => {
    const o = openItems(), od = o.filter(isOverdue).length, up = upcoming().length;
    const urgent = AGENTS.filter((a) => a.id !== 'chief' && moodOf(a.id) === 'urgent').map((a) => profileName(a));
    return [`오늘 남은 일 ${o.length}건, 남은 일정 ${up}건, 안 읽은 메일 ${state.mails.length}통이에요.`,
      urgent.length ? `급한 건 ${cut(urgent.join('·'), 20)} 쪽이에요. 먼저 봐 주세요.` : (od ? `마감 지난 일이 ${od}건 있어요.` : '급한 건 없어요. 순조로워요!')];
  },
  assist: () => {
    const ev = upcoming()[0], o = openItems(), od = o.filter(isOverdue).length, al = nextAlarm(), w = state.weather;
    return [ev ? `다음은 ${hhmm(ev.start)}에 '${cut(ev.title, 16)}' 일정이 있어요.` : '오늘 남은 일정은 없어요.',
      o.length ? `남은 할 일 ${o.length}건${od ? `, 그중 마감 지난 게 ${od}건` : ''}이에요.` : '할 일은 다 끝냈어요!',
      ...(al ? [`다음 알림은 ${hhmm(al.at)}이에요.`] : []), ...(w ? [`지금 ${w.text} ${w.temp}°${w.rain >= 50 ? ', 우산 챙기세요' : ''}.`] : [])];
  },
  alerts: () => {
    const next = computeAlarms(state.data, state.events).filter((a) => a.at > Date.now());
    if (!next.length) return ['오늘 남은 알림은 없어요.'];
    return [`오늘 남은 알림은 ${next.length}개예요.`, `다음은 ${hhmm(next[0].at)}, '${cut(next[0].title, 20)}'이에요.`];
  },
  minutes: () => {
    const ev = state.events.filter((e) => !e.allDay); const mins = Object.values(state.data.minutes || {});
    const todayMin = mins.filter((m) => m.date === ymd() && m.text?.trim());
    if (!ev.length) return [mins.length ? `지금까지 회의록 ${mins.length}건을 보관하고 있어요.` : '오늘은 회의가 없어요. 회의록도 쉬어요.'];
    const next = ev.find((e) => e.end > Date.now());
    return [`오늘 회의 ${ev.length}건 중 ${todayMin.length}건 회의록을 적었어요.`, next ? `다음은 '${cut(next.title)}' 회의예요. 메모 준비할게요.` : '오늘 회의는 다 끝났어요. 정리만 남았어요.'];
  },
  route: () => {
    const c = state.data.commute, left = c.prep.filter((p) => !c.prepDone.checked.includes(p)), w = state.weather;
    return [w ? `지금 ${w.text} ${w.temp}°, 강수확률 ${w.rain}%예요.${w.rain >= 50 ? ' 우산 꼭 챙기세요!' : ''}` : '날씨는 제 정보창에서 현재 위치로 확인할 수 있어요.',
      left.length ? `챙길 것: ${cut(left.slice(0, 3).join(', '), 24)}.` : '준비물은 다 챙기셨어요!'];
  },
  bills: () => {
    const f = state.data.money.fixed; if (!f.length) return ['등록된 고정지출이 없어요. 월세·통신비부터 적어 볼까요?'];
    const today = new Date().getDate();
    const next = [...f].map((x) => ({ ...x, gap: (Number(x.day) - today + 31) % 31 })).sort((a, b) => a.gap - b.gap)[0];
    const total = f.reduce((a, x) => a + Number(x.amount || 0), 0);
    return [next.gap === 0 ? `오늘은 '${cut(next.name, 10)}' 납부일이에요!` : `다음 납부는 ${next.gap}일 뒤 '${cut(next.name, 10)}'예요.`, `고정지출은 한 달에 ${won(total)}이에요.`];
  },
  shopping: () => {
    const l = state.data.money.shopping.filter((x) => !x.done);
    return [l.length ? `살 것이 ${l.length}개 있어요: ${cut(l.slice(0, 3).map((x) => x.text).join(', '), 22)}.` : '장보기 목록이 비었어요. 필요한 거 생기면 말씀하세요.'];
  },
  fitness: () => {
    const t = exerciseOf(ymd()), wk = weekSum('exercise'), a = state.healthAuto?.[ymd()];
    return [t ? `오늘 ${t}분 운동하셨어요! 멋져요!` : '오늘은 아직 운동 기록이 없어요.', ...(a ? [`오늘 ${a.steps.toLocaleString('ko-KR')}보 걸으셨어요.`] : []), `이번 주 합계 ${wk}분, 목표 150분까지 ${Math.max(0, 150 - wk)}분 남았어요.`];
  },
  study: () => {
    const d = state.data.health.log[ymd()] || {}, r = d.study || 0, g = d.growth || 0;
    return [r || g ? `오늘 독서 ${r}분, 자기계발 ${g}분 하셨어요.` : '오늘은 아직 독서·자기계발 기록이 없어요.', `이번 주 독서 ${weekSum('study')}분 · 자기계발 ${weekSum('growth')}분이에요.`];
  },
  contacts: () => {
    const up = upcomingDates(30);
    if (!state.data.contacts.length) return ['아직 등록된 사람이 없어요. 가족·친구 생일부터 적어 볼까요?'];
    if (!up.length) return [`${state.data.contacts.length}명을 챙기고 있어요. 한 달 안에는 기념일이 없어요.`];
    const n = up[0];
    return [n.days === 0 ? `오늘은 ${n.name}님 ${n.label}이에요! 연락해 보세요.` : `${n.days}일 뒤 ${n.name}님 ${n.label}이에요.`, ...(up.length > 1 ? [`한 달 안에 ${up.length}건 더 있어요.`] : [])];
  },
  notes: () => {
    const n = state.data.notes;
    if (!n.length) return ['아직 메모가 없어요. 첫 메모를 남겨 볼까요?'];
    return [`메모 ${n.length}개를 보관하고 있어요.`, `최근 메모는 '${cut(n[n.length - 1].text.split('\n')[0], 16)}'이에요.`];
  },
};
function weekHours() {
  const now = new Date(), mon = new Date(now); mon.setDate(now.getDate() - ((now.getDay() + 6) % 7)); mon.setHours(0, 0, 0, 0);
  let mins = 0;
  for (const [d, v] of Object.entries(state.data.commute.log)) if (new Date(d + 'T00:00') >= mon && v.in) mins += ((v.out ? new Date(v.out) : (d === ymd() ? now : new Date(v.in))) - new Date(v.in)) / 60000;
  return mins / 60;
}
const dayVal = (d, k) => (k === 'exercise' ? exerciseOf(d) : state.data.health.log[d]?.[k] || 0);
function weekSum(k) {
  let t = 0; for (let i = 0; i < 7; i++) { const d = new Date(); d.setDate(d.getDate() - i); t += dayVal(ymd(d), k); } return t;
}
// 앞으로 n일 안의 생일·기념일 [{name, label, days}]
export function upcomingDates(n) {
  const out = [], base = new Date(ymd() + 'T00:00');
  for (const c of state.data.contacts || []) for (const [f, label] of [['birthday', '생일'], ['anniversary', '기념일']]) {
    if (!c[f]) continue; const [m, d] = c[f].split('-').map(Number);
    let t = new Date(base.getFullYear(), m - 1, d); if (t < base) t = new Date(base.getFullYear() + 1, m - 1, d);
    const days = Math.round((t - base) / 86400000); if (days <= n) out.push({ name: c.name, label, days, id: c.id });
  }
  return out.sort((a, b) => a.days - b.days);
}
const profileName = (a) => state.data.agentProfiles[a.id]?.name || a.name;
const hasBatchim = (w) => { const c = w.charCodeAt(w.length - 1) - 0xac00; return c >= 0 && c <= 11171 && c % 28 !== 0; };
const withName = (t, name) => t.replace(/\{name\}(이에요|예요)/, name + (hasBatchim(name) ? '이에요' : '예요')).replace(/\{name\}/g, name);
// 아침 브리핑에서 담당자가 말할 한 줄
// 대화(talk.js)용: 담당 업무 사실 몇 줄, 잡담 문장
export const factsOf = (id) => { try { return (isDev(id) ? devFacts(id) : FACTS[id]?.()) || []; } catch { return []; } };
export const chatOf = (id) => PERSONA[id]?.chat || [];
export const briefLine = (id) => (isDev(id) ? devBrief(id) : FACTS[id] ? FACTS[id]()[0] : '');
// 팀장: 팀원 현황 한 줄
function teamLine(a) {
  const mem = AGENTS.filter((x) => x.dept === a.dept && x.id !== a.id), u = mem.filter((x) => moodOf(x.id) === 'urgent').map(profileName), b = mem.filter((x) => moodOf(x.id) === 'busy').length;
  return u.length ? `팀장으로서 보면, ${cut(u.join('·'), 16)} 쪽이 급해요. 같이 챙길게요.` : b ? `팀원 ${mem.length}명 중 ${b}명이 일하는 중이고 급한 건 없어요.` : `우리 팀원 ${mem.length}명 모두 여유 있어요.`;
}
const introduced = new Set(); // 오늘 이미 자기소개한 비서
export function dialogueFor(a, name) {
  const P = PERSONA[a.id], key = a.id + ymd();
  const first = !introduced.has(key); introduced.add(key);
  const lines = [];
  if (first) lines.push(withName(pickOne(P.intro), name));
  lines.push(pickOne(P.time[timeSlot()] || P.time.afternoon));
  lines.push(...(isDev(a.id) ? devFacts(a.id) : FACTS[a.id]()));
  if (a.lead) lines.push(teamLine(a));
  lines.push(pickOne(P.chat));
  return lines;
}
// 사무실 안은 항상 캐릭터. 정보창·현황 카드는 사용자가 올린 직원 사진(기기에만 저장)이 있으면 사진, 없으면 캐릭터 초상.
// 요일별 사진(week[0~6], 0=일)이 있으면 그날은 그 사진. 배경 없는 사진(cutout)이 없으면 대화창은 도트 캐릭터로
// 설정의 '직원 사진 숨기기' (이 기기에만 적용) — 켜면 어디서나 사진 대신 도트 캐릭터
export const photosHidden = () => localStorage.getItem('hidePhotos') === '1';
// 설정의 '사진 스타일' 실사 ↔ 애니 (이 기기에만 적용). 애니 사진은 프로필의 anime 세트에 따로 저장
export const photoStyle = () => (localStorage.getItem('photoStyle') === 'anime' ? 'anime' : 'real');
const hasPics = (s) => !!(s && (s.photo || s.cutout || Object.values(s.week || {}).some((w) => w?.photo || w?.cutout)));
// 화면에 보일 세트: 애니 모드인데 그 직원 애니 사진이 하나도 없으면 실사로 대신
export const picSet = (pr) => (photoStyle() === 'anime' && hasPics(pr?.anime) ? pr.anime : (pr || {}));
// 사진을 넣고 지울 세트: 지금 스타일 그대로
export const editSet = (id) => { const pr = (state.data.agentProfiles[id] ||= {}); return photoStyle() === 'anime' ? (pr.anime ||= {}) : pr; };
export const countPics = (style) => Object.values(state.data.agentProfiles).filter((v) => hasPics(style === 'anime' ? v?.anime : { photo: v?.photo, cutout: v?.cutout, week: v?.week })).length;
// 그 요일에 보일 사진. 직접 넣은 요일 사진이 없으면 가진 사진(기본 → 요일 사진)을 월요일부터 차례로 돌려 씀 (복사하지 않아 저장 공간을 더 쓰지 않음)
export function dayPhoto(pr, day) {
  const own = pr.week?.[day]; if (own) return own;
  const pool = [...(pr.photo ? [{ photo: pr.photo, cutout: pr.cutout }] : []), ...[1, 2, 3, 4, 5, 6, 0].map((d) => pr.week?.[d]).filter((w) => w?.photo)];
  return pool.length > 1 ? pool[((day + 6) % 7) % pool.length] : pool[0];
}
export const profile = (a) => {
  const raw = state.data.agentProfiles[a.id] || {}, pr = { ...picSet(raw), name: raw.name }, w = dayPhoto(pr, new Date().getDay());
  if (photosHidden()) return { name: pr.name || a.name, photo: '', cutout: '' };
  return { name: pr.name || a.name, photo: w?.photo || pr.photo || '', cutout: w?.photo || w?.cutout ? (w.cutout || '') : (pr.cutout || '') };
};

export function avatarHTML(a, cls = 'av') {
  const p = profile(a);
  return p.photo
    ? `<span class="${cls}"><img src="${esc(p.photo)}" alt="" /></span>`
    : `<span class="${cls} portrait"><img src="${spritePortrait(a)}" alt="" /></span>`;
}

// ---------- 상태 문구 / 배지 ----------
const upcoming = () => { const n = Date.now(); return state.events.filter((e) => e.end > n); };
function calendarStatus() {
  const up = upcoming(); if (!up.length) return '오늘 남은 일정 없음';
  const n = up[0]; const m = Math.round((n.start - Date.now()) / 60000);
  return m > 0 ? (m >= 60 ? `${Math.floor(m / 60)}시간 ${m % 60}분 뒤 '${n.title}'` : `${m}분 뒤 '${n.title}'`) : `'${n.title}' 진행 중`;
}
const todayLog = () => state.data.commute.log[ymd()] || {};
function commuteStatus() {
  const l = todayLog();
  if (l.out) return `퇴근 ${hhmm(l.out)} · 수고하셨어요`;
  if (l.in) return `출근 ${hhmm(l.in)} · 퇴근 예정 ${S().workEnd}`;
  return `출근 전 · 준비물 ${state.data.commute.prep.length - state.data.commute.prepDone.checked.length}개 남음`;
}
function taskStatus() {
  const o = openItems(); const od = o.filter(isOverdue).length;
  return !o.length ? '오늘 할 일 끝!' : od ? `밀린 일 ${od}건 있어요` : `남은 일 ${o.length}건`;
}
const daysLeft = (due) => Math.ceil((new Date(due + 'T00:00') - new Date(ymd() + 'T00:00')) / 86400000);
function projectStatus() {
  const p = state.data.projects; if (!p.length) return '진행 중인 프로젝트 없음';
  const near = p.filter((x) => x.due && x.progress < 100).sort((a, b) => a.due.localeCompare(b.due))[0];
  return near ? `'${near.name}' D-${Math.max(0, daysLeft(near.due))}` : `프로젝트 ${p.length}개 관리 중`;
}
const monthKey = () => ymd().slice(0, 7);
const monthTotal = () => state.data.money.expenses.filter((e) => e.date.startsWith(monthKey())).reduce((s, e) => s + Number(e.amount), 0);
function routineStatus() {
  const r = state.data.routines; const left = r.list.length - r.checked.length;
  return left ? `오늘 루틴 ${left}개 남음` : '오늘 루틴 완료 🌿';
}

const nextAlarm = () => computeAlarms(state.data, state.events).find((a) => a.at > Date.now());
const ackedToday = () => (state.data.acked?.date === ymd() ? state.data.acked.ids : []);
const minsTo = (t) => Math.round((t - Date.now()) / 60000);
const isWorkday = () => S().workdays.includes(new Date().getDay());
const billPaid = (f) => f.paid === monthKey();
// 다음 납부까지 남은 날. 이번 달 것을 이미 냈으면 다음 달 납부일 기준
const billGap = (f) => { const t = new Date().getDate(), g = (Number(f.day) - t + 31) % 31; return billPaid(f) && Number(f.day) >= t ? g + 31 : g; };
const fixedGap = () => { const g = state.data.money.fixed.map(billGap); return g.length ? Math.min(...g) : 99; };

const STATUS = {
  chief: () => { const u = AGENTS.filter((a) => a.id !== 'chief' && moodOf(a.id) === 'urgent').length; return u ? `급한 담당 ${u}곳` : '팀 전체 순조로움'; },
  mail: () => (state.mails.length ? `안 읽은 메일 ${state.mails.length}통` : '메일함 정리 완료'),
  calendar: calendarStatus,
  alerts: () => { const n = nextAlarm(); return n ? `다음 알림 ${hhmm(n.at)}` : '오늘 남은 알림 없음'; },
  assist: () => { const ev = upcoming()[0], o = openItems().length; return ev ? `다음 ${hhmm(ev.start)} ${cut(ev.title, 10)} · 할 일 ${o}` : `오늘 일정 끝 · 할 일 ${o}`; },
  tasks: taskStatus,
  project: projectStatus,
  minutes: () => { const n = state.events.filter((e) => !e.allDay && e.end > Date.now())[0]; return n ? `다음 회의 '${n.title}'` : `회의록 ${Object.keys(state.data.minutes || {}).length}건`; },
  commute: commuteStatus,
  route: () => { const c = state.data.commute, l = c.prep.length - c.prepDone.checked.length; return state.weather ? `${state.weather.text} ${state.weather.temp}° · 준비물 ${l}개` : `준비물 ${l}개 남음`; },
  money: () => (pendingList().length ? `확인할 지출 ${pendingList().length}건` : `이번 달 지출 ${won(monthTotal())}`),
  bills: () => { const g = fixedGap(); return g === 99 ? '고정지출 미등록' : g === 0 ? '오늘 납부일!' : `다음 납부 ${g}일 뒤`; },
  shopping: () => { const n = state.data.money.shopping.filter((x) => !x.done).length; return n ? `살 것 ${n}개` : '장보기 목록 비어 있음'; },
  routine: routineStatus,
  fitness: () => `이번 주 운동 ${weekSum('exercise')}분`,
  study: () => `이번 주 독서 ${weekSum('study')}분 · 자기계발 ${weekSum('growth')}분`,
  notes: () => `메모 ${state.data.notes.length}개 보관 중`,
  contacts: () => { const u = upcomingDates(30)[0]; return u ? (u.days ? `${u.days}일 뒤 ${u.name}님 ${u.label}` : `오늘 ${u.name}님 ${u.label}!`) : `${state.data.contacts.length}명 챙기는 중`; },
};
const BADGE = {
  chief: () => AGENTS.filter((a) => a.id !== 'chief' && moodOf(a.id) === 'urgent').length,
  mail: () => state.mails.length,
  calendar: () => upcoming().length,
  alerts: () => computeAlarms(state.data, state.events).filter((a) => a.at > Date.now() && a.at - Date.now() < 3600000).length,
  assist: () => openItems().filter(isOverdue).length,
  tasks: () => openItems().length,
  project: () => state.data.projects.filter((p) => p.due && p.progress < 100 && daysLeft(p.due) <= 3).length,
  minutes: () => 0,
  commute: () => (isWorkday() && !todayLog().in && new Date().getHours() < 12 ? 1 : 0),
  route: () => (todayLog().in ? 0 : state.data.commute.prep.length - state.data.commute.prepDone.checked.length),
  money: () => pendingList().length,
  bills: () => (fixedGap() <= 3 ? state.data.money.fixed.filter((f) => billGap(f) <= 3).length : 0),
  shopping: () => state.data.money.shopping.filter((s) => !s.done).length,
  routine: () => state.data.routines.list.length - state.data.routines.checked.length,
  fitness: () => 0,
  study: () => 0,
  notes: () => 0,
  contacts: () => upcomingDates(7).length,
};
export const statusOf = (id) => (isDev(id) ? devStatus(id) : STATUS[id]());
export const badgeOf = (id) => (isDev(id) ? devBadge(id) : BADGE[id]());

// ---------- 사무실 상황판: 기분(색 링)과 있을 곳 ----------
// mood: 'urgent'(빨강) | 'busy'(주황) | 'idle'(초록)
export function moodOf(id) {
  if (isDev(id)) return devMood(id);
  const h = new Date().getHours();
  switch (id) {
    // 비서실장: 급한 담당이 있으면 노랑(1~2곳)·빨강(3곳 이상), 없으면 초록
    case 'chief': { const u = BADGE.chief(); return u >= 3 ? 'urgent' : u ? 'busy' : 'idle'; }
    case 'mail': return state.mails.length >= 10 ? 'urgent' : state.mails.length ? 'busy' : 'idle';
    case 'calendar': { const n = upcoming()[0]; return n && minsTo(n.start) <= 15 ? 'urgent' : n ? 'busy' : 'idle'; }
    case 'alerts': { const n = nextAlarm(); return n && minsTo(n.at) <= 10 ? 'urgent' : n && minsTo(n.at) <= 60 ? 'busy' : 'idle'; }
    case 'assist': { const n = upcoming()[0]; return BADGE.assist() ? 'urgent' : n && minsTo(n.start) <= 30 ? 'busy' : 'idle'; }
    case 'tasks': { const o = openItems(); return o.some(isOverdue) ? 'urgent' : o.length ? 'busy' : 'idle'; }
    case 'project': return BADGE.project() ? 'urgent' : state.data.projects.some((p) => p.progress < 100) ? 'busy' : 'idle';
    case 'minutes': { const n = state.events.find((e) => !e.allDay && e.end > Date.now()); return n && minsTo(n.start) <= 15 ? 'busy' : 'idle'; }
    case 'commute': return BADGE.commute() ? 'busy' : todayLog().in && !todayLog().out ? 'busy' : 'idle';
    case 'route': return BADGE.route() && h < 11 && isWorkday() ? 'busy' : 'idle';
    case 'money': return pendingList().length ? 'busy' : 'idle';
    case 'bills': { const g = fixedGap(); return g === 0 ? 'urgent' : g <= 3 ? 'busy' : 'idle'; }
    case 'shopping': return BADGE.shopping() ? 'busy' : 'idle';
    case 'routine': return BADGE.routine() ? 'busy' : 'idle';
    case 'fitness': return !exerciseOf(ymd()) && h >= 17 ? 'busy' : 'idle';
    case 'study': { const d = state.data.health.log[ymd()] || {}; return !d.study && !d.growth && h >= 19 ? 'busy' : 'idle'; }
    case 'notes': return 'idle';
    case 'contacts': { const u = upcomingDates(7)[0]; return u && u.days === 0 ? 'urgent' : u ? 'busy' : 'idle'; }
    default: return 'idle';
  }
}
// place: 'desk' | 'meeting' | 'entrance' | 'chiefroom' | 'break'
export function placeOf(id) {
  if (id === 'chief') return 'chiefroom';
  if ((id === 'calendar' || id === 'minutes')) { const n = upcoming().find((e) => !e.allDay); if (n && minsTo(n.start) <= 45) return 'meeting'; }
  if (id === 'commute' && BADGE.commute()) return 'entrance';
  return moodOf(id) === 'idle' ? 'break' : 'desk';
}

// ---------- 패널 렌더러 ----------
const teamRow = (a) => { const m = moodOf(a.id); return `<li data-go="${a.id}" class="go"><span class="dot-${m}"></span><div class="main"><div class="t">${esc(profileName(a))} ${heartsHTML(a.id, true)} · ${esc(a.short)}${a.lead ? ' <small class="lead-tag">팀장</small>' : ''}</div><div class="s">${esc(statusOf(a.id))}</div></div></li>`; };
function skinHTML() {
  const s = skin(), wd = new Date().getDay(), sp = (s.weekly || []).filter((w) => w.days.includes(wd));
  const st = skinToday();
  const list = (k, items) => `<ul class="row-list check">${items.map((x) => { const id = k + ':' + x, on = s.done.ids.includes(id);
    return `<li class="${on ? 'on' : ''}" data-sk="${esc(id)}"><span>${on ? '✅' : '⬜'}</span><div class="main"><div class="t">${esc(x)}</div></div></li>`; }).join('') || '<li class="empty">단계를 추가해 보세요</li>'}</ul>`;
  return `
      <h4>🧴 피부관리 <small class="muted">${st.total - st.left}/${st.total}</small></h4>
      ${SKIN_PARTS.map(([k, label]) => `<div class="s"><b>${label}</b> ${esc(s[k + 'Time'] || '')}</div>${list(k, s[k] || [])}`).join('')}
      ${sp.length ? `<div class="s"><b>✨ 오늘의 스페셜 케어 (${DOW_K[wd]})</b></div>${list('sp', sp.map((w) => w.name))}` : ''}
      <details class="cm-edit" data-keep="skin"><summary>✏️ 피부관리 루틴 고치기</summary>
        ${SKIN_PARTS.map(([k, label]) => `<div class="s"><b>${label} 단계</b> <small class="muted">▲▼ 순서 · 칸을 눌러 글자 수정</small></div>${editRows(k, s[k] || [])}`).join('')}
        <div class="s"><b>✨ 요일별 스페셜 케어</b></div>
        ${editRows('wk', (s.weekly || []).map((w) => w.name))}
        ${(s.weekly || []).map((w, i) => `<div class="sk-week"><span class="grow">${esc(w.name)}</span>${DOW_K.map((d, j) => `<button class="chip ${w.days.includes(j) ? 'on' : ''}" data-skday="${i}:${j}">${d}</button>`).join('')}</div>`).join('')}
        <div class="cm-grid">${SKIN_PARTS.map(([k, label]) => `<label>${label.split(' ')[1]} 알림<input type="time" class="field" data-sktime="${k}" value="${esc(s[k + 'Time'] || '')}" /></label>`).join('')}
          <label>알림<select class="field" id="sk-rem"><option value="1"${s.remind !== false ? ' selected' : ''}>켜기</option><option value="0"${s.remind === false ? ' selected' : ''}>끄기</option></select></label></div>
        <div class="s muted">알림 시각을 비우면 그 단계 알림은 오지 않아요. ⚙️ 설정에서 폰 푸시를 켜 두면 앱을 닫아도 와요.</div>
      </details>`;
}
function bindSkin(el) {
  const s = skin();
  $$('[data-sk]', el).forEach((li) => li.onclick = () => {
    const id = li.dataset.sk; s.done.ids = s.done.ids.includes(id) ? s.done.ids.filter((x) => x !== id) : [...s.done.ids, id]; changed();
    const st = skinToday(); if (!st.left) ctx.say('routine', '오늘 피부관리 끝! 피부가 고마워할 거예요 ✨');
  });
  $$('[data-skday]', el).forEach((b) => b.onclick = () => { const [i, j] = b.dataset.skday.split(':').map(Number), w = s.weekly[i]; w.days = w.days.includes(j) ? w.days.filter((x) => x !== j) : [...w.days, j]; changed(); });
  $$('[data-sktime]', el).forEach((inp) => inp.onchange = () => { s[inp.dataset.sktime + 'Time'] = inp.value; changed(); });
  $('#sk-rem', el).onchange = (e) => { s.remind = e.target.value === '1'; changed(); };
}
// 루나: 이번 주(월~일) 일정 한눈에
function weekHTML() {
  if (!state.eventsLoaded || state.eventError) return '';
  const mon = new Date(); mon.setDate(mon.getDate() - ((mon.getDay() + 6) % 7)); mon.setHours(0, 0, 0, 0);
  const days = [...Array(7)].map((_, i) => {
    const d = new Date(mon); d.setDate(d.getDate() + i); const end = new Date(d); end.setDate(end.getDate() + 1);
    return { d, ev: state.weekEvents.filter((e) => e.start < +end && (e.end > +d || e.start >= +d)) };
  });
  const left = state.weekEvents.filter((e) => e.end > Date.now()).length;
  return `<h4>이번 주 일정 · 남은 일정 ${left}건</h4>
    <ul class="week-list">${days.map(({ d, ev }) => { const k = ymd(d), t = ymd();
      return `<li class="${k === t ? 'today' : k < t ? 'past' : ''}"><div class="wd"><b>${DOW_K[d.getDay()]}</b><span>${d.getMonth() + 1}/${d.getDate()}</span></div>
        <div class="evs">${ev.map((e) => `<div class="${e.end < Date.now() ? 'done' : ''}"><b>${e.allDay ? '종일' : e.start < +d ? '이어짐' : hhmm(e.start)}</b> ${esc(e.title)}</div>`).join('') || '<span class="none">일정 없음</span>'}</div></li>`; }).join('')}</ul>`;
}
let moneyAll = false;      // 지원: 이번 달 지출 모두 보기
const logDay = {};         // 운동·학습 시간 고치는 중인 날짜
let commuteEditDay = '';   // 출퇴근 수정 칸을 연 채로 다시 그리기 위한 날짜
export const RENDER = {
  // ---- 비서실장: 팀 전체 현황 + 아침 브리핑 ----
  chief(el) {
    const row = teamRow;
    el.innerHTML = `
      <div class="say">${esc(FACTS.chief().join(' '))}</div>
      <div class="inline"><button class="btn btn-primary grow" data-act="brief">📋 아침 브리핑 시작</button></div>
      ${DEPTS.map((d) => `<h4>${d.name}</h4><ul class="row-list check">${AGENTS.filter((a) => a.dept === d.id && a.id !== 'chief').map(row).join('')}</ul>`).join('')}
      <div class="s muted">● 빨강: 급함 · 주황: 처리 중 · 초록: 여유</div>`;
    $('[data-act=brief]', el).onclick = () => ctx.startBriefing?.();
    $$('[data-go]', el).forEach((li) => li.onclick = () => ctx.openAgent?.(li.dataset.go));
  },

  // ---- 수행 비서: 오늘 한눈에 (일정·할 일·알림·날씨를 모아 보고, 담당에게 바로 가기) ----
  assist(el) {
    const now = Date.now(), ev = upcoming().slice(0, 4), al = computeAlarms(state.data, state.events).filter((a) => a.at > now).slice(0, 3);
    const o = openItems().sort((a, b) => (isOverdue(b) - isOverdue(a)) || String(a.due || '9').localeCompare(String(b.due || '9'))).slice(0, 5), w = state.weather;
    const go = (id, label) => `<button class="btn btn-small" data-go="${id}">${label} ${esc(profileName(agentById(id)))} ›</button>`;
    el.innerHTML = `
      <div class="say">${esc(FACTS.assist().join(' '))}</div>
      <h4>📅 남은 일정</h4>
      <ul class="row-list">${ev.map((e) => `<li><div class="time">${e.allDay ? '종일' : hhmm(e.start)}</div><div class="main"><div class="t">${esc(e.title)}</div></div></li>`).join('') || '<li class="empty">오늘 남은 일정 없음</li>'}</ul>
      <h4>✅ 먼저 할 일</h4>
      <ul class="row-list">${o.map((i) => `<li><div class="main"><div class="t">${isOverdue(i) ? '⚠️ ' : ''}${esc(i.title || i.text || '')}</div>${i.due ? `<div class="s">마감 ${esc(String(i.due).slice(5, 16).replace('T', ' '))}</div>` : ''}</div></li>`).join('') || '<li class="empty">남은 할 일 없음</li>'}</ul>
      <h4>🔔 다음 알림</h4>
      <ul class="row-list">${al.map((a) => `<li><div class="time">${hhmm(a.at)}</div><div class="main"><div class="t">${esc(a.title)}</div></div></li>`).join('') || '<li class="empty">오늘 남은 알림 없음</li>'}</ul>
      ${w ? `<div class="s muted">🌤 ${esc(w.text)} ${w.temp}° · 강수확률 ${w.rain}%</div>` : ''}
      <div class="inline wrap">${go('calendar', '📅')}${go('tasks', '✅')}${go('alerts', '🔔')}${go('route', '🌤')}</div>`;
    $$('[data-go]', el).forEach((b) => b.onclick = () => ctx.openAgent?.(b.dataset.go));
  },

  // ---- 알림 담당: 오늘 알림 목록 + 기본 알림 시점 ----
  alerts(el) {
    const s = S(), now = Date.now(), all = computeAlarms(state.data, state.events);
    el.innerHTML = `
      <div class="say">${esc(FACTS.alerts().join(' '))}</div>
      <h4>오늘 알림</h4>
      <ul class="row-list">${all.map((a) => `<li class="${a.at < now ? 'past' : ''}"><div class="time">${hhmm(a.at)}</div><div class="main"><div class="t">${esc(a.title)}</div><div class="s">${esc(a.body)}</div></div>${ackedToday().includes(a.id) ? '<span>✅</span>' : a.at < now ? `<button class="btn btn-small" data-ack="${esc(a.id)}">확인</button>` : ''}</li>`).join('') || '<li class="empty">오늘 알림 없음</li>'}</ul>
      <h4>일정 기본 알림 시점</h4>
      <div class="chips">${[60, 10, 0].map((o) => `<button class="chip ${s.alarmOffsets.includes(o) ? 'on' : ''}" data-off="${o}">🔔 ${offsetLabel(o)}</button>`).join('')}</div>
      <div class="s muted">일정마다 따로 바꾸려면 일정 비서(${esc(profileName(agentById('calendar')))})에게 가 보세요. 폰 푸시는 ⚙️ 설정에서 켭니다.</div>`;
    $$('[data-ack]', el).forEach((b) => b.onclick = () => ctx.ackAlarm(b.dataset.ack));
    $$('[data-off]', el).forEach((b) => b.onclick = () => {
      const o = +b.dataset.off, cur = new Set(S().alarmOffsets); cur.has(o) ? cur.delete(o) : cur.add(o);
      state.data.settings.alarmOffsets = [...cur].sort((x, y) => y - x); changed();
    });
  },

  // ---- 회의록 담당: 오늘 일정별 회의 메모 → 할 일 ----
  minutes(el) {
    const ev = state.events.filter((e) => !e.allDay), mins = state.data.minutes;
    const past = Object.entries(mins).filter(([id, m]) => !ev.some((e) => e.id === id) && m.text?.trim()).sort((a, b) => b[1].date.localeCompare(a[1].date)).slice(0, 5);
    el.innerHTML = `
      <div class="say">${esc(FACTS.minutes().join(' '))}</div>
      <h4>오늘 회의</h4>
      ${ev.map((e) => `<div class="row-list"><li class="col"><div class="rowline"><div class="time">${hhmm(e.start)}</div><div class="main"><div class="t">${esc(e.title)}</div></div></div>
        <textarea class="field memo" data-min="${esc(e.id)}" placeholder="결정 사항과 할 일을 적어 주세요. '-'로 시작하는 줄은 할 일로 보낼 수 있어요.">${esc(mins[e.id]?.text || '')}</textarea>
        <div class="inline"><button class="btn btn-small" data-send="${esc(e.id)}">'-' 줄을 할 일로</button></div></li></div>`).join('') || '<div class="empty">오늘은 회의가 없어요</div>'}
      <h4>지난 회의록</h4>
      <ul class="row-list">${past.map(([id, m]) => editable('mn', id, m, `<li><div class="time">${esc(m.date.slice(5))}</div><div class="main"><div class="t">${esc(m.title)}</div><div class="s">${esc(m.text.split('\n')[0])}</div></div>${editBtn('mn', id)}<button class="btn btn-small btn-ghost" data-mdel="${esc(id)}">✕</button></li>`)).join('') || '<li class="empty">없음</li>'}</ul>`;
    bindEdit(el, 'mn', (id) => mins[id]);
    $$('[data-mdel]', el).forEach((b) => b.onclick = () => { if (!confirm('이 회의록을 삭제할까요?')) return; delete mins[b.dataset.mdel]; changed(); });
    $$('[data-min]', el).forEach((t) => t.onchange = () => {
      const e = ev.find((x) => x.id === t.dataset.min); mins[e.id] = { title: e.title, date: ymd(new Date(e.start)), text: t.value }; save();
    });
    $$('[data-send]', el).forEach((b) => b.onclick = () => {
      const e = ev.find((x) => x.id === b.dataset.send), t = $(`[data-min="${CSS.escape(e.id)}"]`, el).value;
      mins[e.id] = { title: e.title, date: ymd(new Date(e.start)), text: t };
      const lines = t.split('\n').map((l) => l.trim()).filter((l) => /^[-•*]/.test(l)).map((l) => l.replace(/^[-•*]\s*/, '')).filter(Boolean);
      if (!lines.length) return toast("'-'로 시작하는 줄이 없어요");
      lines.forEach((l) => ctx.addItem({ type: 'todo', title: `[${e.title}] ${l}`, source: 'minutes' }));
      ctx.say('minutes', `할 일 ${lines.length}건 보냈어요!`);
    });
  },

  // ---- 출근길 담당: 준비물·날씨·길 안내 ----
  route(el) {
    const c = state.data.commute, s = S(), w = state.weather, mode = s.mapMode || 'public';
    // 네이버 지도는 주소가 아니라 좌표가 필요함. 주소를 바꾸면 좌표도 다시 잡음
    const geo = { home: s.homeGeo?.q === s.home ? s.homeGeo : null, office: s.officeGeo?.q === s.office ? s.officeGeo : null }, route = geo.home && geo.office;
    const g = (o, d) => `https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent(o)}&destination=${encodeURIComponent(d)}&travelmode=transit`;
    const H = { ...geo.home, name: '집' }, O = { ...geo.office, name: '회사' };
    const place = (k, label) => `<li class="col"><div class="main"><div class="t">${label}</div><div class="s">${geo[k] ? `✅ ${esc(geo[k].label)}` : s[k] ? `주소: ${esc(s[k])}` : '⚙️ 설정에 주소를 넣거나, 그곳에 있을 때 지금 위치로 저장하세요'}</div></div>
        <div class="inline">${s[k] ? `<button class="btn btn-small${geo[k] ? '' : ' btn-primary'}" data-geo="${k}">주소로 찾기</button>` : ''}<button class="btn btn-small btn-ghost" data-here="${k}">📍 지금 여기로 저장</button></div></li>`;
    const places = `<ul class="row-list">${place('home', '🏠 집')}${place('office', '🏢 회사')}</ul>
      <div class="s muted geo-note">'주소로 찾기'는 도로명과 건물 번호까지만(동·호수 제외) 무료 지도 서비스 OpenStreetMap에 보내 위치를 찾아요. 찾은 곳이 맞는지 확인해 주세요.</div>`;
    el.innerHTML = `
      <h4>오늘 날씨</h4>
      ${w ? `<div class="say">${esc(w.text)} <b>${w.temp}°</b> (최저 ${w.min}° / 최고 ${w.max}°) · 강수확률 ${w.rain}%${w.rain >= 50 ? '<br>☔ 우산 챙기세요!' : ''}</div><div class="s muted">${w.approx ? '마지막으로 확인한 위치 기준' : '현재 위치 기준'} · ${new Date(w.at).toTimeString().slice(0, 5)} <button class="btn btn-small" data-act="weather">↻ 새로고침</button></div>`
          : '<button class="btn btn-small" data-act="weather">📍 현재 위치 날씨 보기</button>'}
      <h4>출근 준비 체크 (매일 초기화)</h4>
      <ul class="row-list check">${c.prep.map((t, i) => editable('pp', i, { name: t }, `
        <li class="${c.prepDone.checked.includes(t) ? 'on' : ''}" data-p="${i}"><span>${c.prepDone.checked.includes(t) ? '✅' : '⬜'}</span>
        <div class="main"><div class="t">${esc(t)}</div></div>${editBtn('pp', i)}<button class="btn btn-small btn-ghost" data-pdel="${i}">✕</button></li>`)).join('')}</ul>
      <div class="inline"><input class="field grow" id="prep-in" placeholder="준비물 추가" /><button class="btn btn-small" data-act="padd">추가</button></div>
      <h4>출퇴근 길 안내</h4>
      ${route ? `<div class="chips">${[['public', '🚇 대중교통'], ['car', '🚗 자동차']].map(([m, t]) => `<button class="chip ${mode === m ? 'on' : ''}" data-mode="${m}">${t}</button>`).join('')}</div>
        <div class="inline"><a class="btn btn-small btn-primary" ${naverLink(H, O, mode)}>네이버 지도 출근길</a>
          <a class="btn btn-small btn-primary" ${naverLink(O, H, mode)}>네이버 지도 퇴근길</a></div>
        <details class="cm-edit" data-keep="geo"><summary>📍 집·회사 위치 확인·다시 잡기</summary>${places}</details>`
        : `<div class="s">네이버 지도로 길을 열려면 집·회사 위치를 한 번만 잡아 주세요.</div>${places}`}
      ${s.home && s.office ? `<div class="inline"><a class="btn btn-small btn-ghost" href="${g(s.home, s.office)}" target="_blank" rel="noopener">구글 지도 출근길</a><a class="btn btn-small btn-ghost" href="${g(s.office, s.home)}" target="_blank" rel="noopener">구글 지도 퇴근길</a></div>` : ''}`;
    keepOpen(el);
    $$('[data-mode]', el).forEach((b) => b.onclick = () => { state.data.settings.mapMode = b.dataset.mode; changed(); });
    const setGeo = async (b, k, get) => {
      b.disabled = true; b.textContent = '찾는 중…';
      const q = S()[k];
      try { const p = await get(); state.data.settings[k + 'Geo'] = { ...p, q }; changed(); toast('위치를 저장했어요'); }
      catch (e) { toast(e.message); ctx.rerenderPanel(); }
    };
    $$('[data-geo]', el).forEach((b) => b.onclick = () => setGeo(b, b.dataset.geo, () => geocode(s[b.dataset.geo])));
    $$('[data-here]', el).forEach((b) => b.onclick = () => setGeo(b, b.dataset.here, hereNow));
    const act = (n, f) => { const b = $(`[data-act=${n}]`, el); if (b) b.onclick = f; };
    act('padd', () => { const v = $('#prep-in', el).value.trim(); if (v && !c.prep.includes(v)) { c.prep.push(v); changed(); } });
    act('weather', () => loadWeather());
    $$('[data-p]', el).forEach((li) => li.onclick = (e) => {
      if (e.target.closest('[data-pdel]')) return;
      const t = c.prep[+li.dataset.p]; const ch = c.prepDone.checked;
      c.prepDone.checked = ch.includes(t) ? ch.filter((x) => x !== t) : [...ch, t]; changed();
    });
    bindEdit(el, 'pp', (i) => ({ name: c.prep[+i] }), { commit: (o, v, i) => {
      if (c.prep.some((x, j) => j !== +i && x === v.name)) { toast('같은 준비물이 이미 있어요'); return false; }
      c.prepDone.checked = c.prepDone.checked.map((x) => (x === o.name ? v.name : x)); c.prep[+i] = v.name;
    } });
    $$('[data-pdel]', el).forEach((b) => b.onclick = () => { resetEdit(); c.prep.splice(+b.dataset.pdel, 1); changed(); });
  },

  // ---- 납부 담당: 고정지출 ----
  bills(el) {
    const m = state.data.money;
    const list = [...m.fixed].map((f) => ({ ...f, gap: billGap(f) })).sort((a, b) => a.gap - b.gap);
    el.innerHTML = `
      <div class="say">${esc(FACTS.bills().join(' '))}</div>
      <h4>고정지출 (납부일 오전 9시에 알림)</h4>
      <ul class="row-list">${list.map((f) => editable('fx', f.id, f, `<li><div class="time">${f.day}일</div><div class="main"><div class="t">${esc(f.name)}</div><div class="s">${f.amount ? won(f.amount) + ' · ' : ''}${f.gap === 0 ? '<b style="color:var(--danger)">오늘</b>' : `${f.gap}일 뒤`}${billPaid(f) ? ' · ✅ 이번 달 냄' : ''}</div></div><button class="btn btn-small" data-fpaid="${f.id}">${billPaid(f) ? '취소' : '냈어요'}</button>${editBtn('fx', f.id)}<button class="btn btn-small btn-ghost" data-fdel="${f.id}">✕</button></li>`)).join('') || '<li class="empty">없음</li>'}</ul>
      <div class="inline"><input class="field grow" id="fx-name" placeholder="예: 월세, 통신비" /><input class="field" style="width:64px" type="number" min="1" max="31" id="fx-day" placeholder="일" />
        <input class="field" style="width:100px" type="number" id="fx-amt" placeholder="금액" /><button class="btn btn-small" data-act="fx">추가</button></div>`;
    $('[data-act=fx]', el).onclick = () => {
      const name = $('#fx-name', el).value.trim(); const day = Number($('#fx-day', el).value);
      if (!name || !(day >= 1 && day <= 31)) return toast('이름과 납부일(1~31)을 입력해 주세요');
      m.fixed.push({ id: uid(), name, day, amount: Number($('#fx-amt', el).value) || 0 }); changed();
    };
    $$('[data-fpaid]', el).forEach((b) => b.onclick = () => { const f = m.fixed.find((x) => x.id === b.dataset.fpaid); f.paid = billPaid(f) ? '' : monthKey(); changed(); });
    bindEdit(el, 'fx', (id) => m.fixed.find((x) => x.id === id));
    $$('[data-fdel]', el).forEach((b) => b.onclick = () => { m.fixed = m.fixed.filter((x) => x.id !== b.dataset.fdel); changed(); });
  },

  // ---- 구매 담당: 장보기 ----
  shopping(el) {
    const m = state.data.money;
    el.innerHTML = `
      <div class="say">${esc(FACTS.shopping().join(' '))}</div>
      <ul class="row-list check">${m.shopping.map((s) => editable('sh', s.id, s, `<li class="${s.done ? 'on' : ''}" data-sh="${s.id}"><span>${s.done ? '✅' : '⬜'}</span><div class="main"><div class="t">${esc(s.text)}</div></div>${editBtn('sh', s.id)}<button class="btn btn-small btn-ghost" data-shdel="${s.id}">✕</button></li>`)).join('') || '<li class="empty">없음</li>'}</ul>
      <div class="inline"><input class="field grow" id="sh-in" placeholder="살 것" /><button class="btn btn-small" data-act="sh">추가</button>
      <button class="btn btn-small btn-ghost" data-act="clear">산 것 지우기</button></div>`;
    $('[data-act=sh]', el).onclick = () => { const t = $('#sh-in', el).value.trim(); if (t) { m.shopping.push({ id: uid(), text: t, done: false }); changed(); } };
    $('#sh-in', el).onkeydown = (e) => { if (e.key === 'Enter') $('[data-act=sh]', el).click(); };
    $('[data-act=clear]', el).onclick = () => { m.shopping = m.shopping.filter((x) => !x.done); changed(); };
    $$('[data-sh]', el).forEach((li) => li.onclick = (e) => {
      if (e.target.closest('[data-shdel]')) return;
      const s = m.shopping.find((x) => x.id === li.dataset.sh); s.done = !s.done; changed();
    });
    bindEdit(el, 'sh', (id) => m.shopping.find((x) => x.id === id));
    $$('[data-shdel]', el).forEach((b) => b.onclick = () => { m.shopping = m.shopping.filter((x) => x.id !== b.dataset.shdel); changed(); });
  },

  // ---- 운동 코치 / 학습 코치: 시간 기록 + 7일 막대 ----
  fitness(el) {
    logPanel(el, 'exercise', '운동', '🏃', 'fitness');
    const l = autoLine();
    $('.say', el).insertAdjacentHTML('afterend', l ? `<div class="s">${esc(l)}</div>` : `<div class="s muted">폰의 '비서실 자동화' 앱에서 운동 권한을 켜면 삼성헬스 운동·걸음 수가 자동으로 들어와요. (토큰은 지원 → 폰 연결에서 만들어요)</div>`);
  },
  study(el) {
    el.innerHTML = `<div class="say">${esc(FACTS.study().join(' '))}</div><h4>📖 독서</h4><div data-log="study"></div><h4>🌱 자기계발</h4><div class="s muted">강의·자격증·외국어·글쓰기처럼 나를 키우는 시간</div><div data-log="growth"></div>`;
    logPanel($('[data-log=study]', el), 'study', '독서', '📖', 'study', true);
    logPanel($('[data-log=growth]', el), 'growth', '자기계발', '🌱', 'study', true);
  },

  // ---- 대외협력: 연락처·생일·기념일 ----
  contacts(el) {
    const cs = state.data.contacts, up = upcomingDates(60);
    el.innerHTML = `
      <div class="say">${esc(FACTS.contacts().join(' '))}</div>
      <h4>다가오는 날 (60일)</h4>
      <ul class="row-list">${up.map((u) => `<li><div class="time">${u.days ? 'D-' + u.days : '오늘'}</div><div class="main"><div class="t">${esc(u.name)}님 ${u.label}</div></div></li>`).join('') || '<li class="empty">없음</li>'}</ul>
      <h4>챙기는 사람 (${cs.length})</h4>
      <ul class="row-list">${cs.map((c) => editable('ct', c.id, c, `<li><div class="main"><div class="t">${esc(c.name)} <span class="muted">${esc(c.relation || '')}</span></div><div class="s">${c.birthday ? '🎂 ' + esc(c.birthday) : ''} ${c.anniversary ? '💐 ' + esc(c.anniversary) : ''} ${esc(c.memo || '')}</div></div>${editBtn('ct', c.id)}<button class="btn btn-small btn-ghost" data-cdel="${c.id}">✕</button></li>`)).join('') || '<li class="empty">아직 없어요</li>'}</ul>
      <h4>새 사람 추가</h4>
      <div class="grid2"><input class="field" id="ct-name" placeholder="이름" /><input class="field" id="ct-rel" placeholder="관계 (예: 친구, 고객)" />
        <label class="lbl">생일<input class="field" type="date" id="ct-bd" /></label><label class="lbl">기념일<input class="field" type="date" id="ct-an" /></label></div>
      <input class="field" id="ct-memo" placeholder="메모 (선물 아이디어 등)" style="width:100%;margin-top:6px" />
      <div class="inline end"><button class="btn btn-small btn-primary" data-act="add">추가</button></div>
      <div class="s muted">생일·기념일 당일 오전 9시, 전날 오후 8시에 알려 드려요. 연도는 저장하지 않아요.</div>`;
    $('[data-act=add]', el).onclick = () => {
      const name = $('#ct-name', el).value.trim(); if (!name) return toast('이름을 입력해 주세요');
      const md = (v) => (v ? v.slice(5) : '');
      cs.push({ id: uid(), name, relation: $('#ct-rel', el).value.trim(), birthday: md($('#ct-bd', el).value), anniversary: md($('#ct-an', el).value), memo: $('#ct-memo', el).value.trim() });
      changed(); ctx.say('contacts', `${name}님, 잘 챙길게요!`);
    };
    bindEdit(el, 'ct', (id) => cs.find((x) => x.id === id));
    $$('[data-cdel]', el).forEach((b) => b.onclick = () => { if (!confirm('삭제할까요?')) return; state.data.contacts = cs.filter((x) => x.id !== b.dataset.cdel); changed(); });
  },
  mail(el) {
    const m = state.mails;
    el.innerHTML = `
      <div class="say">${demoNote()}${state.mailError ? esc(state.mailError) : !state.mailsLoaded ? '메일함을 확인하고 있어요…'
        : m.length ? `최근 3일간 안 읽은 메일이 <b>${m.length}통</b> 있어요. 읽은 건 <b>확인</b>, 답장·처리가 필요하면 <b>할 일로</b> 서연에게 넘겨 주세요.` : '안 읽은 메일이 없어요. 깔끔하네요!'}</div>
      <h4>안 읽은 메일</h4>
      <ul class="row-list">${m.map((x, i) => `
        <li><div class="main"><div class="t">${esc(x.subject || '(제목 없음)')}</div><div class="s">${esc(x.from)} · ${esc(x.snippet)}</div></div>
        <div class="inline"><button class="btn btn-small btn-ghost" data-ok="${i}">확인</button><button class="btn btn-small" data-todo="${i}">할 일로</button></div></li>`).join('') || '<li class="empty">없음</li>'}</ul>
      <div class="inline"><button class="btn btn-small" data-act="refresh">새로고침</button>
      <a class="btn btn-small btn-ghost" href="https://mail.google.com/" target="_blank" rel="noopener">Gmail 열기</a></div>`;
    // 처리한 메일은 기억해 두고 하나 목록에서 뺌 (Gmail 쪽 읽음 처리는 권한상 못 함)
    const done = (x) => {
      if (x.id) state.data.mailHandled = { ...(state.data.mailHandled || {}), [x.id]: Date.now() };
      state.mails = state.mails.filter((y) => y !== x);
    };
    // 확인: 읽었으니 목록에서만 빼기. 체크리스트에는 안 넣음 → 서연 업무와 겹치지 않게
    $$('[data-ok]', el).forEach((b) => b.onclick = () => {
      done(m[+b.dataset.ok]); save(); ctx.refresh(); ctx.rerenderPanel(); ctx.say('mail', '확인했어요.');
    });
    // 할 일로: 답장·처리가 필요한 메일만 서연의 할 일로 넘김
    $$('[data-todo]', el).forEach((b) => b.onclick = () => {
      const x = m[+b.dataset.todo]; done(x);
      ctx.addItem({ type: 'todo', title: `메일 처리: ${x.subject || '(제목 없음)'}`, note: x.from, source: 'mail', link: x.link });
      ctx.say('mail', '서연에게 할 일로 넘겼어요!');
    });
    $('[data-act=refresh]', el).onclick = () => ctx.loadMail().then(ctx.rerenderPanel);
  },

  calendar(el) {
    const ev = state.events; const now = Date.now(); const s = S();
    el.innerHTML = `
      <div class="say">${demoNote()}${state.eventError ? esc(state.eventError) : !state.eventsLoaded ? '캘린더를 확인하고 있어요…'
        : ev.length ? `오늘 일정 <b>${ev.length}건</b>. ${esc(calendarStatus())}.` : '오늘은 일정이 없어요.'}</div>
      <h4>오늘 일정 · 알림 시점 (눌러서 켜고 끄기)</h4>
      <ul class="row-list">${ev.map((e, i) => {
        const offs = state.data.eventAlarms[e.id] || s.alarmOffsets;
        return `<li class="${e.end < now ? 'past' : ''} col">
          <div class="rowline"><div class="time">${e.allDay ? '종일' : hhmm(e.start)}</div>
          <div class="main"><div class="t">${esc(e.title)}</div><div class="s">${esc(e.location || '')}</div></div>
          <button class="btn btn-small" data-prep="${i}">＋준비</button></div>
          ${e.allDay ? '' : `<div class="chips">${[60, 10, 0].map((o) => `<button class="chip ${offs.includes(o) ? 'on' : ''}" data-ev="${esc(e.id)}" data-off="${o}">🔔 ${offsetLabel(o)}</button>`).join('')}</div>`}
        </li>`;
      }).join('') || '<li class="empty">없음</li>'}</ul>
      ${weekHTML()}
      <div class="inline"><button class="btn btn-small" data-act="refresh">새로고침</button>
      <a class="btn btn-small btn-ghost" href="https://calendar.google.com/" target="_blank" rel="noopener">캘린더 열기</a></div>`;
    $$('[data-prep]', el).forEach((b) => b.onclick = () => {
      const e = ev[+b.dataset.prep];
      ctx.addItem({ type: 'todo', title: `준비: ${e.title}`, due: ymd(new Date(e.start)), source: 'calendar', link: e.link });
    });
    $$('[data-ev]', el).forEach((b) => b.onclick = () => {
      const id = b.dataset.ev, off = +b.dataset.off;
      const cur = state.data.eventAlarms[id] || [...s.alarmOffsets];
      state.data.eventAlarms[id] = cur.includes(off) ? cur.filter((x) => x !== off) : [...cur, off];
      changed();
    });
    $('[data-act=refresh]', el).onclick = () => ctx.loadCalendar().then(ctx.rerenderPanel);
  },

  commute(el) {
    commuteEditDay = commuteEditDay && commuteEditDay <= ymd() ? commuteEditDay : '';
    const c = state.data.commute; const l = todayLog(); const s = S();
    // 이번 주(월~일) 근무시간
    const now = new Date(); const mon = new Date(now); mon.setDate(now.getDate() - ((now.getDay() + 6) % 7)); mon.setHours(0, 0, 0, 0);
    let mins = 0;
    for (const [d, v] of Object.entries(c.log)) {
      if (new Date(d + 'T00:00') >= mon && v.in) mins += ((v.out ? new Date(v.out) : (d === ymd() ? now : new Date(v.in))) - new Date(v.in)) / 60000;
    }
    el.innerHTML = `
      <div class="say">${esc(commuteStatus())}</div>
      <div class="stats">
        <div class="stat"><b>${l.in ? hhmm(l.in) : '--:--'}</b><span>출근</span></div>
        <div class="stat"><b>${l.out ? hhmm(l.out) : '--:--'}</b><span>퇴근</span></div>
        <div class="stat"><b>${(mins / 60).toFixed(1)}h</b><span>이번 주</span></div>
      </div>
      <div class="inline">
        ${!l.in ? '<button class="btn btn-primary grow" data-act="in">🏢 출근하기</button>' : !l.out ? '<button class="btn btn-primary grow" data-act="out">🏠 퇴근하기</button>' : '<button class="btn grow" data-act="undo">퇴근 기록 취소</button>'}
      </div>
      <details class="cm-edit"${commuteEditDay ? ' open' : ''}><summary>✏️ 출퇴근 시간 수정</summary>
        <div class="cm-grid">
          <label>날짜<input type="date" class="field" id="cm-day" value="${commuteEditDay || ymd()}" max="${ymd()}" /></label>
          <label>출근<input type="time" class="field" id="cm-in" /></label>
          <label>퇴근<input type="time" class="field" id="cm-out" /></label>
        </div>
        <div class="inline"><button class="btn btn-small btn-primary" id="cm-save">저장</button><button class="btn btn-small btn-ghost" id="cm-del">이 날 기록 지우기</button></div>
        <div class="s muted">퇴근 칸을 비우면 출근만 기록돼요. 밤샘 근무처럼 퇴근이 출근보다 이르면 다음 날 퇴근으로 저장해요.</div>
      </details>
      <div class="s muted">퇴근 ${s.leaveReminder}분 전(${s.workEnd} 기준)에 남은 할 일 정리 알림을 보내요.</div>`;
    // 시간 수정: 날짜를 고르면 그날 기록을 채워 보여 줌
    const toHM = (iso) => (iso ? hhmm(iso) : '');
    const fill = () => { const v = c.log[$('#cm-day', el).value] || {}; $('#cm-in', el).value = toHM(v.in); $('#cm-out', el).value = toHM(v.out); };
    fill(); $('#cm-day', el).onchange = fill;
    $('#cm-save', el).onclick = () => {
      const d = $('#cm-day', el).value, tin = $('#cm-in', el).value, tout = $('#cm-out', el).value;
      if (!d) return toast('날짜를 골라 주세요');
      if (!tin) return toast('출근 시간을 넣어 주세요');
      const at = (day, t) => new Date(`${day}T${t}:00`);
      const inAt = at(d, tin); let outAt = tout ? at(d, tout) : null;
      if (outAt && outAt <= inAt) outAt.setDate(outAt.getDate() + 1);   // 자정 넘긴 퇴근
      if (inAt > new Date()) return toast('아직 오지 않은 시간이에요');
      c.log[d] = { in: inAt.toISOString(), ...(outAt ? { out: outAt.toISOString() } : {}) };
      commuteEditDay = d; changed(); toast(`${d} 출퇴근 시간을 고쳤어요`); ctx.say('commute', '기록 고쳐 뒀어요! ✏️');
    };
    $('#cm-del', el).onclick = () => {
      const d = $('#cm-day', el).value; if (!c.log[d]) return toast('이 날은 기록이 없어요');
      if (!confirm(`${d} 출퇴근 기록을 지울까요?`)) return;
      delete c.log[d]; commuteEditDay = d; changed(); toast('기록을 지웠어요');
    };
    const act = (n, f) => { const b = $(`[data-act=${n}]`, el); if (b) b.onclick = f; };
    act('in', () => { c.log[ymd()] = { in: new Date().toISOString() }; changed(); ctx.say('commute', '좋은 하루 보내세요! 🏢'); });
    act('out', () => { c.log[ymd()].out = new Date().toISOString(); changed(); ctx.say('commute', '오늘도 수고 많으셨어요 🏠'); });
    act('undo', () => { delete c.log[ymd()].out; changed(); });
  },

  tasks(el) {
    const o = openItems(); const items = state.data.items;
    const od = o.filter(isOverdue);
    const urgent = [...o].sort(sortItems).slice(0, 5);
    const doneToday = items.filter((i) => i.done && i.doneAt?.startsWith(ymd())).length;
    el.innerHTML = `
      <div class="say">${o.length ? `오늘 끝낸 일 <b>${doneToday}건</b>, 남은 일 <b>${o.length}건</b>.${od.length ? ` 마감 지난 일 <b>${od.length}건</b>부터 봐 주세요.` : ''}` : '남은 일이 없어요. 수고하셨어요! 🎉'}</div>
      <div class="stats">
        <div class="stat"><b>${o.filter((i) => i.type === 'todo').length}</b><span>해야 할 일</span></div>
        <div class="stat"><b>${o.filter((i) => i.type === 'review').length}</b><span>확인해 줄 일</span></div>
        <div class="stat"><b style="color:${od.length ? 'var(--danger)' : 'inherit'}">${od.length}</b><span>마감 지남</span></div>
      </div>
      <h4>먼저 할 일 (중요도·마감 순)</h4>
      <ul class="row-list">${urgent.map((i) => editable('tk', i.id, i, `
        <li><div class="main"><div class="t">${esc(i.title)}</div><div class="s">${i.type === 'review' ? '확인 필요' : '할 일'}${i.due ? ' · 마감 ' + esc(i.due) : ''}</div></div>
        <button class="btn btn-small" data-done="${i.id}">완료</button>${editBtn('tk', i.id)}</li>`)).join('') || '<li class="empty">없음</li>'}</ul>`;
    bindEdit(el, 'tk', (id) => items.find((x) => x.id === id), { done: () => { changed(); ctx.renderList(); } });
    $$('[data-done]', el).forEach((b) => b.onclick = () => ctx.toggleItem(b.dataset.done));
  },

  project(el) {
    const ps = state.data.projects;
    el.innerHTML = `
      <div class="say">프로젝트마다 마감·진행률·다음 행동을 챙겨요. 다음 행동은 체크리스트로 보낼 수 있어요.</div>
      <ul class="row-list">${ps.map((p) => {
        const dl = p.due ? daysLeft(p.due) : null;
        const open = state.data.items.filter((i) => i.project === p.id && !i.done).length;
        return editable('pj', p.id, p, `<li class="col">
          <div class="rowline"><div class="main"><div class="t">${esc(p.name)}</div>
            <div class="s">${p.due ? `마감 ${esc(p.due)} · ${dl < 0 ? `<b style="color:var(--danger)">${-dl}일 지남</b>` : `D-${dl}`}` : '마감 없음'} · 남은 할 일 ${open}</div></div>
            ${editBtn('pj', p.id)}<button class="btn btn-small btn-ghost" data-pdel="${p.id}">✕</button></div>
          <div class="rowline"><input type="range" min="0" max="100" step="10" value="${p.progress}" data-prog="${p.id}" class="grow" /><b class="pct">${p.progress}%</b></div>
          <div class="rowline"><input class="field grow" value="${esc(p.next || '')}" placeholder="다음 행동" data-next="${p.id}" />
            <button class="btn btn-small" data-send="${p.id}">→할 일</button></div>
        </li>`);
      }).join('') || '<li class="empty">프로젝트를 추가해 보세요</li>'}</ul>
      <h4>새 프로젝트</h4>
      <div class="inline"><input class="field grow" id="pj-name" placeholder="프로젝트 이름" /><input class="field" type="date" id="pj-due" />
      <button class="btn btn-small btn-primary" data-act="add">추가</button></div>`;
    $('[data-act=add]', el).onclick = () => {
      const name = $('#pj-name', el).value.trim(); if (!name) return;
      ps.push({ id: uid(), name, due: $('#pj-due', el).value || null, progress: 0, next: '', createdAt: new Date().toISOString() }); changed();
    };
    bindEdit(el, 'pj', (id) => ps.find((p) => p.id === id));
    $$('[data-prog]', el).forEach((r) => {
      r.oninput = () => { r.nextElementSibling.textContent = r.value + '%'; };
      r.onchange = () => { ps.find((p) => p.id === r.dataset.prog).progress = +r.value; changed(); if (+r.value === 100) ctx.say('project', '프로젝트 완료! 🎉'); };
    });
    $$('[data-next]', el).forEach((i) => i.onchange = () => { ps.find((p) => p.id === i.dataset.next).next = i.value.trim(); save(); });
    $$('[data-send]', el).forEach((b) => b.onclick = () => {
      const p = ps.find((x) => x.id === b.dataset.send); const t = $(`[data-next="${p.id}"]`, el).value.trim();
      if (!t) return toast('다음 행동을 먼저 적어 주세요');
      p.next = ''; ctx.addItem({ type: 'todo', title: `[${p.name}] ${t}`, due: p.due, source: 'project', project: p.id });
    });
    $$('[data-pdel]', el).forEach((b) => b.onclick = () => {
      if (!confirm('이 프로젝트를 삭제할까요? (체크리스트 항목은 남아요)')) return;
      state.data.projects = ps.filter((p) => p.id !== b.dataset.pdel); changed();
    });
  },

  money(el) {
    const m = state.data.money; const mk = monthKey();
    const month = m.expenses.filter((e) => e.date.startsWith(mk));
    const byCat = {}; month.forEach((e) => { byCat[e.cat] = (byCat[e.cat] || 0) + Number(e.amount); });
    const cats = MONEY_CATS, rows = [...month].sort((a, b) => a.date.localeCompare(b.date)).reverse();
    el.innerHTML = `
      <div class="say">이번 달 지출 <b>${won(monthTotal())}</b>${Object.keys(byCat).length ? ' · ' + Object.entries(byCat).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([c, v]) => `${esc(c)} ${won(v)}`).join(', ') : ''}</div>
      ${pendingHTML()}
      <h4>지출 기록</h4>
      <div class="inline"><input class="field" style="width:110px" type="number" inputmode="numeric" id="ex-amt" placeholder="금액" />
        <select class="field" id="ex-cat">${cats.map((c) => `<option>${c}</option>`).join('')}</select>
        <input class="field grow" id="ex-memo" placeholder="메모" /><button class="btn btn-small btn-primary" data-act="ex">기록</button></div>
      <ul class="row-list">${(moneyAll ? rows : rows.slice(0, 8)).map((e) => editable('ex', e.id, e, `<li><div class="time">${esc(e.date.slice(5))}</div><div class="main"><div class="t">${won(e.amount)} · ${esc(e.cat)}</div><div class="s">${esc(e.memo)}</div></div>${editBtn('ex', e.id)}<button class="btn btn-small btn-ghost" data-exdel="${e.id}">✕</button></li>`)).join('') || '<li class="empty">이번 달 기록 없음</li>'}</ul>
      ${rows.length > 8 ? `<button class="btn btn-small btn-ghost" data-act="all">${moneyAll ? '최근 8건만 보기' : `이번 달 ${rows.length}건 모두 보기`}</button>` : ''}`;
    $('[data-act=ex]', el).onclick = () => {
      const amount = Number($('#ex-amt', el).value); if (!amount) return toast('금액을 입력해 주세요');
      m.expenses.push({ id: uid(), date: ymd(), amount, cat: $('#ex-cat', el).value, memo: $('#ex-memo', el).value.trim() }); changed();
    };
    const all = $('[data-act=all]', el); if (all) all.onclick = () => { moneyAll = !moneyAll; ctx.rerenderPanel(); };
    bindEdit(el, 'ex', (id) => m.expenses.find((x) => x.id === id));
    $$('[data-exdel]', el).forEach((b) => b.onclick = () => { m.expenses = m.expenses.filter((x) => x.id !== b.dataset.exdel); changed(); });
    bindPending(el, changed);
  },

  routine(el) {
    const r = state.data.routines; const h = state.data.health.log; const al = (r.alarms ||= {});
    el.innerHTML = `
      <div class="say">오늘 루틴 <b>${r.checked.length}/${r.list.length}</b>${r.checked.length === r.list.length && r.list.length ? ' · 완벽해요! 🌿' : ''}</div>
      <h4>매일 루틴</h4>
      <ul class="row-list check">${r.list.map((x, i) => `
        <li class="${r.checked.includes(x) ? 'on' : ''}" data-r="${i}"><span>${r.checked.includes(x) ? '✅' : '⬜'}</span>
        <div class="main"><div class="t">${esc(x)}</div></div>
        <button class="btn btn-small btn-ghost" data-ralarm="${i}" aria-label="${esc(x)} 알림 설정">${al[x] ? `⏰ ${esc(al[x])}` : '🔕'}</button>
        <button class="btn btn-small btn-ghost" data-rdel="${i}">✕</button></li>`).join('') || '<li class="empty">루틴을 추가해 보세요</li>'}</ul>
      ${askAlarm && r.list.includes(askAlarm) ? `<div class="rt-ask">
        <div class="t">⏰ '<b>${esc(askAlarm)}</b>' 알림도 등록할까요?</div>
        <div class="inline"><input type="time" class="field" id="rt-time" value="${esc(al[askAlarm] || '09:00')}" />
          <button class="btn btn-small btn-primary" data-act="ralarm-ok">${al[askAlarm] ? '시각 바꾸기' : '알림 등록'}</button>
          ${al[askAlarm] ? '<button class="btn btn-small" data-act="ralarm-off">알림 끄기</button>' : ''}
          <button class="btn btn-small btn-ghost" data-act="ralarm-no">${al[askAlarm] ? '닫기' : '괜찮아요'}</button></div>
      </div>` : ''}
      <div class="inline"><input class="field grow" id="rt-in" placeholder="새 루틴 (예: 영양제 먹기)" /><button class="btn btn-small" data-act="radd">추가</button></div>
      <details class="cm-edit" data-keep="rt"><summary>✏️ 매일 루틴 순서·이름 고치기</summary>${editRows('rt', r.list)}</details>
      ${skinHTML()}
`;
    bindSkin(el); bindEditRows(el); keepOpen(el);
    $$('[data-r]', el).forEach((li) => li.onclick = (e) => {
      if (e.target.closest('[data-rdel],[data-ralarm]')) return;
      const x = r.list[+li.dataset.r];
      r.checked = r.checked.includes(x) ? r.checked.filter((y) => y !== x) : [...r.checked, x]; changed();
      if (r.checked.length === r.list.length) ctx.say('routine', '오늘 루틴 완벽해요! 🌿');
    });
    $$('[data-rdel]', el).forEach((b) => b.onclick = () => {
      const x = r.list[+b.dataset.rdel]; r.list.splice(+b.dataset.rdel, 1); r.checked = r.checked.filter((y) => y !== x); changed();
    });
    // 루틴을 추가하면 알림 등록 여부를 물어봄 (⏰/🔕 버튼으로 나중에 바꿀 수도 있음)
    $('[data-act=radd]', el).onclick = () => { const v = $('#rt-in', el).value.trim(); if (v && !r.list.includes(v)) { r.list.push(v); askAlarm = v; changed(); } };
    $('#rt-in', el).onkeydown = (e) => { if (e.key === 'Enter') $('[data-act=radd]', el).click(); };
    $$('[data-ralarm]', el).forEach((b) => b.onclick = () => { const x = r.list[+b.dataset.ralarm]; askAlarm = askAlarm === x ? '' : x; ctx.rerenderPanel(); });
    const ok = $('[data-act=ralarm-ok]', el);
    if (ok) {
      ok.onclick = () => { const t = $('#rt-time', el).value; if (!t) return toast('시각을 골라 주세요'); al[askAlarm] = t; toast(`매일 ${t}에 '${askAlarm}' 알림을 드릴게요`); askAlarm = ''; changed(); };
      $('[data-act=ralarm-no]', el).onclick = () => { askAlarm = ''; ctx.rerenderPanel(); };
      const off = $('[data-act=ralarm-off]', el); if (off) off.onclick = () => { delete al[askAlarm]; askAlarm = ''; changed(); };
    }
  },

  notes(el) {
    const notes = state.data.notes;
    el.innerHTML = `
      <div class="say">떠오르는 생각, 회의 메모, 오늘 한 일을 적어 두세요. 할 일로 바꿀 수도 있어요.</div>
      <textarea class="field memo" id="memo-in" placeholder="메모를 입력하세요"></textarea>
      <div class="inline"><button class="btn btn-small btn-primary" data-act="save">메모 저장</button><button class="btn btn-small" data-act="todo">할 일로 바로 추가</button></div>
      <h4>최근 메모</h4>
      <ul class="row-list">${notes.slice().reverse().map((n) => editable('nt', n.id, n, `
        <li><div class="main"><div class="t wrap">${esc(n.text)}</div><div class="s">${esc(new Date(n.at).toLocaleString('ko-KR'))}</div></div>
        <button class="btn btn-small" data-to="${n.id}">→할 일</button>${editBtn('nt', n.id)}<button class="btn btn-small btn-ghost" data-del="${n.id}">✕</button></li>`)).join('') || '<li class="empty">아직 메모가 없어요</li>'}</ul>`;
    const input = $('#memo-in', el);
    $('[data-act=save]', el).onclick = () => { const t = input.value.trim(); if (!t) return; notes.push({ id: uid(), text: t, at: new Date().toISOString() }); changed(); ctx.say('notes', '잘 적어 뒀어요 📝'); };
    $('[data-act=todo]', el).onclick = () => { const t = input.value.trim(); if (!t) return; ctx.addItem({ type: 'todo', title: t, source: 'notes' }); input.value = ''; };
    $$('[data-to]', el).forEach((b) => b.onclick = () => { const n = notes.find((x) => x.id === b.dataset.to); ctx.addItem({ type: 'todo', title: n.text.split('\n')[0].slice(0, 80), note: n.text, source: 'notes' }); });
    bindEdit(el, 'nt', (id) => notes.find((x) => x.id === id));
    $$('[data-del]', el).forEach((b) => b.onclick = () => { state.data.notes = notes.filter((x) => x.id !== b.dataset.del); changed(); });
  },
};

// 운동·공부 공용 패널
for (const a of DEV_AGENTS) RENDER[a.id] = (el) => devPanel(el, a.id);
for (const a of AGENTS.filter((x) => x.lead)) {
  const own = RENDER[a.id];
  RENDER[a.id] = (el) => {
    own(el);
    const mem = AGENTS.filter((x) => x.dept === a.dept && x.id !== a.id);
    el.insertAdjacentHTML('beforeend', `<h4>👥 팀원 관리</h4><div class="s">${esc(teamLine(a))}</div><ul class="row-list check">${mem.map(teamRow).join('')}</ul>`);
    $$('[data-go]', el).forEach((li) => li.onclick = () => ctx.openAgent?.(li.dataset.go));
  };
}
function logPanel(el, key, label, icon, agentId, noSay = false) {
  const h = state.data.health.log, t = dayVal(ymd(), key);
  const days = [...Array(7)].map((_, i) => { const d = new Date(); d.setDate(d.getDate() - (6 - i)); return ymd(d); });
  const max = Math.max(60, ...days.map((d) => dayVal(d, key)));
  el.innerHTML = `
    ${noSay ? '' : `<div class="say">${esc(FACTS[agentId]().join(' '))}</div>`}
    <div class="stats"><div class="stat"><b>${t}</b><span>오늘(분)</span></div><div class="stat"><b>${weekSum(key)}</b><span>이번 주(분)</span></div><div class="stat"><b>${days.filter((d) => dayVal(d, key)).length}/7</b><span>한 날</span></div></div>
    <div class="inline">${icon} <button class="btn btn-small" data-add="10">+10분</button><button class="btn btn-small" data-add="30">+30분</button><button class="btn btn-small" data-add="60">+60분</button>
      <button class="btn btn-small btn-ghost" data-act="reset">오늘 초기화</button></div>
    <div class="bars">${days.map((d) => `<div class="bar" title="${d}"><div class="stack"><i class="${key === 'exercise' ? 'ex' : 'st'}" style="height:${dayVal(d, key) / max * 100}%"></i></div><span>${'일월화수목금토'[new Date(d + 'T00:00').getDay()]}</span></div>`).join('')}</div>
    <div class="s muted">최근 7일 ${label} 시간</div>
    <details class="cm-edit" data-keep="log-${key}"><summary>✏️ ${label} 시간 고치기</summary>
      <div class="cm-grid"><label>날짜<input type="date" class="field" data-lg="day" value="${logDay[key] || ymd()}" max="${ymd()}" /></label><label>시간(분)<input type="number" min="0" max="1440" inputmode="numeric" class="field" data-lg="min" /></label></div>
      <div class="inline"><button class="btn btn-small btn-primary" data-lg="ok">저장</button></div>
      ${key === 'exercise' ? '<div class="s muted">삼성헬스 자동 기록이 더 크면 화면에는 그 값이 보여요.</div>' : ''}</details>`;
  keepOpen(el);
  const day = $('[data-lg=day]', el), min = $('[data-lg=min]', el), fill = () => { min.value = h[day.value]?.[key] || 0; };
  fill(); day.onchange = fill;
  $('[data-lg=ok]', el).onclick = () => {
    const v = Math.round(Number(min.value)); if (!day.value || !(v >= 0 && v <= 1440)) return toast('날짜와 0~1440분 사이의 시간을 넣어 주세요');
    h[day.value] = { exercise: 0, study: 0, growth: 0, ...h[day.value], [key]: v }; logDay[key] = day.value; changed(); toast('고쳤어요');
  };
  $$('[data-add]', el).forEach((b) => b.onclick = () => {
    h[ymd()] = { exercise: 0, study: 0, growth: 0, ...h[ymd()] }; h[ymd()][key] += +b.dataset.add; changed();
    ctx.say(agentId, pickOne(['좋아요! 기록했어요!', '꾸준함 최고예요!', '오늘도 한 걸음!']));
  });
  $('[data-act=reset]', el).onclick = () => { if (h[ymd()]) { h[ymd()][key] = 0; changed(); } };
}

// ---------- 날씨 (Open-Meteo, 키 불필요) ----------
const WMO = { 0: '맑음', 1: '대체로 맑음', 2: '구름 조금', 3: '흐림', 45: '안개', 48: '안개', 51: '이슬비', 53: '이슬비', 55: '이슬비', 61: '비', 63: '비', 65: '강한 비', 71: '눈', 73: '눈', 75: '많은 눈', 80: '소나기', 81: '소나기', 82: '강한 소나기', 95: '뇌우' };
// 위치: 한 번 받은 좌표는 기기에 저장해 두고, 새 위치를 못 받으면(실내·첫 측위 지연) 그걸로 대신 씀
const LOC_KEY = 'office.lastLoc';
const lastLoc = () => { try { return JSON.parse(localStorage.getItem(LOC_KEY)); } catch { return null; } };
let weatherBusy = false;
async function fetchWeather(la, lo, approx) {
  const r = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${la.toFixed(2)}&longitude=${lo.toFixed(2)}&current=temperature_2m,weather_code&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=auto&forecast_days=1`);
  if (!r.ok) throw new Error('weather ' + r.status);
  const d = await r.json();
  state.weather = {
    temp: Math.round(d.current.temperature_2m), text: WMO[d.current.weather_code] || '날씨',
    min: Math.round(d.daily.temperature_2m_min[0]), max: Math.round(d.daily.temperature_2m_max[0]), rain: d.daily.precipitation_probability_max[0] ?? 0,
    approx, at: Date.now(),
  };
  ctx.rerenderPanel();
  if (state.weather.rain >= 50) ctx.say('route', '오늘 비 소식 있어요 ☔');
}
export function loadWeather(quiet = false) {
  if (weatherBusy) return;
  if (!navigator.geolocation) return toast('이 기기는 위치를 지원하지 않아요');
  weatherBusy = true;
  if (!quiet) toast('현재 위치 확인 중…');
  const fallback = async (msg) => {
    const c = lastLoc();
    try {
      if (c) { await fetchWeather(c.la, c.lo, true); if (!quiet) toast('위치를 못 받아서 마지막 위치 기준으로 보여드려요'); }
      else if (!quiet) toast(msg);
    } catch { if (!quiet) toast('날씨를 불러오지 못했어요'); }
    weatherBusy = false;
  };
  navigator.geolocation.getCurrentPosition(async (pos) => {
    const { latitude: la, longitude: lo } = pos.coords;
    localStorage.setItem(LOC_KEY, JSON.stringify({ la, lo, at: Date.now() }));
    try { await fetchWeather(la, lo, false); } catch { if (!quiet) toast('날씨를 불러오지 못했어요'); }
    weatherBusy = false;
  }, (e) => fallback(e.code === 1 ? '위치 권한이 필요해요 (브라우저 설정에서 허용해 주세요)' : '위치를 찾지 못했어요. 잠시 뒤 다시 눌러 주세요'),
  { timeout: 25000, maximumAge: 60 * 60000, enableHighAccuracy: false });
}
// 예전에 위치를 받은 적이 있으면 앱을 열 때 조용히 날씨를 미리 불러옴
export function autoWeather() { if (lastLoc() && !state.weather) loadWeather(true); }

// ---------- 체크리스트 정렬 ----------
const PRIO = { high: 0, normal: 1, low: 2 };
export function sortItems(a, b) {
  return (PRIO[a.priority] - PRIO[b.priority]) || (a.due || '9999').localeCompare(b.due || '9999') || a.createdAt.localeCompare(b.createdAt);
}
