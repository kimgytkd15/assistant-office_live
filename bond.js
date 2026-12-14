// 직원 호감도: 하트 0~5개, 0.5개 단위. 저장은 반 하트 단위 정수 v(0~10)로 state.data.bond[id]에.
//   오르는 법: 대화(하루 첫 대화), 면담(안부·칭찬·고민), 커피 — 항목마다 하루 한 번, 직원당 하루 최대 하트 1개
//   내리는 법: 2주(14일) 동안 대화도 업무 보기도 없으면 0.5개씩 (14일마다 반복)
import { ymd, state, save, toast } from './core.js';

const MAX = 10, DAILY_CAP = 3, DECAY_DAYS = 14;   // 하루에 직원별 3번까지 (+0.5씩)
export const TIERS = ['사무적', '약간 친근', '매우 친근', '애인'];
const dayNum = (d) => Math.floor(new Date(d + 'T00:00:00').getTime() / 86400000);

function rec(id) {
  const all = (state.data.bond ||= {});
  const b = (all[id] ||= { v: 0 });
  b.day ||= {}; b.last ||= ymd(); b.dec ||= 0;
  return b;
}
export const bondV = (id) => rec(id).v;
// 호감도가 바뀔 때 알림 받기 (화면에 +0.5 / -0.5 띄우기용): cb(id, 하트 변화량)
const listeners = new Set();
export const onBondChange = (cb) => listeners.add(cb);
const emit = (id, d) => listeners.forEach((cb) => { try { cb(id, d); } catch { /* 표시 실패는 무시 */ } });
// 오늘 오른 양(하트) / 하루 최대(하트)
export const todayGain = (id) => { const b = rec(id); return (b.gain?.date === ymd() ? b.gain.n : 0) / 2; };
export const DAILY_MAX = DAILY_CAP / 2;
export const todayTimes = (id) => { const b = rec(id); return b.gain?.date === ymd() ? b.gain.n : 0; };
export const heartsOf = (id) => rec(id).v / 2;
// 0: 사무적(0~1.5) · 1: 약간 친근(2~3) · 2: 매우 친근(3.5~4.5) · 3: 애인(5)
export const tierOf = (id) => { const v = rec(id).v; return v >= MAX ? 3 : v >= 7 ? 2 : v >= 4 ? 1 : 0; };

// 대화하거나 업무를 보면 "찾아온 날"로 기록 → 감소 시계 초기화
export function touchBond(id) { const b = rec(id); if (b.last !== ymd() || b.dec) { b.last = ymd(); b.dec = 0; save(); } }

// 호감도 올리기. 같은 이유는 하루 한 번, 하루 합계는 하트 1개까지. 오르면 true
export function addBond(id, reason, name) {
  const b = rec(id), today = ymd();
  if (b.day[reason] === today || b.v >= MAX) return false;
  if (b.gain?.date !== today) b.gain = { date: today, n: 0 };
  if (b.gain.n >= DAILY_CAP) return false;
  const before = tierOf(id);
  b.day[reason] = today; b.gain.n++; b.v = Math.min(MAX, b.v + 1); b.last = today; b.dec = 0; save();
  emit(id, 0.5);
  const after = tierOf(id);
  if (after > before && name) toast(after === 3 ? `💘 ${name}와(과) 연인이 됐어요!` : `${name}와(과) 더 가까워졌어요 (${TIERS[after]})`);
  return true;
}

// 오래 안 찾은 직원은 14일마다 0.5개씩 감소 (앱을 켤 때·주기적으로 확인)
export function applyDecay(agents, nameOf) {
  const today = dayNum(ymd()), dropped = [];
  for (const a of agents) {
    const b = rec(a.id), due = Math.floor((today - dayNum(b.last)) / DECAY_DAYS);
    if (due <= b.dec) continue;
    const n = due - b.dec; b.dec = due;
    if (b.v > 0) { const d = Math.min(n, b.v); b.v -= d; dropped.push(nameOf(a)); emit(a.id, -d / 2); }
  }
  if (dropped.length) { save(); if (!bondHidden()) toast(`오래 안 찾아가서 ${dropped.slice(0, 3).join('·')}${dropped.length > 3 ? ` 외 ${dropped.length - 3}명` : ''}의 호감도가 내려갔어요 💔`); }
}

// 하트 5칸 (반 칸 표시) + 오늘 오른 횟수 (0/3). compact: 목록용 "♥ 2.5 (0/3)"
// 설정의 '직원 사진 숨기기'를 켜면 호감도 표시도 함께 숨김 (이 기기에만)
export const bondHidden = () => localStorage.getItem('hidePhotos') === '1';
export function heartsHTML(id, compact = false) {
  if (bondHidden()) return '';
  const v = rec(id).v, t = TIERS[tierOf(id)];
  const n = todayTimes(id), today = `<em class="hg${n >= DAILY_CAP ? ' full' : ''}" title="오늘 호감도 오른 횟수 / 하루 최대 ${DAILY_CAP}번 (한 번에 +0.5)">(${n}/${DAILY_CAP})</em>`;
  if (compact) return `<span class="hearts-c t${tierOf(id)}" title="호감도 ${v / 2} · ${t}">♥ ${v / 2} ${today}</span>`;
  let s = '';
  for (let i = 0; i < 5; i++) s += `<i class="${v >= i * 2 + 2 ? 'f' : v === i * 2 + 1 ? 'h' : 'e'}">♥</i>`;
  return `<span class="hearts t${tierOf(id)}" title="호감도 ${v / 2} / 5">${s}<small>${t}</small>${today}</span>`;
}
