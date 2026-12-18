// 공통 상태·저장소·유틸
import { DEFAULT_SETTINGS } from './alarms.js';

export const $ = (s, el = document) => el.querySelector(s);
export const $$ = (s, el = document) => [...el.querySelectorAll(s)];
export const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const uid = () => (crypto.randomUUID ? crypto.randomUUID() : String(Date.now() + Math.random()));
export const ymd = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const hhmm = (d) => { d = new Date(d); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
export const won = (n) => `${Math.round(Number(n) || 0).toLocaleString('ko-KR')}원`;
export const rand = (a, b) => a + Math.random() * (b - a);
export const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

// 열린 dialog가 있으면 그 안에(맨 위 층), 없으면 body에 알림을 붙임
const topHost = () => document.querySelector('dialog[open]') || document.body;
export function toast(msg) {
  const t = $('#toast'); topHost().appendChild(t); t.textContent = msg; t.classList.add('show');
  clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.remove('show'), 2200);
}
// 가운데 반투명 알림: 1초 보여 주고 스르륵 사라짐 (예: "저장되었습니다")
export function notice(msg) {
  const n = document.createElement('div'); n.className = 'notice'; n.setAttribute('role', 'status'); n.textContent = msg;
  topHost().appendChild(n);
  setTimeout(() => n.classList.add('show'), 20);
  setTimeout(() => { n.classList.remove('show'); n.classList.add('hide'); setTimeout(() => n.remove(), 450); }, 1000);
}

export const state = {
  mode: null, user: null, token: null, data: null,
  mails: [], mailsLoaded: false, mailError: '',
  events: [], weekEvents: [], eventsLoaded: false, eventError: '',
  weather: null,
  tab: 'todo', selected: null,
};

// app.js가 채워 넣는 공용 동작 (순환 import 방지)
export const ctx = {
  afterSave: null,
  addItem: () => {}, toggleItem: () => {}, say: () => {}, ackAlarm: () => {}, renderList: () => {}, refresh: () => {}, rerenderPanel: () => {},
  loadMail: async () => {}, loadCalendar: async () => {},
};

// 피부관리 기본 루틴 (사용자가 소라 창에서 고쳐 씀)
export function defaultSkin() {
  return {
    am: ['미온수 세안', '토너', '수분 세럼', '수분크림', '선크림'], amTime: '07:30',
    noon: ['미스트로 수분 보충', '선크림 덧바르기', '립밤'], noonTime: '12:30',
    pm: ['1차 클렌징(오일)', '2차 클렌징(폼)', '토너', '세럼·앰플', '아이크림', '수분크림'], pmTime: '22:30',
    weekly: [{ name: '각질 케어', days: [2, 5] }, { name: '시트 마스크', days: [3, 0] }, { name: '클레이 팩', days: [6] }],
    remind: true, done: { date: '', ids: [] },
  };
}
export function defaultData() {
  return {
    items: [], notes: [],
    settings: { ...DEFAULT_SETTINGS },
    agentProfiles: {},         // { agentId: { name, photo(dataURL, 이 기기에만) } }
    eventAlarms: {},           // { eventId: [offsets] }
    fired: { date: ymd(), ids: [] },
    routines: { date: ymd(), list: ['물 8잔 마시기', '스트레칭 10분', '오늘 회고 3줄'], checked: [] },
    health: { log: {} },       // { 'YYYY-MM-DD': { exercise, study } } (분)
    commute: { log: {}, prep: ['사원증', '노트북·충전기', '지갑·교통카드'], prepDone: { date: ymd(), checked: [] } },
    projects: [],              // { id, name, due, progress, next, createdAt }
    money: { expenses: [], fixed: [], shopping: [] },
    contacts: [],              // { id, name, relation, birthday:'MM-DD', anniversary:'MM-DD', memo }
    minutes: {},               // { eventId: { title, date, text } } 회의록
    briefedOn: '',             // 아침 브리핑을 본 날짜
    skin: defaultSkin(),       // 피부관리 루틴 (소라)
  };
}

const storeKey = () => `office:${state.user?.email || 'demo'}`;
// 직원 사진은 따로 저장하고 사진을 바꿀 때만 씀.
// (한 곳에 같이 저장하면, 예전에 열어 둔 다른 탭이 동기화하면서 옛 사진으로 덮어써 새 사진이 사라짐)
const photoKey = () => `${storeKey()}:photos`;
const isPhoto = (k) => k === 'photo' || k === 'cutout' || k === 'week' || k === 'anime';   // anime = { photo, cutout, week } 애니 사진 세트
const pickProfiles = (ps, want) => Object.fromEntries(Object.entries(ps || {}).map(([id, v]) => [id, Object.fromEntries(Object.entries(v || {}).filter(([k, x]) => x && isPhoto(k) === want))]).filter(([, v]) => Object.keys(v).length));
const withPhotos = (ps, photos) => { const out = pickProfiles(ps, false); for (const [id, v] of Object.entries(photos || {})) out[id] = { ...(out[id] || {}), ...v }; return out; };
const writeMain = (d) => localStorage.setItem(storeKey(), JSON.stringify({ ...d, agentProfiles: pickProfiles(d.agentProfiles, false) }));
// 사진은 IndexedDB에 저장 (localStorage는 5MB 정도라 직원 24명 × 요일 7장이 안 들어감). 시작할 때 전부 메모리로 읽어 둠.
// IndexedDB를 못 쓰는 환경(일부 사생활 보호 모드)에서는 예전처럼 localStorage
const idb = () => new Promise((res, rej) => {
  const r = indexedDB.open('office-photos', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('p');
  r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
});
const idbDo = async (mode, fn) => { const db = await idb(); return new Promise((res, rej) => { const t = db.transaction('p', mode), out = fn(t.objectStore('p')); t.oncomplete = () => res(out.result); t.onerror = t.onabort = () => rej(t.error); }); };
const photoMem = new Map();
let useIdb = false;
try { const ks = await idbDo('readonly', (s) => s.getAllKeys()), vs = await idbDo('readonly', (s) => s.getAll()); ks.forEach((k, i) => photoMem.set(k, vs[i])); useIdb = true; } catch { /* localStorage로 */ }
const bc = 'BroadcastChannel' in self ? new BroadcastChannel('office-photos') : null;
export async function savePhotos() {
  const k = photoKey(), v = pickProfiles(state.data.agentProfiles, true);
  if (useIdb) {
    try { await idbDo('readwrite', (s) => s.put(v, k)); } catch { return false; }
    photoMem.set(k, v); localStorage.removeItem(k); bc?.postMessage(k); return true;
  }
  try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; }
}
const readPhotos = () => { const k = photoKey(); if (photoMem.has(k)) return photoMem.get(k); try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
// 다른 탭에서 사진을 바꾸면 이 탭도 따라감
const follow = () => { state.data.agentProfiles = withPhotos(state.data.agentProfiles, readPhotos()); ctx.photosChanged?.(); };
addEventListener('storage', (e) => { if (state.data && !useIdb && e.key === photoKey() && e.newValue) follow(); });
if (bc) bc.onmessage = async (e) => {
  if (!state.data || e.data !== photoKey()) return;
  try { photoMem.set(e.data, await idbDo('readonly', (s) => s.get(e.data))); follow(); } catch { /* 무시 */ }
};
export function load() {
  let d;
  try { d = JSON.parse(localStorage.getItem(storeKey())); } catch { d = null; }
  const base = defaultData();
  d = d ? { ...base, ...d, settings: { ...base.settings, ...(d.settings || {}) } } : base;
  // 매일 초기화되는 것들
  const today = ymd();
  if (d.routines.date !== today) { d.routines.date = today; d.routines.checked = []; }
  if (d.commute.prepDone.date !== today) d.commute.prepDone = { date: today, checked: [] };
  if (d.fired.date !== today) d.fired = { date: today, ids: [] };
  const photos = readPhotos();
  if (photos) d.agentProfiles = withPhotos(d.agentProfiles, photos);
  state.data = d;
  // localStorage에 있던 사진(예전 방식으로 본문에 섞여 있던 것 포함)을 IndexedDB로 한 번 옮김. 옮긴 뒤에만 본문에서 뺌
  if (Object.keys(pickProfiles(d.agentProfiles, true)).length && (useIdb ? !photoMem.has(photoKey()) : !photos)) {
    savePhotos().then((ok) => { if (ok) try { writeMain(state.data); } catch { /* 다음 저장 때 */ } });
  }
}
export function save() {
  let ok = true;
  try { writeMain(state.data); } catch { ok = false; toast('저장 공간이 부족해요 (사진 크기 확인)'); }
  ctx.afterSave?.(state.data); // 로그인 상태면 서버로 동기화
  return ok;
}
// 서버에서 받은 데이터로 교체 (이 기기의 사진은 유지)
export function adopt(remote) {
  // 사진은 서버에 올리지 않으므로, 서버 데이터로 바꿀 때 이 기기의 사진을 옮겨 담는다
  const photos = pickProfiles(state.data?.agentProfiles, true);
  const base = defaultData();
  const d = { ...base, ...remote, settings: { ...base.settings, ...(remote.settings || {}) } };
  d.agentProfiles = withPhotos(d.agentProfiles, photos);
  const today = ymd();
  if (d.routines.date !== today) { d.routines.date = today; d.routines.checked = []; }
  if (d.commute.prepDone.date !== today) d.commute.prepDone = { date: today, checked: [] };
  if (d.fired.date !== today) d.fired = { date: today, ids: [] };
  state.data = d;
  try { writeMain(d); } catch { /* 무시 */ }
}

// 이미지 파일 → 가운데 정사각형으로 잘라 256px JPEG dataURL (정보창·현황 카드용)
// 배경 없는(투명) PNG·WebP는 비율 그대로 줄여 대화창 전신 이미지로 씀
export function resizeCutout(file, maxH = 640) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const k = Math.min(1, maxH / img.height), c = document.createElement('canvas');
      c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(img.src); resolve(c.toDataURL('image/webp', 0.9));
    };
    img.onerror = reject; img.src = URL.createObjectURL(file);
  });
}
export function resizePhoto(file, size = 440) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const c = document.createElement('canvas'); c.width = c.height = size;
      const s = Math.min(img.width, img.height);
      c.getContext('2d').drawImage(img, (img.width - s) / 2, Math.max(0, (img.height - s) * 0.2), s, s, 0, 0, size, size);
      URL.revokeObjectURL(img.src);
      resolve(c.toDataURL('image/webp', 0.78));
    };
    img.onerror = reject;
    img.src = URL.createObjectURL(file);
  });
}
