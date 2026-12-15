// 알림 규칙 — 순수 함수. 앱(로컬 알림)과 서버(Edge Function 푸시)가 이 파일을 그대로 같이 쓴다.
// 서버는 UTC로 돌기 때문에 사용자 시간대 오프셋(분)을 받아 "현지 날짜/시각"을 계산한다.
// computeAlarms(data, events, nowMs, tzOffsetMin) → [{ id, at(ms), title, body, agent }]

export const DEFAULT_SETTINGS = {
  workStart: '09:00',
  workEnd: '18:00',
  briefing: '08:30',
  workdays: [1, 2, 3, 4, 5],   // 0=일 … 6=토
  alarmOffsets: [60, 10, 0],   // 일정 시작 n분 전 (0 = 정각)
  leaveReminder: 30,           // 퇴근 n분 전 정리 알림
  home: '',
  office: '',
};

export const localTzOffset = () => -new Date().getTimezoneOffset(); // 한국 = 540
const shift = (ms, off) => new Date(ms + off * 60000);              // getUTC*로 현지값을 읽기 위한 이동
const pad = (n) => String(n).padStart(2, '0');
export const ymdTz = (ms, off) => { const d = shift(ms, off); return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`; };
const hmTz = (ms, off) => { const d = shift(ms, off); return `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`; };
// 현지 날짜(YYYY-MM-DD) + 현지 시각(HH:MM) → 절대 ms
const atTz = (ymd, hhmm, off) => {
  const [y, mo, d] = ymd.split('-').map(Number); const [h, m] = String(hhmm || '00:00').split(':').map(Number);
  return Date.UTC(y, mo - 1, d, h, m) - off * 60000;
};
export const offsetLabel = (off) => (off === 0 ? '정각' : off % 60 === 0 ? `${off / 60}시간 전` : `${off}분 전`);

export function computeAlarms(data, events, nowMs = Date.now(), off = localTzOffset()) {
  const s = { ...DEFAULT_SETTINGS, ...(data.settings || {}) };
  const key = ymdTz(nowMs, off);
  const local = shift(nowMs, off);
  const weekday = local.getUTCDay();
  const isWorkday = s.workdays.includes(weekday);
  const open = (data.items || []).filter((i) => !i.done);
  const todays = (events || []).filter((e) => !e.allDay && ymdTz(e.start, off) === key).sort((a, b) => a.start - b.start);
  const out = [];

  // 1) 일정별 알림
  for (const e of todays) {
    const offsets = (data.eventAlarms && data.eventAlarms[e.id]) || s.alarmOffsets;
    for (const o of offsets) {
      out.push({
        id: `ev:${e.id}:${o}:${key}`, at: e.start - o * 60000, agent: 'alerts',
        title: o === 0 ? `지금 시작: ${e.title}` : `${offsetLabel(o).replace(' 전', '')} 뒤: ${e.title}`,
        body: [hmTz(e.start, off), e.location].filter(Boolean).join(' · '),
      });
    }
  }

  if (isWorkday) {
    // 2) 아침 브리핑
    const first = todays[0];
    out.push({
      id: `brief:${key}`, at: atTz(key, s.briefing, off), agent: 'chief',
      title: '☀️ 오늘 브리핑',
      body: `일정 ${todays.length}건 · 할 일 ${open.length}건${first ? ` · 첫 일정 ${hmTz(first.start, off)} ${first.title}` : ''}`,
    });
    // 3) 퇴근 전 정리
    out.push({
      id: `leave:${key}`, at: atTz(key, s.workEnd, off) - s.leaveReminder * 60000, agent: 'commute',
      title: `퇴근 ${s.leaveReminder}분 전이에요`,
      body: open.length ? `남은 할 일 ${open.length}건 — 내일로 넘길 것을 정리해 주세요.` : '남은 할 일이 없어요. 깔끔한 퇴근!',
    });
  }

  // 4) 고정지출 납부일 (말일보다 큰 날짜는 말일로)
  const lastDay = new Date(Date.UTC(local.getUTCFullYear(), local.getUTCMonth() + 1, 0)).getUTCDate();
  for (const f of (data.money && data.money.fixed) || []) {
    if (Math.min(Number(f.day), lastDay) === local.getUTCDate()) {
      out.push({
        id: `fixed:${f.id}:${key}`, at: atTz(key, '09:00', off), agent: 'bills',
        title: `💳 오늘 납부: ${f.name}`, body: f.amount ? `${Number(f.amount).toLocaleString('ko-KR')}원` : '',
      });
    }
  }

  // 5) 생일·기념일 (contacts: { id, name, birthday:'MM-DD', anniversary:'MM-DD', relation })
  const mmdd = key.slice(5);
  const tomorrow = ymdTz(nowMs + 86400000, off).slice(5);
  for (const c of data.contacts || []) {
    for (const [field, label, emoji] of [['birthday', '생일', '🎂'], ['anniversary', '기념일', '💐']]) {
      const d = c[field]; if (!d) continue;
      if (d === mmdd) out.push({ id: `${field}:${c.id}:${key}`, at: atTz(key, '09:00', off), agent: 'contacts',
        title: `${emoji} 오늘은 ${c.name}님 ${label}이에요`, body: c.relation ? `${c.relation} · 연락 한번 해 보세요` : '연락 한번 해 보세요' });
      if (d === tomorrow) out.push({ id: `${field}-eve:${c.id}:${key}`, at: atTz(key, '20:00', off), agent: 'contacts',
        title: `${emoji} 내일은 ${c.name}님 ${label}이에요`, body: '선물이나 메시지를 미리 준비해 볼까요?' });
    }
  }

  // 6) 피부관리 루틴 (아침·저녁, 그날의 스페셜 케어 포함)
  const sk = data.skin;
  if (sk && sk.remind !== false) {
    const special = (sk.weekly || []).filter((w) => (w.days || []).includes(weekday)).map((w) => w.name);
    for (const [k, label, emoji] of [['am', '아침', '🌤️'], ['noon', '점심', '☀️'], ['pm', '저녁', '🌙']]) {
      const steps = sk[k] || []; const t = sk[k + 'Time'];
      if (!steps.length || !t) continue;
      out.push({ id: `skin-${k}:${key}`, at: atTz(key, t, off), agent: 'routine',
        title: `🧴 ${label} 피부관리 시간이에요 ${emoji}`,
        body: steps.join(' → ') + (k === 'pm' && special.length ? ` · 오늘 스페셜: ${special.join(', ')}` : '') });
    }
  }

  // 7) 매일 루틴 알림 (routines.alarms: { 루틴 이름: 'HH:MM' })
  const rt = data.routines || {};
  for (const [name, t] of Object.entries(rt.alarms || {})) {
    if (!t || !(rt.list || []).includes(name)) continue;
    out.push({ id: `rt:${name}:${key}`, at: atTz(key, t, off), agent: 'routine', title: `🌿 루틴 시간이에요: ${name}`, body: '끝냈으면 확인을 눌러 주세요. 소라가 체크해 둘게요.' });
  }

  return out.sort((a, b) => a.at - b.at);
}

// 알림에서 '확인'을 눌렀을 때: 알림 id에 맞는 항목을 체크한다. 앱과 서버(ack-alarm 함수)가 같이 씀.
// id 끝 10글자는 알림 날짜. today(현지 날짜)와 다르면 매일 초기화되는 항목은 건드리지 않음. 바뀐 게 있으면 true
export function applyAck(data, id, today) {
  const date = String(id).slice(-10), kind = String(id).split(':')[0];
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
  if (kind === 'fixed') {   // 납부: 그 달을 '냈음'으로
    const f = ((data.money && data.money.fixed) || []).find((x) => String(x.id) === id.slice(6, -11));
    if (f) f.paid = date.slice(0, 7);
    if (date !== today) return !!f;
  }
  if (date !== today) return false;
  if (kind === 'rt') {
    const r = data.routines, name = id.slice(3, -11);
    if (r && (r.list || []).includes(name)) {
      if (r.date !== today) { r.date = today; r.checked = []; }
      if (!r.checked.includes(name)) r.checked = [...r.checked, name];
    }
  }
  const part = /^skin-(am|noon|pm)$/.exec(kind)?.[1];
  if (part && data.skin) {
    const sk = data.skin, wd = new Date(date + 'T00:00:00Z').getUTCDay();
    if (sk.done?.date !== today) sk.done = { date: today, ids: [] };
    const ids = (sk[part] || []).map((x) => `${part}:${x}`);
    if (part === 'pm') ids.push(...(sk.weekly || []).filter((w) => (w.days || []).includes(wd)).map((w) => 'sp:' + w.name));   // 저녁 알림에 같이 안내한 스페셜 케어
    sk.done.ids = [...new Set([...sk.done.ids, ...ids])];
  }
  if (data.acked?.date !== today) data.acked = { date: today, ids: [] };
  if (!data.acked.ids.includes(id)) data.acked.ids.push(id);
  return true;
}

// 사용처로 지출 분류 추측 (앱의 '확인 대기'와 서버의 알림 '확인'이 같이 씀)
const CAT_RULES = [['식비', /카페|커피|스타벅스|투썸|이디야|메가|배달|요기요|쿠팡이츠|식당|김밥|치킨|피자|버거|맥도날드|롯데리아|베이커리|파리바게뜨|뚜레쥬르/], ['교통', /택시|카카오T|티머니|버스|지하철|코레일|SRT|주유|GS칼텍스|SK에너지|S-OIL|주차/],
  ['쇼핑', /쿠팡|11번가|G마켓|옥션|무신사|네이버페이|올리브영|다이소/], ['생활', /GS25|CU|세븐일레븐|이마트|홈플러스|롯데마트|약국|병원|마트/]];
export const guessCat = (m) => (CAT_RULES.find(([, re]) => re.test(m)) || ['기타'])[0];
