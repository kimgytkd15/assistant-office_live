// 비서실 — 메인 (사무실 · 체크리스트 · 설정 · 알림 · 로그인)
import { $, $$, esc, uid, ymd, hhmm, rand, pick, toast, notice, state, ctx, load, save, savePhotos, adopt, resizePhoto, resizeCutout, defaultSkin } from './core.js';
import { loadDev } from './dev.js';
import { loadPending } from './expense.js';
import { loadHealth } from './health.js';
import { AGENTS, DEPTS, agentById, profile, dayPhoto, photosHidden, photoStyle, picSet, editSet, countPics, avatarHTML, statusOf, badgeOf, moodOf, placeOf, RENDER, isOverdue, sortItems, dialogueFor, briefLine, autoWeather, editable, editBtn, bindEdit, resetEdit } from './agents.js';
import { computeAlarms, applyAck, offsetLabel, DEFAULT_SETTINGS, localTzOffset } from './alarms.js';
import * as cloud from './cloud.js';
import { createOffice, spritePortrait, BOSS_LOOK, DOW } from './office.js';
import { createTalk, bondLine } from './talk.js';
import { touchBond, applyDecay, heartsHTML, onBondChange, bondHidden } from './bond.js';
import { voice } from './voice.js';
import { APP_VERSION } from './version.js';

let pushOn = false; // 이 기기가 서버 푸시를 받는 중이면 앱 안에서는 시스템 알림을 중복으로 띄우지 않음
const mobile = () => matchMedia('(max-width: 760px)').matches;

// ================= 사무실 지도 (office.js) =================
let office = null;
function buildOffice() {
  office = createOffice($('#office'), { agents: AGENTS, profileOf: profile, statusOf, moodOf, placeOf, badgeOf, onClick: showDialog, dialogOpen: () => !$('#vn')?.hidden || dlg.kind === 'briefing', onBoss: () => (panelOpen() ? closeAgent() : openMe()), onInteract: (t) => (t.type === 'staff' ? talkTo(t.id) : talk.device(t)),
    meName: () => '사장님',
    onEmpty: () => { if (!$('#vn').hidden) endScript(); if (panelOpen()) closeAgent(); } });   // 창 밖 사무실을 탭하면 대화창·업무창 닫기
  buildDialog();
  talk = createTalk({ office, go: (sc, o) => (sc.length ? runScript(sc, o) : endScript()), openAgent: (id) => { endScript(); openAgent(id); }, openMe: () => { endScript(); openMe(); } });
  const b = document.createElement('button'); b.className = 'office-brief'; b.textContent = '📋'; b.title = '브리핑'; b.setAttribute('aria-label', '브리핑'); b.onclick = startBriefing;
  $('#office').appendChild(b);
}
const paintAgents = () => {}; // 지도가 매 프레임 이름을 다시 그림
const say = (id, text, ms) => office?.say(id, voice(id, text), ms);   // 직원마다 말투를 다르게

// 폰에서 아래 카드를 누르면 사무실(대화창)이 보이도록 맨 위로 스크롤
function toOffice() {
  if (!mobile()) return;
  const w = $('.office-wrap');
  w?.scrollTo({ top: 0, behavior: 'smooth' }); window.scrollTo({ top: 0, behavior: 'smooth' });
  setTimeout(() => { if (w && w.scrollTop > 0) w.scrollTop = 0; if (window.scrollY > 0) window.scrollTo(0, 0); }, 600); // 부드러운 스크롤이 안 되는 환경 대비
}
function refresh() {
  if (!state.data.skin) { state.data.skin = defaultSkin(); save(); }
  else if (!Array.isArray(state.data.skin.noon)) { const d = defaultSkin(); Object.assign(state.data.skin, { noon: d.noon, noonTime: d.noonTime }); save(); }
  applyDecay(AGENTS, (a) => profile(a).name);
  for (const a of AGENTS) office?.setBadge(a.id, badgeOf(a.id));
  office?.refresh();
  const dot = (id) => `<i class="mood mood-${moodOf(id)}"></i>`;
  // 팀별 칸: 폰에서는 칸이 옆으로 늘어서고(가로 스크롤), 칸 안에서 세로 스크롤
  const keepX = $('#roster').scrollLeft, keepY = $$('#roster .dept-list').map((e) => e.scrollTop);
  $('#roster').innerHTML = DEPTS.map((d) => `<section class="dept-col"><div class="dept">${d.name}</div><div class="dept-list">` + AGENTS.filter((a) => a.dept === d.id).map((a) =>
    `<button data-id="${a.id}">${avatarHTML(a, 'mini')}<span><b>${dot(a.id)}${esc(profile(a).name)} <small>${esc(a.short)}</small>${a.lead ? '<i class="lead-tag">팀장</i>' : ''}</b> <span class="st">${esc(statusOf(a.id))}</span></span></button>`).join('') + '</div></section>').join('');
  setTopH();   // 화면이 보이게 된 뒤에 높이를 잼(로그인 화면에서는 0)
  $('#roster').scrollLeft = keepX; $$('#roster .dept-list').forEach((e, i) => { e.scrollTop = keepY[i] || 0; });
  $$('#roster button').forEach((b) => b.onclick = () => { showDialog(b.dataset.id); toOffice(); });
  $('#nav-badge').textContent = state.data.items.filter((i) => !i.done).length || '';
}

// ================= 내 정보 (사장님 캐릭터) =================
const ME_LINES = [['tasks', '할 일'], ['calendar', '일정'], ['mail', '메일'], ['money', '지출'], ['fitness', '운동'], ['study', '학습'], ['commute', '근태'], ['route', '출근길']];
function openMe() {
  if (!$('#vn').hidden) endScript();
  state.selected = null; office?.select(null);
  if (mobile()) showView('office');
  const u = state.user || {}, demo = state.mode === 'demo';
  const pic = u.picture ? `<img class="me-pic" src="${esc(u.picture)}" alt="" referrerpolicy="no-referrer" />` : '<div class="me-pic me-pic-empty">👤</div>';
  $('#panel-head').innerHTML = `${pic}
    <div class="grow"><h3>${esc(u.name || '사장님')}</h3><div class="role">사장 · 비서실 대표</div><div class="state">${demo ? '🧪 데모 모드' : `🔐 ${esc(u.email || '')}`}</div></div>`;
  const rows = ME_LINES.filter(([id]) => agentById(id)).map(([id, label]) => {
    const a = agentById(id);
    return `<button class="me-row" data-me="${id}"><span class="me-k">${label}</span><span class="me-v">${esc(statusOf(id))}</span><span class="me-who">${esc(profile(a).name)} ›</span></button>`;
  }).join('');
  $('#panel-body').innerHTML = `
    <h4>오늘 한눈에</h4>
    <div class="me-list">${rows}</div>
    <h4>내 계정</h4>
    <div class="me-list">
      <div class="me-row static"><span class="me-k">로그인</span><span class="me-v">${demo ? '데모 (이 기기에만 저장)' : 'Google 계정'}</span></div>
      ${u.email ? `<div class="me-row static"><span class="me-k">이메일</span><span class="me-v">${esc(u.email)}</span></div>` : ''}
      <div class="me-row static"><span class="me-k">직원</span><span class="me-v">${AGENTS.length}명 · ${DEPTS.length}개 팀</span></div>
    </div>
    <div class="row"><button class="btn btn-small" data-me-settings>⚙️ 설정 열기</button></div>`;
  $('#panel-body').querySelectorAll('[data-me]').forEach((b) => { b.onclick = () => openAgent(b.dataset.me); });
  $('[data-me-settings]', $('#panel-body')).onclick = () => { $('#agent-panel').hidden = true; openSettings(); };
  $('#agent-panel').hidden = false;
}

// ================= 비서 패널 =================
function openAgent(id) {
  const a = agentById(id);
  state.selected = id; office?.select(id); touchBond(id); resetEdit();
  if (mobile()) showView('office');
  renderPanelHead(a, false);
  $('#agent-panel').hidden = false;
  RENDER[id]($('#panel-body'));
  say(id, '네, 부르셨어요?', 2000);
}
function renderPanelHead(a, editing) {
  const p = profile(a);
  const modeText = { work: '💻 자리에서 업무 중', walk: '🚶 이동 중', idle: '☕ 잠깐 휴식 중', meet: '🗣️ 회의 중', toMeet: '🚶 회의하러 가는 중' }[office?.modeOf(a.id) || 'work'];
  const head = $('#panel-head');
  if (!editing) {
    // 업무 보기에서도 대화창처럼 배경 없는 직원 이미지를 왼쪽 위에 (없으면 둥근 아이콘)
    const pic = p.cutout ? `<img class="ph-cut" src="${p.cutout}" alt="" />` : avatarHTML(a, 'face big');
    head.innerHTML = `${p.photo || p.cutout ? `<button class="ph-open" id="ph-open" aria-label="사진 크게 보기">${pic}</button>` : pic}
      <div class="grow"><h3>${esc(p.name)}</h3><div class="role">${esc(a.role)}</div><div class="ph-hearts">${heartsHTML(a.id)}</div><div class="state">${modeText}</div></div>
      <button class="btn btn-small btn-ghost" id="edit-agent">✎ 이름·사진</button>`;
    $('#edit-agent').onclick = () => renderPanelHead(a, true);
    if ($('#ph-open')) $('#ph-open').onclick = () => viewPhoto(a, new Date().getDay());
    return;
  }
  head.innerHTML = `
    ${photosHidden() ? avatarHTML(a, 'face big') : `<button class="photo-pick" data-view="${new Date().getDay()}" aria-label="사진 크게 보기" ${p.photo ? '' : 'disabled'}>${avatarHTML(a, 'face big')}</button>`}
    <div class="grow edit-fields"><input class="field" id="name-in" maxlength="10" value="${esc(p.name)}" />
      <div class="inline"><button class="btn btn-small btn-primary" id="name-save">저장</button>
      ${photosHidden() ? '' : '<label class="btn btn-small btn-ghost">기본 사진 바꾸기<input type="file" accept="image/*" id="photo-in" hidden /></label>'}
      <button class="btn btn-small btn-ghost" id="photo-del" ${editSet(a.id).photo && !photosHidden() ? '' : 'hidden'}>기본 사진 삭제</button>
      <button class="btn btn-small btn-ghost" id="edit-cancel">취소</button></div>
      ${photosHidden() ? '<div class="s muted">🙈 직원 사진을 숨기는 중이에요. 사진을 바꾸려면 설정에서 숨김을 해제하세요.</div>' : `<div class="week-ph"><div class="s muted">${photoStyle() === 'anime' ? '🎨 애니' : '📷 실사'} 요일별 사진 (누르면 크게 보여요. 흐린 칸은 기본 사진으로 채운 요일이에요)</div>
        <div class="week-slots">${DOW.map((d, i) => { const pr = editSet(a.id), w = pr.week?.[i], src = dayPhoto(pr, i)?.photo, cls = `wslot${i === new Date().getDay() ? ' today' : ''}`;
          return src ? `<div class="${cls}"><button class="wpic" data-view="${i}" aria-label="${d}요일 사진 크게 보기"><img class="${w ? '' : 'auto'}" src="${src}" alt="" /></button><b>${d}</b></div>`
            : `<div class="${cls}"><label class="wpic"><span>+</span><input type="file" accept="image/*" data-wk="${i}" hidden /></label><b>${d}</b></div>`; }).join('')}</div></div>`}</div>`;
  const prof = () => (state.data.agentProfiles[a.id] ||= {}), pset = () => editSet(a.id);
  if ($('#photo-in')) $('#photo-in').onchange = async (e) => {
    if (await putPhoto(e.target.files[0], '사진을 바꿨어요', (pic) => { const p = pset(); delete p.cutout; Object.assign(p, pic); })) renderPanelHead(a, true);
  };
  $('#photo-del').onclick = () => { delete pset().photo; delete pset().cutout; savePhotos(); save(); refresh(); renderPanelHead(a, true); };
  $$('[data-wk]', head).forEach((inp) => inp.onchange = async (e) => { if (await setDayPhoto(a, +inp.dataset.wk, e.target.files[0])) renderPanelHead(a, true); });
  $$('[data-view]', head).forEach((b) => b.onclick = () => viewPhoto(a, +b.dataset.view));
  $('#name-save').onclick = () => {
    const n = $('#name-in').value.trim(); if (!n) return;
    prof().name = n; save(); paintAgents(); refresh(); renderPanelHead(a, false); say(a.id, `앞으로 ${n}(이)라고 불러 주세요!`);
  };
  $('#edit-cancel').onclick = () => renderPanelHead(a, false);
}
const setDayPhoto = (a, day, f) => putPhoto(f, `${DOW[day]}요일 사진을 넣었어요`, (pic) => { (editSet(a.id).week ||= {})[day] = pic; });
// 사진 넣기: 배경을 지우고 인물만 같은 크기로 맞춰 저장 (cutout.js, 기기 안에서만 계산). 안 되면 원본을 줄여서 그대로 넣음
let cutting = false;
async function putPhoto(f, done, put) {
  if (!f || cutting) return false;
  cutting = true;
  const b = document.createElement('div'); b.className = 'photo-busy'; b.setAttribute('role', 'status');
  b.innerHTML = `<div class="spin"></div><b>인물만 오려 내는 중…</b><span>${localStorage.getItem('cutReady') ? '이 기기 안에서만 처리해요' : '처음 한 번은 도구(약 30MB)를 받느라 조금 걸려요'}</span>`;
  document.body.appendChild(b);
  const before = JSON.stringify(state.data.agentProfiles);
  try {
    let pic = null, why = '';
    try { pic = await (await import('./cutout.js')).cutPerson(f); localStorage.setItem('cutReady', '1'); if (!pic) why = '인물을 찾지 못해 원본 그대로'; }
    catch (e) { console.warn('cutout', e); why = '오려 내기를 못 해서 원본 그대로'; }
    if (!pic) { pic = { photo: await resizePhoto(f) }; if (/png|webp/.test(f.type)) pic.cutout = await resizeCutout(f); }
    put(pic);
    if (!(await savePhotos())) { state.data.agentProfiles = JSON.parse(before); toast('저장 공간이 부족해서 사진을 넣지 못했어요'); return false; }
    save(); refresh(); toast(why ? `${why} 넣었어요` : `${done} (이 기기에만 저장)`);
    return true;
  } catch { toast('이 이미지는 열 수 없어요'); return false; }
  finally { cutting = false; b.remove(); }
}
// 애니 사진 한꺼번에 넣기: zip 또는 이미지 여러 장. 섞은 뒤 직원 × 요일 칸(24명 × 7 = 168칸)에 정확히 한 장씩.
// 장수가 모자라면 직원마다 고르게(월요일부터) 채움. 기존 애니 사진은 새로 바꾸고, 저장에 실패하면 원래대로 되돌림
async function bulkAnime(list) {
  if (cutting) return;
  let files = [];
  for (const f of list) {
    if (/\.zip$/i.test(f.name) || /zip/.test(f.type)) {
      try { files.push(...await (await import('./zip.js')).unzipImages(f)); } catch (e) { console.warn('zip', e); return toast('zip 파일을 풀지 못했어요'); }
    } else if (f.type.startsWith('image/')) files.push(f);
  }
  if (!files.length) return toast('넣을 이미지가 없어요');
  const slots = AGENTS.length * 7;
  if (AGENTS.some((a) => state.data.agentProfiles[a.id]?.anime) && !confirm(`지금 있는 애니 사진을 모두 바꾸고 ${Math.min(files.length, slots)}장을 직원·요일마다 한 장씩 넣을까요?`)) return;
  const mix = (arr) => { for (let i = arr.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [arr[i], arr[j]] = [arr[j], arr[i]]; } return arr; };
  const ids = mix(AGENTS.map((a) => a.id)), DAYS = [1, 2, 3, 4, 5, 6, 0];
  const plan = mix(files).slice(0, slots).map((f, i) => ({ id: ids[i % ids.length], day: DAYS[Math.floor(i / ids.length)], f }));
  cutting = true;
  const b = document.createElement('div'); b.className = 'photo-busy'; b.setAttribute('role', 'status');
  b.innerHTML = '<div class="spin"></div><b>애니 사진 넣는 중…</b><span id="bulk-n"></span>';
  document.body.appendChild(b);
  const before = JSON.stringify(state.data.agentProfiles);
  try {
    for (const [i, x] of plan.entries()) {
      $('#bulk-n').textContent = `${i + 1} / ${plan.length} · 이 기기 안에서만 처리해요`;
      try { x.pic = await (await import('./cutout.js')).cutPerson(x.f); } catch { x.pic = null; }
      if (!x.pic) { try { x.pic = { photo: await resizePhoto(x.f) }; if (/png|webp/.test(x.f.type)) x.pic.cutout = await resizeCutout(x.f); } catch { x.pic = null; } }
    }
    for (const a of AGENTS) { const pr = state.data.agentProfiles[a.id]; if (pr) delete pr.anime; }
    for (const x of plan) if (x.pic) ((((state.data.agentProfiles[x.id] ||= {}).anime ||= {}).week ||= {})[x.day] = x.pic);
    if (!(await savePhotos())) { state.data.agentProfiles = JSON.parse(before); await savePhotos(); return toast('저장 공간이 부족해서 애니 사진을 넣지 못했어요'); }
    localStorage.setItem('photoStyle', 'anime');
    const n = plan.filter((x) => x.pic).length;
    save(); refresh(); rerenderPanel(); openSettings(); notice(`애니 사진 ${n}장을 직원 ${ids.length}명의 요일마다 넣었어요`);
  } finally { cutting = false; b.remove(); }
}
// 사진 크게 보기: 요일을 넘겨 보고, 바꾸기·지우기는 여기 버튼으로만 (사진을 눌러도 갤러리가 바로 열리지 않음)
const closePhoto = () => $('#photo-view')?.remove();
function viewPhoto(a, day) {
  closePhoto();
  const pr = picSet(state.data.agentProfiles[a.id]), own = !!pr.week?.[day], pic = dayPhoto(pr, day), src = pic?.photo || pic?.cutout;
  if (!src) return;
  const el = document.createElement('div');
  el.id = 'photo-view'; el.className = 'photo-view'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', `${profile(a).name} 사진`);
  el.innerHTML = `<div class="pv-card"><img class="pv-img" src="${src}" alt="${esc(profile(a).name)} ${DOW[day]}요일 사진" />
    <div class="pv-days">${[1, 2, 3, 4, 5, 6, 0].map((i) => `<button class="chip${i === day ? ' on' : ''}" data-day="${i}" aria-label="${DOW[i]}요일">${DOW[i]}</button>`).join('')}</div>
    <div class="pv-btns"><label class="btn btn-small">${DOW[day]}요일 사진 바꾸기<input type="file" accept="image/*" hidden /></label>
      ${own ? `<button class="btn btn-small btn-ghost" data-pv="del">이 요일 사진 지우기</button>` : ''}<button class="btn btn-small btn-primary" data-pv="close">닫기</button></div></div>`;
  document.body.appendChild(el);
  const again = () => { if (panelOpen() && $('#name-in')) renderPanelHead(a, true); else if (panelOpen()) renderPanelHead(a, false); viewPhoto(a, day); };
  el.onclick = (e) => {
    const d = e.target.closest('[data-day]');
    if (d) return viewPhoto(a, +d.dataset.day);
    if (e.target.closest('[data-pv="del"]')) { if (confirm(`${DOW[day]}요일 사진을 지울까요?`)) { delete pr.week[day]; savePhotos(); save(); refresh(); again(); } return; }
    if (e.target === el || e.target.closest('[data-pv="close"]')) closePhoto();
  };
  let x0 = null; const order = [1, 2, 3, 4, 5, 6, 0], img = $('.pv-img', el);   // 옆으로 밀면 다른 요일
  img.draggable = false;
  img.onpointerdown = (e) => { x0 = e.clientX; img.setPointerCapture(e.pointerId); };
  img.onpointerup = (e) => { const dx = e.clientX - x0; if (x0 != null && Math.abs(dx) > 40) viewPhoto(a, order[(order.indexOf(day) + (dx < 0 ? 1 : 6)) % 7]); x0 = null; };
  $('input', el).onchange = async (e) => { if (await setDayPhoto(a, day, e.target.files[0])) again(); };
}
const panelOpen = () => !$('#agent-panel').hidden;
// 업무창·내 정보창이 열려 있을 때 창 밖(직원 목록·이동 버튼·하단 메뉴)을 눌러도 닫기. 지도는 끌기와 구분해야 해서 office.js의 탭(onEmpty)으로 처리
document.addEventListener('pointerdown', (e) => {
  if (panelOpen() && e.target.closest('.office-wrap, .bottom-nav') && !e.target.closest('#agent-panel, .office-canvas')) closeAgent();
}, true);
function closeAgent() {
  state.selected = null; office?.select(null); $('#agent-panel').hidden = true;
}
// ================= 대화창 (타이쿤 스타일) =================
// 한 줄마다 말하는 직원이 바뀔 수 있는 대본 [{id, text}] — 비서 클릭, 아침 브리핑, 알림이 모두 같은 창을 씀
const dlg = { script: [], i: 0, typing: null, full: '', id: null, kind: null, onEnd: null };
let talk = null;
// 호감도가 바뀌면: 지도 위 직원 머리 위에 +0.5 / -0.5, 열려 있는 대화창·업무창 하트도 즉시 갱신
onBondChange((id, d) => {
  const txt = `${d > 0 ? '+' : ''}${d} ♥`;
  if (!bondHidden()) office?.floatText(id, txt, d > 0);
  const nameEl = $('#vn:not([hidden]) .vn-name');
  if (nameEl && $('.vn-portrait', $('#vn')).dataset.id === id) {
    nameEl.innerHTML = `${esc(profile(agentById(id)).name)} ${heartsHTML(id)}`;
    const f = document.createElement('span'); f.className = `bond-float ${d > 0 ? 'up' : 'down'}`; f.textContent = txt;
    $('.vn-box', $('#vn')).appendChild(f); setTimeout(() => f.remove(), 1700);
  }
  if (state.selected === id && !$('#agent-panel').hidden) { const h = $('.ph-hearts'); if (h) h.innerHTML = heartsHTML(id); }
});
// 사장님이 직원에게 다가가 말 걸기 (직원은 그 자리에 멈춰 사장님을 봄)
function talkTo(id) { if (dlg.kind === 'briefing') return; touchBond(id); state.selected = id; office?.select(id); talk.staff(id); }
// 직원이 아닌 화자: 사장님(나)·바리스타·기기(sys:아이콘 이름)
const PSEUDO = { me: { id: 'me', name: '사장님', look: BOSS_LOOK, color: '#b07a2a' }, barista: { id: 'barista', name: '바리스타', look: { hair: 'bun', hc: '#3a2a20', shirt: '#2f2f35' }, color: '#8a5a3a' } };
function buildDialog() {
  const el = document.createElement('div');
  el.className = 'vn'; el.id = 'vn'; el.hidden = true;
  el.innerHTML = `<img class="vn-portrait" alt="" />
    <div class="vn-box" role="dialog" aria-live="polite">
      <div class="vn-name"></div>
      <div class="vn-text"></div>
      <div class="vn-next" aria-hidden="true">▼</div>
      <div class="vn-actions" hidden></div>
      <div class="vn-choices" hidden></div>
      <button class="vn-skip" data-act="skip" hidden>건너뛰기 ⏭</button>
    </div>`;
  $('#office').appendChild(el);
  $('.vn-box', el).onclick = (e) => {
    const act = e.target.closest('[data-act]')?.dataset.act;
    const ch = e.target.closest('[data-ch]');
    if (ch) return choose(+ch.dataset.ch);
    if (act === 'chat') { const id = dlg.id; return talkTo(id); }
    if (act === 'work') { const id = dlg.id; endScript(); return openAgent(id); }
    if (act === 'ack') { const id = dlg.alarm; endScript(); return ackAlarm(id); }
    if (act === 'close' || act === 'skip') return endScript();
    advance();
  };
}
function portraitOf(a) { const p = profile(a); return { src: p.cutout || spritePortrait(a, 240), cut: !!p.cutout }; }
function speaker(id) {
  const el = $('#vn'), img = $('.vn-portrait', el);
  if (!agentById(id)) {   // 사장님·바리스타·기기
    const ps = PSEUDO[id], sysName = id.startsWith('sys:') ? id.slice(4) : null;
    img.hidden = !ps; img.dataset.id = id;
    if (ps) { img.classList.add('critter'); img.src = spritePortrait(ps, 240); }
    $('.vn-name', el).textContent = ps ? ps.name : sysName; $('.vn-name', el).style.setProperty('--c', ps ? ps.color : '#5b6b80');
    return;
  }
  img.hidden = false;
  const a = agentById(id), p = profile(a), pr = portraitOf(a);
  if (img.dataset.id !== id) {
    img.dataset.id = id; img.classList.toggle('critter', !pr.cut); img.src = pr.src;
    img.classList.remove('pop'); void img.offsetWidth; img.classList.add('pop');
  }
  $('.vn-name', el).innerHTML = `${esc(p.name)} ${heartsHTML(id)}`; $('.vn-name', el).style.setProperty('--c', a.color);
}
function runScript(script, { kind = 'talk', id = null, onEnd = null, alarm = null } = {}) {
  closeAgent();
  Object.assign(dlg, { script, i: 0, id, kind, onEnd, alarm });
  const el = $('#vn'); el.hidden = false; $('.vn-portrait', el).dataset.id = '';
  $('.vn-skip', el).hidden = kind === 'talk' || kind === 'chat';
  office?.lock(true);
  typeLine();
}
function showDialog(id) {
  if (dlg.kind === 'briefing') return;            // 브리핑 중에는 무시
  const a = agentById(id), p = profile(a);
  state.selected = id; office?.select(id); say(id, '네, 부르셨어요?', 1800); touchBond(id);
  const extra = bondLine(id);
  runScript([...dialogueFor(a, p.name), ...(extra ? [extra] : [])].map((text) => ({ id, text })), { kind: 'talk', id });
}
function typeLine() {
  const el = $('#vn'), t = $('.vn-text', el), line = dlg.script[dlg.i];
  speaker(line.id); if (dlg.kind !== 'talk') office?.select(line.id);
  dlg.full = voice(line.id, line.text); let n = 0; t.textContent = '';
  $('.vn-actions', el).hidden = true; $('.vn-next', el).hidden = true; $('.vn-choices', el).hidden = true;
  if (dlg.kind === 'alert') showAlertActs(el);
  if (dlg.kind === 'talk' && !line.choices) showTalkActs(el);   // 직원 대화는 첫 줄부터 버튼을 보여 줌
  clearInterval(dlg.typing);
  dlg.typing = setInterval(() => { t.textContent = dlg.full.slice(0, ++n); if (n >= dlg.full.length) finishLine(); }, 26);
}
function finishLine() {
  clearInterval(dlg.typing); dlg.typing = null;
  const el = $('#vn'); $('.vn-text', el).textContent = dlg.full;
  const last = dlg.i >= dlg.script.length - 1, acts = $('.vn-actions', el), line = dlg.script[dlg.i];
  if (line.choices) {   // 선택지: 번호 키(1~9)로도 고를 수 있음
    const box = $('.vn-choices', el); box.hidden = false; $('.vn-next', el).hidden = true; acts.hidden = true;
    box.innerHTML = line.choices.map((c, i) => `<button class="vn-choice" data-ch="${i}"><i>${i + 1}</i>${esc(c.label)}</button>`).join('');
    return;
  }
  $('.vn-next', el).hidden = last; acts.hidden = !last;
  if (dlg.kind === 'talk') return showTalkActs(el);
  if (dlg.kind === 'alert') return showAlertActs(el);
  if (last) acts.innerHTML = dlg.kind === 'chat'
    ? `${dlg.id ? '<button class="vn-btn" data-act="chat">💬 더 이야기하기</button>' : ''}<button class="vn-btn ${dlg.id ? 'ghost' : ''}" data-act="close">닫기</button>`
    : dlg.kind === 'talk'
    ? '<button class="vn-btn" data-act="chat">💬 대화하기</button><button class="vn-btn ghost" data-act="work">📋 업무 보기</button><button class="vn-btn ghost" data-act="close">닫기</button>'
    : `${dlg.id ? '<button class="vn-btn" data-act="work">📋 자세히</button>' : ''}<button class="vn-btn ${dlg.id ? 'ghost' : ''}" data-act="close">${dlg.kind === 'briefing' ? '브리핑 끝' : '확인'}</button>`;
}
// 알림: 확인 = 체크까지, 닫기 = 그냥 닫기 (폰 알림의 버튼과 같은 뜻)
function showAlertActs(el) {
  const acts = $('.vn-actions', el); acts.hidden = false;
  acts.innerHTML = '<button class="vn-btn" data-act="ack">✅ 확인</button><button class="vn-btn ghost" data-act="work">📋 자세히</button><button class="vn-btn ghost" data-act="close">닫기</button>';
}
function showTalkActs(el) {
  const acts = $('.vn-actions', el); acts.hidden = false;
  acts.innerHTML = '<button class="vn-btn" data-act="chat">💬 대화하기</button><button class="vn-btn ghost" data-act="work">📋 업무 보기</button><button class="vn-btn ghost" data-act="close">닫기</button>';
}
function choose(i) {
  const c = dlg.script[dlg.i]?.choices?.[i]; if (!c || dlg.typing) return;
  c.run();
}
function advance() {
  if (dlg.typing) return finishLine();
  if (dlg.i < dlg.script.length - 1) { dlg.i++; typeLine(); }
}
function endScript() {
  clearInterval(dlg.typing); dlg.typing = null;
  const el = $('#vn'); if (el) el.hidden = true;
  office?.lock(false);
  const cb = dlg.onEnd; Object.assign(dlg, { script: [], kind: null, onEnd: null });
  if ($('#agent-panel').hidden) { state.selected = null; office?.select(null); }
  dlg.id = null; cb?.();
}
const closeDialog = endScript;

// ---------- 아침 브리핑 (2) ----------
const BRIEF_ORDER = ['mail', 'calendar', 'tasks', 'project', 'bills', 'contacts', 'route', 'routine', 'devlead', 'devfront', 'devback', 'devai', 'dev3d', 'devtrend'];
async function startBriefing() {
  if (!office || dlg.kind === 'briefing') return;
  closeAgent(); endScript();
  state.data.briefedOn = ymd(); save();
  dlg.kind = 'briefing';
  toast('직원들이 회의실로 모이고 있어요…');
  await office.briefingStart();
  const chief = agentById('chief'), cn = profile(chief).name, h = new Date().getHours();
  const hello = h < 12 ? '좋은 아침입니다! 오늘 브리핑 시작할게요.' : h < 18 ? '오후 브리핑 시작할게요.' : '오늘 하루 정리 브리핑이에요.';
  const script = [{ id: 'chief', text: `${hello}` }];
  for (const id of BRIEF_ORDER) { const t = briefLine(id); if (t) script.push({ id, text: t }); }
  const urgent = AGENTS.filter((a) => a.id !== 'chief' && moodOf(a.id) === 'urgent').map((a) => profile(a).name);
  script.push({ id: 'chief', text: urgent.length ? `${urgent.join(', ')} 쪽이 급해요. 그것부터 함께 보시죠.` : '급한 건 없어요. 오늘도 잘 부탁드립니다!' });
  runScript(script, { kind: 'briefing', onEnd: () => office.briefingEnd() });
}

// ---------- 알림이 오면 담당 직원이 걸어 나옴 (3) ----------
const alertQueue = []; let alertBusy = false;
async function alertScene(a) {
  alertQueue.push(a); if (alertBusy) return; alertBusy = true;
  while (alertQueue.length) {
    const x = alertQueue.shift(), id = agentById(x.agent) ? x.agent : 'alerts';
    if (dlg.kind === 'briefing') { await new Promise((r) => setTimeout(r, 2000)); alertQueue.unshift(x); continue; }
    endScript(); closeAgent();
    await office?.alertWalk(id);
    const lines = [{ id, text: x.title }, ...(x.body ? [{ id, text: x.body }] : [])];
    const choices = quickCheck(x.id, id); if (choices) lines[lines.length - 1].choices = choices;
    await new Promise((res) => runScript(lines, { kind: 'alert', id, alarm: x.id, onEnd: () => { office?.alertEnd(id); res(); } }));
  }
  alertBusy = false;
}

// 루틴·피부관리 알림은 말풍선 안에서 바로 체크: [✅ 했어요] = 푸시의 '확인'과 같은 체크(applyAck) + 직원의 짧은 반응
function quickCheck(alarmId, id) {
  const kind = String(alarmId).split(':')[0];
  if (kind !== 'rt' && !/^skin-(am|noon|pm)$/.test(kind)) return null;
  const name = kind === 'rt' ? String(alarmId).slice(3, -11) : '';
  return [
    { label: '✅ 했어요', run: () => {
      endScript(); ackAlarm(alarmId);
      const r = state.data.routines, all = kind === 'rt' && r.list.length && r.list.every((x) => r.checked.includes(x));
      say(id, all ? '오늘 루틴 완벽해요! 🌿' : kind === 'rt' ? pick([`'${name}' 체크했어요! 👍`, `좋아요, '${name}' 완료!`, `역시! '${name}' 끝났네요 ✨`]) : pick(['피부관리 체크 완료! ✨', '오늘도 꼼꼼하게! 체크해 뒀어요 🧴', '피부가 고마워할 거예요 ✨']), 2600);
    } },
    { label: '나중에', run: () => { endScript(); say(id, pick(['알겠어요, 이따 다시 챙길게요.', '네, 생각나면 꼭 해요!', '괜찮아요, 조금 이따 해요.']), 2200); } },
  ];
}
const rerenderPanel = () => { if (state.selected && !$('#agent-panel').hidden) RENDER[state.selected]($('#panel-body')); };

// ================= 체크리스트 =================
function addItem(p) {
  const item = { id: uid(), type: p.type || 'todo', title: p.title, note: p.note || '', due: p.due || null, priority: p.priority || 'normal',
    source: p.source || 'me', project: p.project || null, link: p.link || null, done: false, createdAt: new Date().toISOString(), doneAt: null };
  state.data.items.push(item); save(); renderList(); refresh(); rerenderPanel();
  toast(`'${item.title.slice(0, 24)}' 추가됨`);
}
function toggleItem(id) {
  const i = state.data.items.find((x) => x.id === id); if (!i) return;
  i.done = !i.done; i.doneAt = i.done ? new Date().toISOString() : null;
  save(); renderList(); refresh(); rerenderPanel();
  if (i.done) { say('tasks', pick(['좋아요! 하나 끝!', '잘하셨어요 👍', '체크 완료!'])); office?.cheer('tasks'); }
}
function renderList() {
  const items = state.data.items; const open = items.filter((i) => !i.done);
  const lists = {
    todo: open.filter((i) => i.type === 'todo').sort(sortItems),
    review: open.filter((i) => i.type === 'review').sort(sortItems),
    done: items.filter((i) => i.done).sort((a, b) => (b.doneAt || '').localeCompare(a.doneAt || '')),
  };
  for (const k of Object.keys(lists)) $(`#cnt-${k}`).textContent = lists[k].length;
  const pct = items.length ? Math.round(lists.done.length / items.length * 100) : 0;
  $('#progress-bar').style.width = pct + '%';
  $('#progress-text').textContent = items.length ? `전체 ${items.length}건 중 ${lists.done.length}건 완료 (${pct}%)` : '아직 항목이 없어요. 추가하거나 비서에게 받아 보세요.';
  const today = ymd();
  $('#items').innerHTML = lists[state.tab].map((i) => {
    const src = agentById(i.source);
    const due = i.due ? (isOverdue(i) ? `<span class="tag overdue">마감 지남 ${esc(i.due)}</span>` : i.due === today ? '<span class="tag due-today">오늘 마감</span>' : `<span class="tag">~${esc(i.due)}</span>`) : '';
    return editable('it', i.id, i, `<li class="item ${i.done ? 'done' : ''}">
      <input type="checkbox" ${i.done ? 'checked' : ''} data-id="${i.id}" aria-label="완료" />
      <div class="main"><div class="t">${esc(i.title)}</div><div class="meta">
        ${i.priority === 'high' ? '<span class="tag high">중요</span>' : ''}${due}
        ${src ? `<span class="tag src" style="background:${src.color}">${esc(profile(src).name)}</span>` : ''}
        ${i.note ? `<span>${esc(i.note.slice(0, 40))}</span>` : ''}
        ${i.link ? `<a href="${esc(i.link)}" target="_blank" rel="noopener">열기 ↗</a>` : ''}</div></div>
      ${editBtn('it', i.id)}<button class="del" data-del="${i.id}" aria-label="삭제">🗑</button></li>`);
  }).join('') || `<li class="empty">${{ todo: '해야 할 일이 없어요', review: '확인해 줄 일이 없어요', done: '완료한 항목이 없어요' }[state.tab]}</li>`;
  bindEdit($('#items'), 'it', (id) => items.find((x) => x.id === id), { redraw: renderList, done: () => { save(); renderList(); refresh(); rerenderPanel(); } });
}
$('#items').addEventListener('change', (e) => { if (e.target.dataset.id) toggleItem(e.target.dataset.id); });
$('#items').addEventListener('click', (e) => {
  const d = e.target.closest('[data-del]'); if (!d) return;
  state.data.items = state.data.items.filter((x) => x.id !== d.dataset.del); save(); renderList(); refresh(); rerenderPanel();
});
$$('.tab').forEach((t) => t.onclick = () => { $$('.tab').forEach((x) => x.classList.toggle('active', x === t)); state.tab = t.dataset.tab; renderList(); });
$('#add-form').addEventListener('submit', (e) => {
  e.preventDefault();
  const title = $('#add-title').value.trim(); if (!title) return;
  const type = $('#add-type').value;
  addItem({ title, type, priority: $('#add-priority').value, due: $('#add-due').value || null });
  $('#add-title').value = ''; $('#add-due').value = '';
  if (state.tab !== type) $(`.tab[data-tab="${type}"]`).click();
});
$('#btn-export').onclick = () => {
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(state.data, null, 2)], { type: 'application/json' }));
  a.download = `office-backup-${ymd()}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
};
$('#file-import').onchange = async (e) => {
  const f = e.target.files[0]; if (!f) return;
  try { const d = JSON.parse(await f.text()); if (!Array.isArray(d.items)) throw 0; localStorage.setItem(`office:${state.user?.email || 'demo'}`, JSON.stringify(d)); load(); renderList(); refresh(); paintAgents(); toast('가져오기 완료'); }
  catch { toast('올바른 백업 파일이 아니에요'); }
  e.target.value = '';
};
$('#btn-clear-done').onclick = () => {
  const n = state.data.items.filter((i) => i.done).length; if (!n || !confirm(`완료 항목 ${n}건을 삭제할까요?`)) return;
  state.data.items = state.data.items.filter((i) => !i.done); save(); renderList(); refresh();
};

// ================= 설정 =================
// 왼쪽 탭(계정·보안·알림·출퇴근·근무요일·직원·정보) + 탭마다 아래쪽 저장 버튼.
// 고친 값은 탭을 옮겨 다녀도 draft에 남아 있고, 저장은 그 탭의 항목만 반영. 바꾼 게 없으면 저장 버튼이 꺼져 있음
const ST_TABS = [['account', '👤', '계정'], ['security', '🔒', '보안'], ['alarm', '🔔', '알림'], ['commute', '🕘', '출퇴근'], ['days', '📅', '근무요일'], ['staff', '👥', '직원'], ['about', 'ℹ️', '정보']];
const ST_KEYS = { alarm: ['alarmOffsets'], commute: ['briefing', 'workStart', 'workEnd', 'leaveReminder', 'home', 'office'], days: ['workdays'] };
let stTab = 'account', stDraft = null;
const stSaved = () => ({ ...DEFAULT_SETTINGS, ...state.data.settings });
const stDirty = (tab) => (ST_KEYS[tab] || []).some((k) => JSON.stringify(stDraft[k]) !== JSON.stringify(stSaved()[k]));
function stSaveBtn(tab) {
  const has = !!ST_KEYS[tab], dirty = has && stDirty(tab);
  return `<div class="st-save"><span class="muted">${!has ? '이 탭은 바로 적용돼서 저장할 항목이 없어요' : dirty ? '바뀐 내용이 있어요' : '저장된 상태예요'}</span>
    <button class="btn btn-primary" id="st-save" ${dirty ? '' : 'disabled'}>저장</button></div>`;
}
function stTabHTML(tab, s, perm, u) {
  if (tab === 'account') return `
    <h4>계정</h4>
    <div class="account">${u.picture ? `<img class="avatar" src="${esc(u.picture)}" alt="" />` : `<span class="avatar avatar-txt">${esc((u.name || u.email || '데모')[0])}</span>`}
      <div class="grow"><b>${esc(state.mode === 'demo' ? '데모 모드' : (u.name || ''))}</b><div class="muted">${esc(state.mode === 'demo' ? '로그인하지 않고 둘러보는 중' : (u.email || ''))}</div></div></div>
    <div class="inline">${installEvt ? '<button class="btn btn-small" id="st-install">📲 앱 설치</button>' : ''}
      <button class="btn btn-small" id="st-logout">${state.mode === 'demo' ? '처음 화면으로' : '로그아웃'}</button></div>`;
  if (tab === 'security') return `
    <h4>보안</h4>
    <div class="say">${state.mode === 'google' ? '🔐 Google 계정으로 로그인해 <b>본인만</b> 볼 수 있어요.' : '🔓 데모 모드예요. 데이터는 <b>이 기기 브라우저에만</b> 저장돼요.'}</div>
    <label class="lbl">Google 권한</label>
    <ul class="st-facts"><li>✉️ Gmail — <b>읽기 전용</b> (메일을 보내거나 지우지 않아요)</li><li>📅 캘린더 — <b>읽기 전용</b> (일정을 만들거나 바꾸지 않아요)</li></ul>
    <label class="lbl">데이터 저장 위치</label>
    <ul class="st-facts"><li>할 일·설정·기록 — ${state.mode === 'google' ? '내 계정 서버(본인만 접근) + 이 기기' : '이 기기만'}</li><li>직원 사진 — 서버에 올리지 않고 <b>이 기기에만</b></li><li>사장실 대화·호감도 — 외부로 보내지 않음</li></ul>
    <label class="lbl">백업</label>
    <div class="inline"><button class="btn btn-small" id="st-backup">💾 데이터 백업 파일 받기</button><span class="muted">다른 사람에게 보내지 마세요</span></div>`;
  if (tab === 'alarm') return `
    <h4>알림</h4>
    ${state.mode === 'google' ? `
    <div class="say">${pushOn ? '📲 이 기기로 <b>폰 푸시</b>를 받고 있어요. 앱을 닫아도 서버가 캘린더를 확인해 알려 드려요.'
      : perm === 'denied' ? '🔕 알림이 차단돼 있어요. 브라우저(또는 앱) 알림 설정에서 허용해 주세요.'
      : '폰 푸시를 켜면 앱을 닫아도 일정·브리핑·퇴근 알림이 와요.'}</div>
    <div class="inline">${cloud.pushSupported() ? (pushOn ? '<button class="btn btn-small" id="push-off">이 기기 푸시 끄기</button>' : '<button class="btn btn-primary btn-small" id="push-on">📲 이 기기로 푸시 받기</button>') : '<span class="muted">이 브라우저는 푸시를 지원하지 않아요. 홈 화면에 설치한 앱에서 시도해 주세요.</span>'}
      <button class="btn btn-small" id="test-noti">테스트 알림</button></div>`
    : `<div class="say">${perm === 'granted' ? '🔔 앱이 열려 있을 때 알림이 와요.' : perm === 'denied' ? '🔕 알림이 차단돼 있어요.' : '데모에서는 앱이 열려 있을 때만 알림이 와요.'}</div>
    <div class="inline">${perm === 'default' ? '<button class="btn btn-primary btn-small" id="perm">알림 허용하기</button>' : ''}
      <button class="btn btn-small" id="test-noti">테스트 알림</button></div>`}
    <label class="lbl">일정 기본 알림 시점</label>
    <div class="chips">${[60, 10, 0].map((o) => `<button class="chip ${stDraft.alarmOffsets.includes(o) ? 'on' : ''}" data-off="${o}">🔔 ${offsetLabel(o)}</button>`).join('')}</div>
    <label class="lbl">오늘 예정된 알림</label>
    <ul class="row-list">${computeAlarms(state.data, state.events).map((a) => `<li class="${a.at < Date.now() ? 'past' : ''}"><div class="time">${hhmm(a.at)}</div><div class="main"><div class="t">${esc(a.title)}</div><div class="s">${esc(a.body)}</div></div></li>`).join('') || '<li class="empty">없음</li>'}</ul>`;
  if (tab === 'commute') return `
    <h4>출퇴근</h4>
    <div class="grid2">
      <label class="lbl">아침 브리핑<input class="field" type="time" data-st="briefing" value="${stDraft.briefing}" /></label>
      <label class="lbl">출근 예정<input class="field" type="time" data-st="workStart" value="${stDraft.workStart}" /></label>
      <label class="lbl">퇴근 예정<input class="field" type="time" data-st="workEnd" value="${stDraft.workEnd}" /></label>
      <label class="lbl">퇴근 정리 알림<select class="field" data-st="leaveReminder" data-num>${[15, 30, 60].map((m) => `<option value="${m}" ${stDraft.leaveReminder === m ? 'selected' : ''}>${m}분 전</option>`).join('')}</select></label>
    </div>
    <label class="lbl">집 주소 (길 안내용)<input class="field" data-st="home" value="${esc(stDraft.home)}" placeholder="예: 서울 마포구 ..." /></label>
    <label class="lbl">회사 주소<input class="field" data-st="office" value="${esc(stDraft.office)}" placeholder="예: 서울 강남구 ..." /></label>`;
  if (tab === 'days') return `
    <h4>근무요일</h4>
    <div class="say">근무요일에만 아침 브리핑·출근 기록·퇴근 정리 알림이 동작해요.</div>
    <div class="chips st-days">${'일월화수목금토'.split('').map((d, i) => `<button class="chip ${stDraft.workdays.includes(i) ? 'on' : ''}" data-wd="${i}">${d}</button>`).join('')}</div>`;
  if (tab === 'staff') return `
    <h4>직원</h4>
    <label class="lbl">직원 사진</label>
    <div class="say">직원 사진은 서버에 올리지 않고 <b>이 기기에만</b> 저장돼요. 다른 기기(폰↔PC)로 옮길 때는 파일로 내보내서 가져오세요.</div>
    <div class="inline"><button class="btn btn-small" id="ph-export">📤 사진 내보내기</button>
      <button class="btn btn-small" id="ph-import">📥 사진 가져오기</button>
      <span class="muted">실사 ${countPics('real')}명 · 애니 ${countPics('anime')}명</span>
      <input type="file" id="ph-file" accept=".json,application/json" hidden /></div>
    <label class="lbl">사진 스타일</label>
    <div class="chips st-style"><button class="chip ${photoStyle() === 'real' ? 'on' : ''}" data-style="real">📷 실사</button><button class="chip ${photoStyle() === 'anime' ? 'on' : ''}" data-style="anime">🎨 애니</button></div>
    <div class="inline"><label class="btn btn-small">🗂️ 애니 사진 한꺼번에 넣기 (zip·여러 장)<input type="file" id="anime-bulk" accept="image/*,.zip,application/zip" multiple hidden /></label></div>
    <div class="say">zip 하나나 이미지 여러 장을 고르면, 섞어서 직원 ${AGENTS.length}명 × 요일 7칸(${AGENTS.length * 7}칸)에 한 장씩 넣어요.</div>
    <div class="say">애니로 바꾼 뒤 직원 정보창의 <b>✎ 이름·사진</b>에서 넣는 사진은 애니 사진으로 따로 저장돼요. 애니 사진이 없는 직원은 실사로 보여요. (이 기기만)</div>
    <label class="lbl">사진·호감도 표시</label>
    <div class="inline"><button class="btn btn-small${photosHidden() ? ' btn-primary' : ''}" id="ph-hide">${photosHidden() ? '🙂 직원 사진 보이기' : '🙈 직원 사진 숨기기'}</button>
      <span class="muted">${photosHidden() ? '지금 사진과 호감도를 숨기는 중이에요 (이 기기만)' : '누르면 이 기기에서 사진 대신 도트 캐릭터로, 호감도도 안 보여요'}</span></div>`;
  return `
    <h4>정보</h4>
    <div class="st-ver-only">버전<b>v${APP_VERSION}</b></div>`;
}
function openSettings(tab = stTab) {
  stTab = tab;
  if (!stDraft || document.body.dataset.view !== 'settings') stDraft = structuredClone(stSaved());   // 설정을 새로 열면 저장된 값으로 시작
  const perm = 'Notification' in window ? Notification.permission : 'unsupported';
  const u = state.user || {};
  const body = $('#settings-body');
  body.innerHTML = `<div class="st-wrap">
    <nav class="st-tabs" role="tablist">${ST_TABS.map(([k, ic, t]) => `<button role="tab" class="st-tab${k === tab ? ' on' : ''}${ST_KEYS[k] && stDirty(k) ? ' dirty' : ''}" data-st-tab="${k}" aria-selected="${k === tab}" aria-label="${t}" title="${t}"><span>${ic}</span></button>`).join('')}</nav>
    <div class="st-pane" role="tabpanel">${stTabHTML(tab, stSaved(), perm, u)}${stSaveBtn(tab)}</div></div>`;
  $$('[data-st-tab]', body).forEach((b) => b.onclick = () => { openSettings(b.dataset.stTab); $('.st-pane', body).scrollTop = 0; });
  const mark = () => { $('#st-save', body).disabled = !stDirty(stTab); $('.st-save .muted', body).textContent = stDirty(stTab) ? '바뀐 내용이 있어요' : '저장된 상태예요'; $(`[data-st-tab="${stTab}"]`, body).classList.toggle('dirty', stDirty(stTab)); };
  const toggle = (arr, v) => (arr.includes(v) ? arr.filter((x) => x !== v) : [...arr, v]);
  $$('[data-off]', body).forEach((b) => b.onclick = () => { stDraft.alarmOffsets = toggle(stDraft.alarmOffsets, +b.dataset.off).sort((a, c) => c - a); b.classList.toggle('on'); mark(); });
  $$('[data-wd]', body).forEach((b) => b.onclick = () => { stDraft.workdays = toggle(stDraft.workdays, +b.dataset.wd).sort(); b.classList.toggle('on'); mark(); });
  $$('[data-st]', body).forEach((f) => f.oninput = f.onchange = () => { const v = f.value.trim(); stDraft[f.dataset.st] = 'num' in f.dataset ? +v : (v || (f.type === 'time' ? stSaved()[f.dataset.st] : v)); mark(); });
  const sv = $('#st-save', body); if (sv) sv.onclick = () => {
    const keys = ST_KEYS[stTab] || []; if (!keys.length) return;
    state.data.settings = { ...stSaved(), ...Object.fromEntries(keys.map((k) => [k, structuredClone(stDraft[k])])) };
    save(); refresh(); rerenderPanel(); openSettings(); notice('저장되었습니다');
  };
  const lo = $('#st-logout'); if (lo) lo.onclick = () => $('#btn-logout').click();
  const bk = $('#st-backup'); if (bk) bk.onclick = () => $('#btn-export').click();
  const ins = $('#st-install'); if (ins) ins.onclick = async () => { installEvt.prompt(); await installEvt.userChoice; installEvt = null; openSettings(); };
  if ($('#anime-bulk')) $('#anime-bulk').onchange = (e) => bulkAnime(e.target.files);
  $$('[data-style]', body).forEach((b) => b.onclick = () => {
    if (b.dataset.style === photoStyle()) return;
    if (b.dataset.style === 'anime') localStorage.setItem('photoStyle', 'anime'); else localStorage.removeItem('photoStyle');
    refresh(); rerenderPanel(); openSettings(); notice(b.dataset.style === 'anime' ? '직원 사진을 애니로 보여 줘요' : '직원 사진을 실사로 보여 줘요');
  });
  if ($('#ph-hide')) $('#ph-hide').onclick = () => {
    const on = !photosHidden(); on ? localStorage.setItem('hidePhotos', '1') : localStorage.removeItem('hidePhotos');
    refresh(); rerenderPanel(); openSettings(); notice(on ? '직원 사진과 호감도를 숨겼어요' : '직원 사진과 호감도를 다시 보여 줘요');
  };
  // 직원 사진 파일 내보내기·가져오기 (기기 간 이동용, 서버 거치지 않음)
  if ($('#ph-export')) $('#ph-export').onclick = () => {
    const out = Object.fromEntries(Object.entries(state.data.agentProfiles).filter(([, v]) => v?.photo || v?.cutout || v?.week || v?.anime).map(([k, v]) => [k, { ...(v.photo && { photo: v.photo }), ...(v.cutout && { cutout: v.cutout }), ...(v.week && { week: v.week }), ...(v.anime && { anime: v.anime }) }]));
    if (!Object.keys(out).length) return toast('이 기기에 사진이 없어요');
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(out)], { type: 'application/json' }));
    a.download = `비서실-직원사진-${ymd()}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  };
  if ($('#ph-import')) $('#ph-import').onclick = () => $('#ph-file').click();
  if ($('#ph-file')) $('#ph-file').onchange = async (e) => {
    const f = e.target.files[0]; if (!f) return;
    const before = JSON.stringify(state.data.agentProfiles);
    try {
      const data = JSON.parse(await f.text()); const ok = (u) => typeof u === 'string' && u.startsWith('data:image/');
      let n = 0;
      for (const [k, v] of Object.entries(data)) {
        if (!agentById(k) || !v) continue;
        const root = (state.data.agentProfiles[k] ||= {});
        const take = (p, v) => {
          if (ok(v.photo)) p.photo = v.photo; if (ok(v.cutout)) p.cutout = v.cutout;
          if (v.week && typeof v.week === 'object') for (const [d, w] of Object.entries(v.week)) if (/^[0-6]$/.test(d) && w && (ok(w.photo) || ok(w.cutout))) (p.week ||= {})[d] = { ...(ok(w.photo) && { photo: w.photo }), ...(ok(w.cutout) && { cutout: w.cutout }) };
          return ok(v.photo) || ok(v.cutout) || !!v.week;
        };
        let got = take(root, v);
        if (v.anime && typeof v.anime === 'object') got = take((root.anime ||= {}), v.anime) || got;
        if (got) n++;
      }
      if (!n) return toast('사진 파일이 아니에요');
      if (!(await savePhotos())) { state.data.agentProfiles = JSON.parse(before); return toast('저장 공간이 부족해서 사진을 넣지 못했어요'); }
      save(); refresh(); openSettings(); notice(`직원 ${n}명 사진을 넣었어요`);
    } catch { toast('파일을 읽지 못했어요'); }
  };
  const p = $('#perm'); if (p) p.onclick = async () => { await Notification.requestPermission(); openSettings(); };
  const on = $('#push-on'); if (on) on.onclick = async () => {
    on.disabled = true; on.textContent = '설정 중…';
    try { await cloud.enablePush(); pushOn = true; toast('폰 푸시를 켰어요'); } catch (e) { toast(e.message); }
    openSettings();
  };
  const off = $('#push-off'); if (off) off.onclick = async () => { await cloud.disablePush(); pushOn = false; toast('이 기기 푸시를 껐어요'); openSettings(); };
  if ($('#test-noti')) $('#test-noti').onclick = async () => {
    if (pushOn) { // 서버를 거쳐 실제 푸시로 확인
      const r = await cloud.api('test-push');
      return toast(r.sent ? `서버 푸시를 보냈어요 (${r.sent}대)` : `푸시 실패: ${r.error || '구독된 기기 없음'}`);
    }
    notify({ id: 'test:' + Date.now(), title: '🔔 테스트 알림', body: '비서실 알림이 잘 와요!', agent: 'calendar' }, true);
  };
  if (document.body.dataset.view !== 'settings') { showView('settings'); $('#settings-body').scrollTop = 0; }   // 설정도 하나의 화면(모달 아님)
}
$('#settings-close').onclick = () => showView(mobile() ? 'office' : 'list');

// ================= 알림 =================
async function notify(a, force = false) {
  if (!document.hidden && office) alertScene(a); else toast(a.title);
  if (pushOn && !force) return; // 서버 푸시가 같은 알림을 보냄
  if (!('Notification' in window) || Notification.permission !== 'granted') return;
  const opts = { body: a.body, tag: a.id, icon: 'icons/bisasil-192.png', badge: 'icons/badge-72.png', data: { url: './', id: a.id } };
  const actions = [{ action: 'ok', title: '확인' }, { action: 'close', title: '닫기' }];   // 버튼 처리는 sw.js
  try { const reg = await navigator.serviceWorker?.ready; if (reg) return reg.showNotification(a.title, { ...opts, actions }); } catch { /* fallthrough */ }
  new Notification(a.title, opts);
}
// 알림 확인 → 해당 항목 체크 (루틴·피부관리·납부, 그 밖의 알림은 '확인함'으로만 표시)
function ackAlarm(id) {
  if (!state.data || !applyAck(state.data, id, ymd())) return;
  save(); refresh(); rerenderPanel(); toast('확인했어요 ✅');
}
let pullNow = null;   // 로그인하면 서버 내용을 바로 받아 오는 함수
navigator.serviceWorker?.addEventListener('message', (e) => {
  if (e.data?.type === 'ack') ackAlarm(e.data.id);
  if (e.data?.type === 'acked') { pullNow?.(); if (state.mode === 'google') loadPending().then(() => { refresh(); rerenderPanel(); }).catch(() => {}); }
});
function checkAlarms() {
  const now = Date.now(); const f = state.data.fired;
  if (f.date !== ymd()) { f.date = ymd(); f.ids = []; }
  for (const a of computeAlarms(state.data, state.events)) {
    if (a.at <= now && a.at > now - 5 * 60000 && !f.ids.includes(a.id)) { f.ids.push(a.id); save(); notify(a); }
  }
}

// ================= Google =================
// Google access token은 서버(assistant 함수)가 저장된 갱신 토큰으로 새로 받아 줌 → 새로고침해도 재로그인 불필요
async function freshGoogleToken() {
  const r = await cloud.api('access-token');
  if (!r.access_token) throw new Error(r.error === 'relogin_required' ? 'Google 권한이 만료됐어요. 로그아웃 후 다시 로그인해 주세요.' : (r.error || '토큰 오류'));
  state.token = r.access_token; return state.token;
}
async function gfetch(url, retried = false) {
  if (!state.token) await freshGoogleToken();
  const r = await fetch(url, { headers: { Authorization: `Bearer ${state.token}` } });
  if (r.status === 401 && !retried) { await freshGoogleToken(); return gfetch(url, true); }
  if (!r.ok) { const b = await r.json().catch(() => ({})); throw new Error(b.error?.message || `HTTP ${r.status}`); }
  return r.json();
}
const decode = (s) => { const t = document.createElement('textarea'); t.innerHTML = s; return t.value; };
ctx.loadMail = async () => {
  if (state.mode !== 'google') return;
  state.mailError = '';
  try {
    const list = await gfetch(`https://gmail.googleapis.com/gmail/v1/users/me/messages?q=${encodeURIComponent('is:unread in:inbox newer_than:3d')}&maxResults=10`);
    const msgs = await Promise.all((list.messages || []).map((m) => gfetch(`https://gmail.googleapis.com/gmail/v1/users/me/messages/${m.id}?format=metadata&metadataHeaders=From&metadataHeaders=Subject`)));
    state.mails = msgs.map((m) => {
      const h = (n) => m.payload?.headers?.find((x) => x.name === n)?.value || '';
      return { id: m.id, subject: h('Subject'), from: h('From').replace(/<.*>/, '').replace(/"/g, '').trim(), snippet: decode(m.snippet || ''), link: `https://mail.google.com/mail/u/0/#inbox/${m.threadId}` };
    });
    // 앱에서 '확인'한 메일은 목록에서 뺌 (Gmail 권한이 읽기 전용이라 Gmail 쪽 읽음 처리는 못 함)
    const seen = state.data.mailHandled || {}, old = Date.now() - 5 * 864e5;
    for (const [k, t] of Object.entries(seen)) if (t < old) delete seen[k];
    state.mails = state.mails.filter((x) => !seen[x.id]);
  } catch (e) { state.mailError = `메일을 불러오지 못했어요: ${e.message}`; }
  state.mailsLoaded = true; refresh();
};
ctx.loadCalendar = async () => {
  if (state.mode !== 'google') return;
  state.eventError = '';
  try {
    const day = new Date(); day.setHours(0, 0, 0, 0); const next = new Date(day); next.setDate(next.getDate() + 1);
    const s = new Date(day); s.setDate(s.getDate() - ((s.getDay() + 6) % 7)); const e = new Date(s); e.setDate(e.getDate() + 7);   // 이번 주 월~일
    const d = await gfetch(`https://www.googleapis.com/calendar/v3/calendars/primary/events?singleEvents=true&orderBy=startTime&maxResults=250&timeMin=${s.toISOString()}&timeMax=${e.toISOString()}`);
    state.weekEvents = (d.items || []).filter((x) => x.status !== 'cancelled').map((x) => {
      const allDay = !x.start.dateTime;
      const st = allDay ? new Date(x.start.date + 'T00:00') : new Date(x.start.dateTime);
      const en = allDay ? new Date(x.end.date + 'T00:00') : new Date(x.end.dateTime);
      return { id: x.id, title: x.summary || '(제목 없음)', start: +st, end: +en, allDay, location: x.location || '', link: x.htmlLink };
    });
    state.events = state.weekEvents.filter((x) => x.start < +next && (x.end > +day || x.start >= +day));   // 오늘 것만: 알림·다른 직원들이 씀
  } catch (e) { state.eventError = `일정을 불러오지 못했어요: ${e.message}`; }
  state.eventsLoaded = true; refresh();
};

// ================= 데모 =================
function loadDemo() {
  const at = (h, m) => { const d = new Date(); d.setHours(h, m, 0, 0); return +d; };
  state.mails = [
    { id: 'd1', subject: '[결재 요청] 11월 출장비 정산', from: '경영지원팀', snippet: '첨부된 정산서를 확인 후 승인 부탁드립니다.', link: 'https://mail.google.com/' },
    { id: 'd2', subject: '다음 주 프로젝트 킥오프 일정 조율', from: '박지민', snippet: '화요일 오전이나 목요일 오후 중 편하신 시간 알려주세요.', link: 'https://mail.google.com/' },
    { id: 'd3', subject: '카드 명세서가 도착했습니다', from: '카드사', snippet: '11월 이용 내역을 확인하세요.', link: 'https://mail.google.com/' },
  ];
  state.events = [
    { id: 'demo1', title: '팀 스탠드업', start: at(9, 30), end: at(9, 50), location: '회의실 A' },
    { id: 'demo2', title: '고객사 미팅', start: at(14, 0), end: at(15, 0), location: '본사 3층' },
    { id: 'demo3', title: '헬스장', start: at(19, 0), end: at(20, 0), location: '' },
    { id: 'demo4', title: '저녁 독서', start: at(22, 0), end: at(23, 0), location: '' },
  ];
  const mon = new Date(); mon.setDate(mon.getDate() - ((mon.getDay() + 6) % 7));
  const other = (i, h, title) => { const d = new Date(mon); d.setDate(d.getDate() + i); d.setHours(h, 0, 0, 0); return { id: 'demow' + i, title, start: +d, end: +d + 36e5, location: '' }; };
  state.weekEvents = [other(0, 10, '주간 회의'), other(2, 15, '디자인 리뷰'), other(3, 11, '치과'), other(4, 18, '저녁 약속'), other(5, 10, '등산')]
    .filter((e) => ymd(new Date(e.start)) !== ymd()).concat(state.events).sort((a, b) => a.start - b.start);
  state.mailsLoaded = state.eventsLoaded = true;
  loadDev(); loadPending(); loadHealth();
  const d = state.data;
  if (!d.items.length) {
    const y = new Date(); y.setDate(y.getDate() - 1);
    const pj = { id: uid(), name: '연말 보고서', due: ymd(new Date(Date.now() + 5 * 864e5)), progress: 40, next: '3분기 실적표 정리', createdAt: new Date().toISOString() };
    d.projects.push(pj);
    [
      { title: '주간 보고서 작성', type: 'todo', priority: 'high', due: ymd(), source: 'tasks' },
      { title: '은행 서류 제출', type: 'todo', due: ymd(y), source: 'tasks' },
      { title: '[연말 보고서] 초안 목차 잡기', type: 'todo', source: 'project', project: pj.id, due: pj.due },
      { title: '메일 처리: [결재 요청] 11월 출장비 정산', type: 'todo', priority: 'high', source: 'mail', note: '경영지원팀' },
      { title: '디자인 시안 피드백 주기', type: 'review', source: 'me' },
    ].forEach((p) => d.items.push({ id: uid(), note: '', link: null, project: null, done: false, priority: 'normal', createdAt: new Date().toISOString(), doneAt: null, ...p }));
    d.money.fixed.push({ id: uid(), name: '통신비', day: new Date().getDate(), amount: 55000 });
    d.money.expenses.push({ id: uid(), date: ymd(), amount: 9500, cat: '식비', memo: '점심' });
    d.money.shopping.push({ id: uid(), text: '우유', done: false }, { id: uid(), text: '세제', done: false });
    save();
  }
}

// ================= 화면 전환 (모바일 하단 탭) =================
function showView(v) {
  document.body.dataset.view = v;
  $$('.bottom-nav button').forEach((b) => b.classList.toggle('active', b.dataset.view === v));
}
$$('.bottom-nav button[data-view]').forEach((b) => b.onclick = () => (b.dataset.view === 'settings' ? openSettings() : (b.dataset.view === 'office' && $('#vn') && !$('#vn').hidden && endScript(), showView(b.dataset.view))));

// ================= 시작 =================
let started = false;
function startApp() {
  if (started) return; started = true;
  $('#login').hidden = true; $('#app').hidden = false; showView('office');
  buildOffice(); renderList(); refresh();  setInterval(refresh, 30000); setInterval(checkAlarms, 20000); setTimeout(checkAlarms, 1500);
  const ack = new URLSearchParams(location.search).get('ack');   // 앱이 꺼진 상태에서 알림의 확인을 눌러 열린 경우
  if (ack) { history.replaceState(null, '', location.pathname); ackAlarm(ack); }
  const h = new Date().getHours();
  setTimeout(() => say('tasks', h < 12 ? '좋은 아침이에요! ☀️' : h < 18 ? '오후도 힘내세요!' : '오늘 하루 수고 많으셨어요'), 600);
  // 출근일 아침(6~12시) 첫 실행이면 아침 브리핑 자동 시작
  const autoBrief = () => { const d = new Date(); if (DEFAULT_SETTINGS && (state.data.settings.workdays || [1, 2, 3, 4, 5]).includes(d.getDay()) && d.getHours() >= 6 && d.getHours() < 12 && state.data.briefedOn !== ymd()) startBriefing(); };
  if (state.mode !== 'google') setTimeout(autoBrief, 1800);
  if (state.mode === 'google') {
    Promise.all([ctx.loadMail(), ctx.loadCalendar(), loadDev().catch(() => {}), loadPending().catch(() => {}), loadHealth().catch(() => {})]).then(() => { refresh(); rerenderPanel(); setTimeout(autoBrief, 800); autoWeather(); if (state.mails.length) say('mail', `안 읽은 메일 ${state.mails.length}통 있어요!`); });
    setInterval(() => Promise.all([ctx.loadMail(), ctx.loadCalendar(), loadDev().catch(() => {}), loadPending().catch(() => {}), loadHealth().catch(() => {})]).then(() => { refresh(); rerenderPanel(); }), 5 * 60000);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) loadPending().then(() => { refresh(); rerenderPanel(); }).catch(() => {}); });
  }
}
Object.assign(ctx, { addItem, toggleItem, say, refresh, rerenderPanel, renderList, ackAlarm, startBriefing, openAgent });

// 로그인 버튼 → Google(Supabase Auth)로 이동 → 돌아오면 resumeSession()이 이어서 처리
$('#btn-google').onclick = async () => {
  const msg = $('#login-msg'); msg.textContent = '';
  if (!cloud.enabled) { msg.textContent = '서버 설정(public/config.js)이 아직 비어 있어요. 데모로 둘러보세요.'; return; }
  if (!cloud.sb) { msg.textContent = '인터넷 연결을 확인해 주세요.'; return; }
  const { error } = await cloud.signIn();
  if (error) msg.textContent = `로그인 실패: ${error.message}`;
};

async function resumeSession() {
  if (!cloud.sb) return;
  const msg = $('#login-msg');
  const s = await cloud.session(); if (!s) return;
  // 처음 로그인 직후에만 오는 Google 갱신 토큰을 서버에 맡김 (브라우저에는 남기지 않음)
  if (s.provider_refresh_token) await cloud.api('save-refresh-token', { refresh_token: s.provider_refresh_token });
  const st = await cloud.api('status');
  if (!st.allowed) {
    await cloud.signOut();
    msg.textContent = st.error ? `서버 확인 실패: ${st.error}` : `${s.user.email} 계정은 이 비서실에 등록되어 있지 않아요.`;
    return;
  }
  if (s.provider_token) state.token = s.provider_token;
  const meta = s.user.user_metadata || {};
  state.mode = 'google'; state.user = { email: s.user.email, name: meta.full_name || meta.name, picture: meta.avatar_url };
  cloud.setUser(s.user.id);
  load();
  try {
    const remote = await cloud.loadState();
    if (remote?.data) adopt(remote.data); // 서버 데이터가 기준
  } catch (e) { toast('서버 데이터를 불러오지 못해 이 기기 데이터로 시작해요'); }
  state.data.settings.tzOffset = localTzOffset();
  ctx.afterSave = (d) => cloud.saveState(d);
  // 다른 기기에서 바뀐 내용 받기: 앱으로 돌아올 때 + 1분마다
  const takeRemote = (data) => { adopt(data); state.data.settings.tzOffset = localTzOffset(); renderList?.(); refresh(); rerenderPanel(); };
  cloud.onRemoteNewer((data) => { takeRemote(data); toast('다른 기기에서 바뀐 내용을 불러왔어요. 방금 바꾼 게 있다면 다시 해 주세요.'); });
  const pull = () => cloud.pullIfNewer().then((r) => { if (r?.data) takeRemote(r.data); }).catch(() => {});
  pullNow = pull;
  document.addEventListener('visibilitychange', () => { if (!document.hidden) pull(); });
  setInterval(() => { if (!document.hidden) pull(); }, 60000);
  save(); // 시간대 반영 + 서버에 데이터가 없던 경우 첫 업로드
  pushOn = !!(await cloud.pushSubscription().catch(() => null));
  startApp();
  if (!st.google) toast('Google 권한이 없어 메일·일정을 못 읽어요. 다시 로그인해 주세요.');
}

ctx.photosChanged = () => { refresh(); rerenderPanel(); };   // 다른 탭에서 직원 사진을 바꿨을 때
$('#btn-demo').onclick = () => { state.mode = 'demo'; state.user = null; load(); loadDemo(); startApp(); };
$('#btn-logout').onclick = async () => {
  if (!confirm('로그아웃 하시겠습니까?')) return;
  if (state.mode === 'google') { await cloud.flush(); await cloud.signOut(); }
  location.reload();
};
$('#panel-close').onclick = closeAgent;
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') { if ($('#photo-view')) return closePhoto(); closeDialog(); closeAgent(); } });
// 사장님 이동: WASD·방향키 (한글 입력 상태여도 되도록 e.code), E·스페이스·엔터로 대화/사용, 대화 중에는 숫자 키로 선택
const MOVE_KEYS = { KeyW: 'up', ArrowUp: 'up', KeyS: 'down', ArrowDown: 'down', KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right' };
const typingIn = (e) => e.target.closest?.('input, textarea, select, [contenteditable="true"]');
const officeShown = () => office && !$('#app').hidden && document.body.dataset.view !== 'settings' && $('#office').offsetParent !== null;
document.addEventListener('keydown', (e) => {
  if (typingIn(e) || e.ctrlKey || e.metaKey || e.altKey || !officeShown()) return;
  const vnOpen = !$('#vn').hidden;
  if (vnOpen) {
    const n = /^(Digit|Numpad)([1-9])$/.exec(e.code);
    if (n) { e.preventDefault(); return choose(+n[2] - 1); }
    if (['KeyE', 'Space', 'Enter'].includes(e.code) && !e.repeat) { e.preventDefault(); if (!dlg.script[dlg.i]?.choices || dlg.typing) advance(); }
    return;
  }
  const d = MOVE_KEYS[e.code];
  if (d) { e.preventDefault(); office.hold(d, true); return; }
  if (['KeyE', 'Space', 'Enter'].includes(e.code) && !e.repeat && $('#agent-panel').hidden) { e.preventDefault(); office.interact(); }
});
document.addEventListener('keyup', (e) => { const d = MOVE_KEYS[e.code]; if (d) office?.hold(d, false); });
window.addEventListener('blur', () => Object.values(MOVE_KEYS).forEach((d) => office?.hold(d, false)));
if (!cloud.enabled) $('#setup-hint').open = true;
resumeSession().catch((e) => { $('#login-msg').textContent = `로그인 확인 실패: ${e.message}`; });

// PWA: 서비스 워커 등록 + 설치 버튼
// 새 버전 자동 적용: 앱을 다시 볼 때·30분마다 업데이트 확인, 새 서비스워커가 넘겨받으면 새로고침
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js').then((reg) => {
    document.addEventListener('visibilitychange', () => { if (!document.hidden) reg.update().catch(() => {}); });
    setInterval(() => reg.update().catch(() => {}), 30 * 60000);
  }).catch(() => {});
  let hadController = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (hadController) location.reload(); hadController = true; });
}
let installEvt = null;
addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installEvt = e; $$('.btn-install').forEach((b) => (b.hidden = false)); });
$$('.btn-install').forEach((b) => b.onclick = async () => { if (!installEvt) return; installEvt.prompt(); await installEvt.userChoice; installEvt = null; $$('.btn-install').forEach((x) => (x.hidden = true)); });

// 폰 레이아웃: 사무실 영역의 시작 위치를 재서 사무실+직원 칸이 화면 한 장에 딱 맞게
function setTopH() { const w = $('.office-wrap'); if (w && w.offsetParent) document.documentElement.style.setProperty('--wrap-top', Math.round(w.getBoundingClientRect().top + scrollY) + 'px'); }
addEventListener('resize', setTopH); setTopH();
