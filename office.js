// 비서실 사무실 지도 — Gather "Startup" 느낌의 위에서 내려다본 넓은 사무실 (독자 디자인, 코드로 그림)
// · 40×28 타일, 끌어서 이동 · 두 손가락/휠로 확대
// · 직원은 도트 사람. 위치와 행동이 실제 상태를 나타냄(상황판) · 아침 브리핑 · 알림 시 앞으로 걸어 나옴
const T = 32;                    // 타일 한 칸(월드 px). 도트 1픽셀 = T/16
const W = 40, H = 28;
const PX = T / 16;

// ---------- 색 ----------
const C = {
  outline: '#3a3540', wallCap: '#565b66', wallFace: '#8d93a0', wallFaceLo: '#767c89', glass: 'rgba(170,215,240,.45)', glassFrame: '#9fb3c4',
  hall: ['#f3dcc6', '#efd3ba'], hallLine: 'rgba(160,110,80,.12)',
  carpetPurple: ['#8a86c9', '#827ec2'], carpetGray: ['#8d96a0', '#87909a'], wood: ['#d6b48c', '#cfac83'], cafe: ['#c49a6c', '#bb9163'],
  tile: ['#eef2f4', '#e2e8ec'], lobby: ['#ece6dc', '#e5dfd4'], meeting: ['#5f6f8e', '#5a6a88'], chief: ['#7a6a8e', '#756587'], garden: ['#a9d79b', '#a1cf93'], antique: ['#6e4a32', '#68452e'],
  desk: '#f5f5f2', deskEdge: '#c9ccd2', chair: '#3d4048', chairHi: '#555963', monitor: '#2c3038', screen: '#7fb7e6',
  sofa: '#f0917a', sofaDark: '#d9765f', wood2: '#b98654', plant: '#5fb36a', plantDark: '#3f8f4c', pot: '#d98a5a',
};

// ---------- 지도 만들기 ----------
const floor = Array.from({ length: H }, () => Array(W).fill('hall'));
const wall = Array.from({ length: H }, () => Array(W).fill(0));     // 0 없음, 1 벽, 2 유리벽
const fillF = (x0, y0, x1, y1, t) => { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) floor[y][x] = t; };
const hWall = (y, x0, x1, kind = 1) => { for (let x = x0; x <= x1; x++) wall[y][x] = kind; };
const vWall = (x, y0, y1, kind = 1) => { for (let y = y0; y <= y1; y++) wall[y][x] = kind; };
const door = (x, y) => { wall[y][x] = 0; };

// 바깥벽
hWall(0, 0, W - 1); hWall(H - 1, 0, W - 1); vWall(0, 0, H - 1); vWall(W - 1, 0, H - 1);
// 위쪽 방들: 사장실(나) ↔ 비서실장실 | 카페 | 대회의실(유리) | 탕비실
fillF(1, 1, 6, 6, 'antique'); fillF(8, 1, 13, 6, 'chief'); fillF(15, 1, 21, 6, 'cafe'); fillF(23, 1, 33, 8, 'meeting'); fillF(35, 1, 38, 8, 'tile');
vWall(7, 0, 7); vWall(14, 0, 7); hWall(7, 0, 14); door(4, 7); door(11, 7); door(7, 3);   // 비서실장실 → 사장실 바로 연결
hWall(7, 15, 16);                                                                  // 카페는 앞이 트인 공간
vWall(22, 0, 9); hWall(9, 22, 34, 2); vWall(34, 0, 9); door(27, 9); door(28, 9); door(29, 9);  // 대회의실 유리벽
hWall(9, 34, 39); door(36, 9);
// 자료실(프린터)
fillF(33, 12, 38, 16, 'carpetGray'); hWall(11, 32, 39); vWall(32, 11, 17); hWall(17, 32, 39); door(32, 13); door(32, 14);
// 회의실 1(작은 허들룸)·2(두 팀) / 3(큰 회의)
fillF(1, 18, 4, 21, 'wood'); fillF(6, 18, 11, 21, 'wood'); fillF(1, 23, 11, 26, 'meeting');
hWall(17, 0, 12); vWall(12, 18, 26, 2); vWall(5, 18, 21, 2); hWall(22, 1, 11, 2);
door(4, 17); door(12, 20); door(12, 24);
// 휴게실
fillF(31, 19, 38, 26, 'carpetGray'); hWall(18, 30, 39); vWall(30, 18, 27); door(30, 22); door(30, 23);
// 업무 구역 카펫(부서별 책상 섬) + 정원(오른쪽으로 넓힘)
fillF(14, 10, 18, 15, 'carpetPurple'); fillF(20, 10, 24, 15, 'carpetPurple'); fillF(26, 11, 30, 15, 'carpetPurple');
fillF(14, 19, 18, 24, 'carpetPurple'); fillF(20, 19, 24, 24, 'carpetPurple');
fillF(1, 9, 11, 15, 'garden');
// 정문(아래쪽 복도)
const FRONT_DOOR = [15, 16];
for (const x of FRONT_DOOR) door(x, 27);

// ---------- 가구 (x,y,w,h 타일 / block 여부 / 그리는 함수) ----------
const objs = [];
const blocked = new Set();
const K = (x, y) => `${x},${y}`;
function put(kind, x, y, w = 1, h = 1, block = true, extra = {}) {
  objs.push({ kind, x, y, w, h, ...extra });
  if (block) for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) blocked.add(K(x + i, y + j));
}
// 업무 책상 섬: 위줄 책상(y) — 의자 y-1(앞을 보고 앉음) / 아래줄 책상(y+1) — 의자 y+2(뒷모습)
const SEATS = {};   // 직원 id → [x,y,facing]
function island(x, y, topIds, botIds) {
  for (let i = 0; i < 3; i++) {
    put('desk', x + i, y, 1, 1, true, { face: 'down' }); put('desk', x + i, y + 1, 1, 1, true, { face: 'up' });
    put('chair', x + i, y - 1, 1, 1, false); put('chair', x + i, y + 2, 1, 1, false, { back: true });
    if (topIds[i]) SEATS[topIds[i]] = [x + i, y - 1, 'down'];
    if (botIds[i]) SEATS[botIds[i]] = [x + i, y + 2, 'up'];
  }
}
island(15, 12, ['mail', 'calendar', 'alerts'], ['assist', null, null]);                   // 비서실
island(21, 12, ['tasks', 'project', 'minutes'], ['commute', 'route', null]);         // 업무팀
island(27, 12, ['routine', 'fitness', 'study'], ['notes', 'contacts', null]);        // 복지팀 · 개인팀
island(15, 21, ['money', 'bills', 'shopping'], [null, null, null]);                  // 총무팀
island(21, 21, ['devlead', 'devfront', 'devback'], ['devai', 'dev3d', 'devtrend']);  // 개발팀
// 책상 섬 옆 소품
put('cabinet', 18, 10); put('cabinet', 24, 10); put('cabinet', 30, 11); put('lamp', 14, 15); put('lamp', 20, 15); put('lamp', 26, 15);
put('cabinet', 18, 19); put('cabinet', 24, 19); put('plant', 14, 24); put('plant', 31, 15);

// 사장실(나) — 앤티크
put('antiquedesk', 2, 3, 3, 1); put('boss', 3, 2, 1, 1, true);
put('bookcase', 1, 1, 2, 1); put('bookcase', 4, 1, 2, 1); put('globe', 6, 1); put('grandclock', 1, 5);
put('armchair', 6, 5, 1, 1, true, { face: 'left' }); put('lamp', 6, 4, 1, 1, true); put('rug', 2, 4, 3, 2, false, { color: '#8a2f2f', persian: true });
put('painting', 2, 0, 2, 1, false); put('fern', 1, 3);
// 비서실장실 (사장실과 문으로 바로 연결)
put('bigdesk', 9, 3, 3, 1); put('chair', 10, 2, 1, 1, false); SEATS.chief = [10, 2, 'down'];
put('shelf', 12, 1, 2, 1); put('cabinet', 9, 1); put('sofa_v', 13, 4, 1, 2); put('rug', 9, 5, 3, 1, false, { color: '#b9a6cf' });
put('plant', 13, 6); put('lamp', 8, 6, 1, 1, true);
// 대회의실: 큰 테이블 + 의자 18 + 화면
put('table', 24, 3, 9, 3); put('screen', 25, 1, 7, 1, false);
const MEET = [];                                   // 26자리: 위 9 · 아래 9 · 양끝 2 · 뒷줄 6 (직원 22명 + 여유)
for (let i = 0; i < 9; i++) { put('chair', 24 + i, 2, 1, 1, false); MEET.push([24 + i, 2, 'down']); put('chair', 24 + i, 6, 1, 1, false, { back: true }); MEET.push([24 + i, 6, 'up']); }
put('chair', 23, 4, 1, 1, false); MEET.push([23, 4, 'right']); put('chair', 33, 4, 1, 1, false); MEET.push([33, 4, 'left']);
for (const x of [24, 25, 26, 30, 31, 32]) { put('chair', x, 8, 1, 1, false, { back: true }); MEET.push([x, 8, 'up']); }
put('plant', 33, 1); put('plant', 23, 8); put('plant', 33, 8);
const HOST = [33, 3, 'left'];                      // 진행자(비서실장)는 화면 옆에 서서 진행
// 카페: 바리스타 + 앉을 자리
put('counter', 15, 2, 5, 1); put('coffee', 15, 1); put('coffee', 16, 1); put('barista', 17, 1); put('fridge2', 19, 1); put('menu', 18, 1, 1, 1, true);
put('cafetable', 16, 5); put('cafetable', 19, 5); put('plant', 21, 1); put('plant', 21, 6);
for (const [sx, sy] of [[17, 3], [18, 3], [15, 5], [17, 5], [18, 5], [20, 5]]) put('stool', sx, sy, 1, 1, false);
// 탕비실 (예전 비서실장실 자리)
put('counter', 35, 1, 3, 1); put('sink', 36, 1, 1, 1, false); put('microwave', 37, 1, 1, 1, false); put('fridge', 38, 1);
put('water', 35, 5); put('snack', 38, 4); put('cafetable', 37, 6); put('stool', 36, 6, 1, 1, false); put('stool', 38, 6, 1, 1, false);
// 회의실 1: 3~4명이 TV 보며 짧게 모이는 허들룸
put('bigtv', 1, 18, 3, 1); put('lowtable', 2, 19, 2, 1);
for (const sx of [1, 2, 3, 4]) put('beanbag', sx, 20, 1, 1, false, { color: ['#f0917a', '#5aa0e0', '#f2c14e', '#7cc48a'][sx - 1] });
put('plant', 1, 21);
// 회의실 2: 두 팀(8명)이 TV 보며 회의
put('bigtv', 7, 18, 4, 1); put('table', 7, 19, 4, 2);
for (let i = 0; i < 4; i++) put('chair', 7 + i, 21, 1, 1, false, { back: true });
put('chair', 6, 19, 1, 1, false, { side: 'right' }); put('chair', 6, 20, 1, 1, false, { side: 'right' }); put('chair', 11, 19, 1, 1, false, { side: 'left' }); put('chair', 11, 20, 1, 1, false, { side: 'left' });
put('plant', 6, 18);
// 회의실 3: 큰 회의(10명), 벽면 TV로 프레젠테이션
put('bigtv', 3, 23, 6, 1); put('table', 3, 24, 6, 2);
for (let i = 0; i < 6; i++) put('chair', 3 + i, 26, 1, 1, false, { back: true });
put('chair', 2, 24, 1, 1, false, { side: 'right' }); put('chair', 2, 25, 1, 1, false, { side: 'right' }); put('chair', 9, 24, 1, 1, false, { side: 'left' }); put('chair', 9, 25, 1, 1, false, { side: 'left' });
put('plant', 1, 23); put('plant', 11, 26); put('lamp', 1, 26, 1, 1, true);
// 휴게실
put('sofa_h', 32, 20, 3, 1); put('sofa_h', 32, 25, 3, 1); put('lowtable', 33, 22, 1, 2); put('tv', 35, 19, 2, 1);
put('beanbag', 37, 22, 1, 1, true, { color: '#5aa0e0' }); put('beanbag', 37, 24, 1, 1, true, { color: '#f08ab4' }); put('plant', 31, 19); put('plant', 38, 26);
put('rug', 31, 21, 5, 3, false, { color: '#9aa4ae' }); put('vending', 38, 19); put('vending', 37, 19, 1, 1, true, { tint: '#3f7fd0' }); put('arcade', 31, 26); put('bookcase', 36, 26, 2, 1);
// 자료실
put('shelf', 33, 12, 2, 1); put('shelf', 36, 12, 2, 1); put('printer', 34, 15); put('printer', 37, 15); put('plant', 38, 16);
put('cabinet', 38, 12); put('cabinet', 33, 16); put('cabinet', 36, 16);
// 복도·업무 구역 소품
put('plant', 13, 9); put('plant', 19, 9); put('plant', 25, 10); put('plant', 31, 11); put('plant', 13, 26); put('plant', 25, 25);
put('whiteboard', 19, 17, 2, 1); put('water', 29, 17); put('shelf', 26, 17, 2, 1); put('vending', 23, 17); put('coatrack', 17, 26);
put('sofa_h', 19, 26, 3, 1); put('plant', 22, 26); put('bookcase', 27, 26, 2, 1); put('plant', 29, 26); put('lamp', 18, 26, 1, 1, true);
put('painting', 37, 9, 2, 1, false); put('plant', 12, 16);
// 정원(넓힘)
put('pond', 2, 10, 4, 2); put('bench', 1, 14, 2, 1, false); put('bench', 8, 14, 2, 1, false); put('tree', 7, 9); put('tree', 10, 11); put('tree', 1, 9);
put('flowers', 6, 12, 2, 1); put('flowers', 3, 13); put('flowers', 10, 13); put('plant', 5, 14); put('plant', 11, 9); put('lamp', 7, 14, 1, 1, true);

// 들를 곳(휴식) — [x,y,방향,아이콘,앉음]
const BREAK = [
  [17, 3, 'up', '☕', 1], [18, 3, 'up', '☕', 1], [15, 5, 'right', '🍰', 1], [17, 5, 'left', '☕', 1], [18, 5, 'right', '🧋', 1], [20, 5, 'left', '☕', 1],
  [36, 2, 'up', '🍵'], [37, 2, 'up', '🥪'], [35, 6, 'up', '💧'], [36, 6, 'right', '🍪', 1], [38, 6, 'left', '🍙', 1],
  [33, 21, 'down', '💤'], [35, 21, 'down', '📺'], [35, 24, 'up', '🎮'], [36, 23, 'right', '😌'], [31, 25, 'down', '🕹️'],
  [34, 14, 'up', '🖨️'], [37, 14, 'up', '📁'], [33, 13, 'up', '📚'],
  [4, 12, 'down', '🌿'], [1, 14, 'down', '🌳', 1], [2, 14, 'down', '🍃', 1], [8, 14, 'down', '☀️', 1], [9, 14, 'down', '🌸', 1],
  [20, 18, 'up', '🗒️'], [29, 18, 'up', '💧'], [23, 18, 'up', '🥤'],
];
const ENTRANCE = [15, 26, 'up'];
// 회의실 1·2·3 모임 자리 — 한가한 직원이 삼삼오오 모여 TV 보며 짧게 회의 [x,y,방향]
const ROOMS = [
  { cap: 4, spots: [[1, 20, 'up'], [2, 20, 'up'], [3, 20, 'up'], [4, 20, 'up']] },
  { cap: 5, spots: [[7, 21, 'up'], [8, 21, 'up'], [9, 21, 'up'], [10, 21, 'up'], [6, 19, 'right'], [6, 20, 'right'], [11, 19, 'left'], [11, 20, 'left']] },
  { cap: 6, spots: [[3, 26, 'up'], [4, 26, 'up'], [5, 26, 'up'], [6, 26, 'up'], [7, 26, 'up'], [8, 26, 'up'], [2, 24, 'right'], [2, 25, 'right'], [9, 24, 'left'], [9, 25, 'left']] },
];
const HUDDLE_ICONS = ['💬', '📊', '🗣️', '💡'];
// 사장님(나)이 다가가서 쓸 수 있는 기기. range: 이 거리(타일) 안이면 상호작용
export const DEVICES = [
  { kind: 'chair', x: 3, y: 2, label: '내 자리', icon: '🪑', range: 0.6 },
  { kind: 'barista', x: 17, y: 1, label: '바리스타', icon: '☕', range: 2.3 },
  { kind: 'water', x: 35, y: 5, label: '정수기', icon: '🚰' }, { kind: 'water', x: 29, y: 17, label: '정수기', icon: '🚰' },
  { kind: 'microwave', x: 37, y: 1, label: '전자레인지', icon: '🍱' }, { kind: 'fridge', x: 38, y: 1, label: '냉장고', icon: '🧊' },
  { kind: 'snack', x: 38, y: 4, label: '간식 바구니', icon: '🍪' },
  { kind: 'vending', x: 38, y: 19, label: '자판기', icon: '🥤' }, { kind: 'vending', x: 37, y: 19, label: '자판기', icon: '🥤' }, { kind: 'vending', x: 23, y: 17, label: '자판기', icon: '🥤' },
  { kind: 'arcade', x: 31, y: 26, label: '오락기', icon: '🕹️' },
  { kind: 'printer', x: 34, y: 15, label: '프린터', icon: '🖨️' }, { kind: 'printer', x: 37, y: 15, label: '프린터', icon: '🖨️' },
];
const CAFE_SPOTS = BREAK.filter((b) => b[3] && floor[b[1]][b[0]] === 'cafe').map((b) => [b[0], b[1], b[2]]);
export const BOSS_LOOK = { hair: 'short', hc: '#2a2420', shirt: '#2b2f3a' };
const DIRV = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };

const walkable = (x, y) => x > 0 && y > 0 && x < W - 1 && y < H - 1 && !wall[y][x] && !blocked.has(K(x, y));
function bfs(from, to) {
  const s = K(...from), g = K(...to), prev = new Map([[s, null]]), q = [from];
  while (q.length) {
    const [x, y] = q.shift(); if (K(x, y) === g) break;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy, k = K(nx, ny);
      if (prev.has(k) || !(walkable(nx, ny) || k === g)) continue;
      prev.set(k, K(x, y)); q.push([nx, ny]);
    }
  }
  if (!prev.has(g)) return null;
  const path = []; let c = g; while (c && c !== s) { path.unshift(c.split(',').map(Number)); c = prev.get(c); } return path;
}
const rand = (a, b) => a + Math.random() * (b - a);
const pick = (a) => a[Math.floor(Math.random() * a.length)];

// ================== 요일별 옷·포즈 ==================
// 월요일은 원래 옷. 다른 요일은 직원마다 정해진 옷 종류·색·포즈 (같은 요일이면 늘 같은 모습)
const TOPS = ['blazer', 'hoodie', 'knit', 'tee', 'shirt', 'dress', 'vest'];
const TOP_COLORS = ['#2f3a4f', '#8a3b4a', '#3f6e5a', '#c98a1a', '#6a5acd', '#e8d9c8', '#4a6fc4', '#b0567a', '#5d6670', '#f2c14e', '#7cc5cf', '#d9775a', '#9cbf6a', '#f3b9b4'];
const PANTS_COLORS = ['#3c4150', '#2b3a5c', '#5a4a3a', '#6b6f78', '#2a2a30', '#7a6a55'];
const POSES = ['wave', 'hips', 'cross', 'phone', 'coffee', 'none'];
const hashStr = (str) => [...str].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
export const DOW = ['일', '월', '화', '수', '목', '금', '토'];
export function lookFor(a, day = new Date().getDay()) {
  if (day === 1) return { ...a.look, pose: 'none' };
  const h = (k) => hashStr(a.id + ':' + day + ':' + k);
  const top = TOPS[h('t') % TOPS.length];
  return { ...a.look, top, shirt: TOP_COLORS[h('c') % TOP_COLORS.length], pants: PANTS_COLORS[h('p') % PANTS_COLORS.length],
    inner: h('i') % 2 ? '#f4f1ea' : '#2b2f3a', pose: POSES[h('o') % POSES.length], weekend: day === 0 || day === 6 };
}

// ================== 도트 사람 ==================
const SKIN = '#f3cfb3', SKIN_D = '#e0b394', PANTS_DEF = '#3c4150', SHOE = '#2a2a30';
function person(g, cx, fy, look, dir, step, sitting, typing, pose = 'none') {
  // cx, fy: 발 중심 월드 좌표. 몸 12×20 도트
  const p = PX, X = (i) => cx + (i - 6) * p, Y = (j) => fy + (j - 20) * p;
  const r = (i, j, w, h, c) => { g.fillStyle = c; g.fillRect(X(i), Y(j), w * p, h * p); };
  g.fillStyle = 'rgba(40,30,40,.22)'; g.beginPath(); g.ellipse(cx, fy - p, 5 * p, 1.8 * p, 0, 0, 7); g.fill();
  const lift = sitting ? 3 : 0;
  // 다리
  const PANTS = look.top === 'dress' ? SKIN_D : (look.pants || PANTS_DEF);
  if (!sitting) {
    const a = step ? 1 : 0, b = step ? 0 : 1;
    if (dir === 'left' || dir === 'right') { r(4 + a, 16, 2, 3, PANTS); r(6 + b, 16, 2, 3, PANTS); r(4 + a, 19, 2, 1, SHOE); r(6 + b, 19, 2, 1, SHOE); }
    else { r(4, 16 - a, 2, 3 + a, PANTS); r(6, 16 - b, 2, 3 + b, PANTS); r(4, 19 - a, 2, 1, SHOE); r(6, 19 - b, 2, 1, SHOE); }
  }
  const j0 = lift;
  // 몸통 + 팔
  const sh = look.shirt, top = look.top || 'shirt';
  r(3, 10 + j0, 6, 6, sh); r(3, 15 + j0, 6, 1, shade(sh, .82));
  if (top === 'dress') { r(3, 15 + j0, 6, sitting ? 2 : 3, sh); r(3, (sitting ? 16 : 17) + j0, 6, 1, shade(sh, .8)); }
  // 옷 종류별 무늬 (앞모습 위주)
  if (dir === 'down') {
    if (top === 'blazer') { r(5, 10 + j0, 2, 4, look.inner); r(4, 10 + j0, 1, 2, shade(sh, .75)); r(7, 10 + j0, 1, 2, shade(sh, .75)); }
    else if (top === 'hoodie') { r(4, 10 + j0, 4, 1, shade(sh, .78)); r(5, 11 + j0, 1, 2, '#f4f1ea'); r(6, 11 + j0, 1, 2, '#f4f1ea'); r(4, 13 + j0, 4, 2, shade(sh, .88)); }
    else if (top === 'knit') { r(3, 12 + j0, 6, 1, shade(sh, .85)); r(3, 14 + j0, 6, 1, shade(sh, .85)); r(5, 10 + j0, 2, 1, SKIN); }
    else if (top === 'vest') { r(5, 10 + j0, 2, 5, look.inner); r(4, 13 + j0, 1, 1, '#c9a25a'); }
    else if (top === 'tee') { r(5, 10 + j0, 2, 1, SKIN); r(4, 12 + j0, 4, 2, shade(sh, 1.18)); }
    else r(5, 10 + j0, 2, 1, SKIN);                        // 셔츠: 목/옷깃
  } else if (dir === 'up' && top === 'hoodie') r(3, 9 + j0, 6, 2, shade(sh, .78));
  const sleeve = top === 'tee' ? 2 : 4, arm = typing ? (Math.floor(typing) % 2) : 0;
  const armC = (i, j0a) => { r(i, 11 + j0a, 1, sleeve, top === 'vest' ? look.inner : sh); if (sleeve < 4) r(i, 11 + j0a + sleeve, 1, 4 - sleeve, SKIN); };
  const stand = !sitting && !step && !typing && dir === 'down' && pose !== 'none';
  if (stand) {   // 서 있을 때 포즈
    const ac = top === 'vest' ? look.inner : sh;
    if (pose === 'wave') { armC(2, j0); r(2, 15 + j0, 1, 1, SKIN); r(10, 8 + j0, 1, 4, ac); r(10, 7 + j0, 1, 1, SKIN); r(11, 6 + j0, 1, 1, SKIN); }
    else if (pose === 'hips') { r(1, 11 + j0, 1, 3, ac); r(10, 11 + j0, 1, 3, ac); r(2, 14 + j0, 1, 1, SKIN); r(9, 14 + j0, 1, 1, SKIN); }
    else if (pose === 'cross') { r(2, 11 + j0, 1, 2, ac); r(9, 11 + j0, 1, 2, ac); r(3, 12 + j0, 6, 2, shade(ac, .86)); r(3, 13 + j0, 1, 1, SKIN); r(8, 12 + j0, 1, 1, SKIN); }
    else if (pose === 'phone') { armC(2, j0); r(2, 15 + j0, 1, 1, SKIN); r(9, 9 + j0, 1, 4, ac); r(8, 7 + j0, 1, 2, SKIN); r(9, 6 + j0, 1, 3, '#2b2f3a'); }
    else if (pose === 'coffee') { r(2, 11 + j0, 1, 2, ac); r(3, 13 + j0, 1, 1, SKIN); r(3, 12 + j0, 2, 3, '#f4f1ea'); r(3, 12 + j0, 2, 1, '#7a4a2e'); armC(9, j0); r(9, 15 + j0, 1, 1, SKIN); }
  } else if (dir !== 'up') { armC(2, j0 + arm); armC(9, j0 + (1 - arm)); r(2, 15 + j0 + arm, 1, 1, SKIN); r(9, 15 + j0 + (1 - arm), 1, 1, SKIN); }
  else { armC(2, j0); armC(9, j0); }
  // 머리
  r(3, 3 + j0, 6, 7, SKIN); r(3, 9 + j0, 6, 1, SKIN_D);
  hair(r, look, dir, j0);
  if (dir === 'down') { r(4, 6 + j0, 1, 1, '#2b2230'); r(7, 6 + j0, 1, 1, '#2b2230'); r(3, 7 + j0, 1, 1, '#f2a7a0'); r(8, 7 + j0, 1, 1, '#f2a7a0'); }
  else if (dir === 'left') r(4, 6 + j0, 1, 1, '#2b2230');
  else if (dir === 'right') r(7, 6 + j0, 1, 1, '#2b2230');
}
function hair(r, look, dir, j) {
  const c = look.hc, d = shade(c, .8);
  r(3, 2 + j, 6, 2, c); r(2, 3 + j, 1, 3, c); r(9, 3 + j, 1, 3, c);           // 정수리·옆
  if (dir === 'up') r(3, 3 + j, 6, 6, c);                                       // 뒤통수
  else if (dir === 'down') r(3, 4 + j, 6, 1, c);                                // 앞머리
  else if (dir === 'left') r(6, 4 + j, 3, 4, c); else r(3, 4 + j, 3, 4, c);
  switch (look.hair) {
    case 'long': r(2, 6 + j, 1, 6, c); r(9, 6 + j, 1, 6, c); if (dir === 'up') r(3, 9 + j, 6, 3, d); break;
    case 'wavy': r(2, 6 + j, 1, 5, c); r(9, 6 + j, 1, 5, c); r(1, 9 + j, 1, 2, c); r(10, 9 + j, 1, 2, c); if (dir === 'up') r(3, 9 + j, 6, 2, d); break;
    case 'bob': r(2, 6 + j, 1, 3, c); r(9, 6 + j, 1, 3, c); if (dir === 'up') r(3, 9 + j, 6, 1, d); break;
    case 'wavybob': r(2, 6 + j, 1, 3, c); r(9, 6 + j, 1, 3, c); r(1, 7 + j, 1, 2, c); r(10, 7 + j, 1, 2, c); break;
    case 'bun': r(5, 0 + j, 2, 2, d); break;
    case 'pony': if (dir === 'up') r(5, 8 + j, 2, 4, d); else if (dir === 'left') r(9, 4 + j, 2, 5, d); else if (dir === 'right') r(1, 4 + j, 2, 5, d); else r(9, 3 + j, 1, 4, d); break;
    case 'short': default: break;
  }
}
function shade(hex, k) {
  const n = parseInt(hex.slice(1), 16), f = (v) => Math.max(0, Math.min(255, Math.round(v * k)));
  return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`;
}
// 목록·대화창용 도트 얼굴 (사진이 없을 때)
const pcache = new Map();
export function spritePortrait(agent, px = 96) {
  const day = new Date().getDay(), lk = agent.look ? (agent.id && agent.dept ? lookFor(agent, day) : agent.look) : agent.look;
  const key = agent.id + px + ':' + day; if (pcache.has(key)) return pcache.get(key);
  const cv = document.createElement('canvas'); cv.width = cv.height = px; const g = cv.getContext('2d');
  g.fillStyle = '#e9e6f4'; g.beginPath(); g.arc(px / 2, px / 2, px / 2, 0, 7); g.fill();
  g.imageSmoothingEnabled = false; g.save(); const k = px / (T * 1.05); g.scale(k, k);
  person(g, T * .52, T * 1.45, lk, 'down', 0, false, 0, lk.pose || 'none'); g.restore();
  const u = cv.toDataURL(); pcache.set(key, u); return u;
}

// ================== 가구 그리기 ==================
function drawObj(g, o, now) {
  const x = o.x * T, y = o.y * T, w = o.w * T, h = o.h * T, p = PX;
  const R = (dx, dy, ww, hh, c) => { g.fillStyle = c; g.fillRect(x + dx * p, y + dy * p, ww * p, hh * p); };
  switch (o.kind) {
    case 'desk': R(0, 3, 16, 9, C.deskEdge); R(0, 2, 16, 8, C.desk);
      // 위줄(사람이 위에 앉아 아래를 봄): 키보드가 위, 모니터 뒷면(검정)이 아래 / 아랫줄: 모니터 화면(파랑)이 위, 키보드가 아래
      if (o.face === 'down') { R(5, 2, 6, 2, '#d7dadf'); R(4, 5, 8, 5, C.monitor); R(7, 10, 2, 1, C.monitor); }
      else { R(4, 0, 8, 5, C.monitor); R(5, 1, 6, 3, C.screen); R(7, 5, 2, 1, C.monitor); R(5, 7, 6, 2, '#d7dadf'); }
      break;
    case 'chair': if (o.side) { R(o.side === 'right' ? 3 : 9, 3, 4, 10, C.chair); R(4, 8, 8, 5, C.chair); R(4, 8, 8, 1, C.chairHi); break; } if (o.back) { R(4, 1, 8, 6, C.chair); R(4, 1, 8, 2, C.chairHi); R(5, 7, 6, 6, C.chair); } else { R(5, 5, 6, 6, C.chair); R(4, 11, 8, 3, C.chair); R(4, 11, 8, 1, C.chairHi); } break;
    case 'bigdesk': R(0, 2, 48, 11, '#8c6644'); R(0, 2, 48, 9, '#a87a52'); R(18, 0, 12, 5, C.monitor); R(19, 1, 10, 3, C.screen); R(36, 4, 4, 3, '#f5f0e6'); break;
    case 'table': g.fillStyle = '#6d4d33'; g.fillRect(x + 4, y + 6, w - 8, h - 10); g.fillStyle = '#8a6444'; g.fillRect(x + 4, y + 4, w - 8, h - 12);
      g.fillStyle = 'rgba(255,255,255,.08)'; g.fillRect(x + 10, y + 10, w - 20, 4); break;
    case 'screen': R(0, 3, w / p, 12, '#2c3038'); R(1, 4, w / p - 2, 10, '#3d6ea8'); g.fillStyle = '#fff'; g.font = `bold ${Math.round(T * .42)}px sans-serif`; g.textAlign = 'center'; g.fillText(new Date().toLocaleDateString('ko-KR', { month: 'long', day: 'numeric', weekday: 'short' }), x + w / 2, y + 22); break;   // 회의실 화면 = 오늘 날짜
    case 'counter': R(0, 2, o.w * 16, 12, '#a7a9ae'); R(0, 2, o.w * 16, 3, '#e8e9ec'); break;
    case 'coffee': R(3, 0, 10, 12, '#40434c'); R(5, 3, 6, 3, '#c9cdd6'); R(6, 9, 4, 3, '#fff'); break;
    case 'fridge': case 'fridge2': R(2, -6, 12, 20, '#e9edf1'); R(2, -6, 12, 2, '#cfd5db'); R(11, -2, 1, 6, '#9aa3ad'); if (o.kind === 'fridge2') { R(4, -2, 8, 10, 'rgba(160,210,240,.6)'); R(5, 0, 2, 2, '#f4a'); R(8, 3, 2, 2, '#fd6'); } break;
    case 'cafetable': g.fillStyle = 'rgba(0,0,0,.15)'; g.beginPath(); g.ellipse(x + 16, y + 26, 11, 4, 0, 0, 7); g.fill(); g.fillStyle = '#7b5536'; g.beginPath(); g.arc(x + 16, y + 14, 11, 0, 7); g.fill(); g.fillStyle = '#946845'; g.beginPath(); g.arc(x + 16, y + 13, 9, 0, 7); g.fill(); R(6, 5, 3, 3, '#fff'); break;
    case 'sink': R(3, 4, 10, 6, '#cfd8de'); R(7, 2, 2, 3, '#9aa3ad'); break;
    case 'microwave': R(2, 0, 12, 8, '#3e424b'); R(3, 1, 8, 6, '#6f7681'); break;
    case 'water': R(4, -4, 8, 8, '#bfe3ff'); R(3, 4, 10, 10, '#e9edf1'); R(6, 8, 4, 2, '#5aa0e0'); break;
    case 'snack': R(2, -2, 12, 16, '#c6544b'); R(3, 0, 10, 9, 'rgba(255,255,255,.75)'); R(4, 1, 2, 2, '#fd6'); R(8, 1, 2, 2, '#6c6'); R(4, 5, 2, 2, '#f80'); break;
    case 'stall': R(0, -4, 15, 18, '#c9d6e3'); R(1, -3, 13, 16, '#dde7f0'); R(11, 4, 1, 3, '#7a8794'); break;
    case 'basin': R(2, 2, 12, 8, '#f4f6f8'); R(4, 4, 8, 4, '#c8d2da'); R(7, 0, 2, 3, '#9aa3ad'); R(3, -6, 10, 6, '#b5d7ea'); break;
    case 'reception': R(0, 1, 48, 13, '#3b4150'); R(0, 1, 48, 3, '#f2efe8'); R(20, 6, 8, 4, '#c9b07a'); break;
    case 'sofa_v': R(2, 0, 12, o.h * 16, C.sofaDark); R(4, 1, 10, o.h * 16 - 2, C.sofa); break;
    case 'sofa_h': R(0, 2, o.w * 16, 12, C.sofaDark); R(1, 5, o.w * 16 - 2, 8, C.sofa); break;
    case 'lowtable': g.fillStyle = '#a77a4f'; g.beginPath(); g.ellipse(x + 16, y + (o.h * T) / 2, 12, o.h * 9, 0, 0, 7); g.fill(); g.fillStyle = '#bb8c5f'; g.beginPath(); g.ellipse(x + 16, y + (o.h * T) / 2 - 2, 10, o.h * 7, 0, 0, 7); g.fill(); break;
    case 'tv': R(0, 0, 32, 10, '#22252b'); R(1, 1, 30, 8, `hsl(${(now / 60) % 360},45%,55%)`); break;
    case 'beanbag': g.fillStyle = shade(o.color, .8); g.beginPath(); g.ellipse(x + 16, y + 20, 12, 9, 0, 0, 7); g.fill(); g.fillStyle = o.color; g.beginPath(); g.ellipse(x + 16, y + 17, 10, 7, 0, 0, 7); g.fill(); break;
    case 'rug': g.fillStyle = o.color; g.fillRect(x + 4, y + 4, w - 8, h - 8); g.strokeStyle = o.persian ? '#c9a25a' : 'rgba(255,255,255,.35)'; g.lineWidth = 2; g.strokeRect(x + 8, y + 8, w - 16, h - 16);
      if (o.persian) { g.strokeStyle = 'rgba(240,220,170,.5)'; g.strokeRect(x + 13, y + 13, w - 26, h - 26); g.fillStyle = '#c9a25a'; g.beginPath(); g.ellipse(x + w / 2, y + h / 2, 10, 7, 0, 0, 7); g.fill(); } break;
    case 'shelf': R(0, -6, o.w * 16, 20, '#8b6a48'); ['#e57373', '#64b5f6', '#81c784', '#ffd54f', '#ba68c8', '#4db6ac'].forEach((c, i) => R(2 + i * (o.w * 16 - 4) / 6, -4 + (i % 2) * 8, (o.w * 16 - 4) / 6 - 1, 6, c)); break;
    case 'printer': R(2, 2, 12, 10, '#e6e8ec'); R(2, 2, 12, 3, '#c5c9d0'); R(4, 0, 8, 3, '#fff'); break;
    case 'whiteboard': R(0, -8, 32, 16, '#fbfbfb'); R(0, -8, 32, 1, '#9aa3ad'); R(3, -5, 12, 1, '#5aa0e0'); R(3, -2, 18, 1, '#e57373'); R(3, 1, 9, 1, '#81c784'); R(6, 8, 2, 6, '#9aa3ad'); R(24, 8, 2, 6, '#9aa3ad'); break;
    case 'logo': g.fillStyle = '#2f3a4f'; g.fillRect(x + 8, y + 2, w - 16, 18); g.fillStyle = '#f2efe8'; g.font = `bold 13px "Noto Sans KR", sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('비서실', x + w / 2, y + 12); break;
    case 'plant': R(5, 9, 6, 5, C.pot); R(4, 9, 8, 1, shade(C.pot, .8));
      g.fillStyle = C.plantDark; [[8, 3, 6], [4, 5, 4], [12, 5, 4]].forEach(([a, b, rr]) => { g.beginPath(); g.arc(x + a * p, y + b * p, rr * p, 0, 7); g.fill(); });
      g.fillStyle = C.plant; [[8, 2, 4], [5, 4, 3], [11, 4, 3]].forEach(([a, b, rr]) => { g.beginPath(); g.arc(x + a * p, y + b * p, rr * p, 0, 7); g.fill(); }); break;
    case 'pond': g.fillStyle = '#8fb8a0'; g.beginPath(); g.ellipse(x + w / 2, y + h / 2, w / 2 - 2, h / 2 - 2, 0, 0, 7); g.fill(); g.fillStyle = '#6fb7d8'; g.beginPath(); g.ellipse(x + w / 2, y + h / 2, w / 2 - 8, h / 2 - 7, 0, 0, 7); g.fill();
      g.fillStyle = '#f39c4a'; g.fillRect(x + w / 2 + Math.sin(now / 900) * 14, y + h / 2 - 2, 6, 3); break;
    case 'bench': R(0, 4, 32, 6, '#a77a4f'); R(2, 10, 2, 4, '#6d4d33'); R(28, 10, 2, 4, '#6d4d33'); break;
    case 'antiquedesk': R(0, 1, 48, 13, '#4a2c1a'); R(0, 1, 48, 10, '#6b3f24'); R(1, 2, 46, 1, '#c9a25a'); R(4, 4, 8, 5, '#2d4a2f'); R(30, 3, 6, 4, '#f3ead6'); R(40, 2, 3, 6, '#c9a25a'); R(41, 1, 1, 2, '#f6e7a8'); break;
    case 'boss':   // 사장님 의자(등받이 높은 가죽 의자). 앉아 있는 사람은 '나' 캐릭터로 따로 그림
      R(3, -10, 10, 14, '#5a1f1f'); R(4, -9, 8, 12, '#7a2a2a'); R(4, -9, 8, 1, '#c9a25a'); break;
    case 'bookcase': R(0, -10, o.w * 16, 24, '#4a2c1a'); for (let r = 0; r < 3; r++) { R(1, -9 + r * 7, o.w * 16 - 2, 1, '#2e1a0f'); for (let i = 0; i < o.w * 5; i++) R(2 + i * 3, -8 + r * 7, 2, 6, ['#8a2f2f', '#2f4a6b', '#c9a25a', '#3d5a3a', '#6b4a8a'][(i + r * 2) % 5]); } break;
    case 'globe': R(6, 10, 4, 4, '#4a2c1a'); R(7, 8, 2, 2, '#c9a25a'); g.fillStyle = '#4f86b8'; g.beginPath(); g.arc(x + 16, y + 9, 8, 0, 7); g.fill(); g.fillStyle = '#7cb36a'; g.fillRect(x + 12, y + 5, 5, 4); g.fillRect(x + 17, y + 10, 4, 3); break;
    case 'grandclock': R(3, -12, 10, 26, '#4a2c1a'); R(5, -10, 6, 6, '#f3ead6'); R(7, -8, 1, 3, '#2a2420'); R(7, -2, 2, 10, '#c9a25a'); g.fillStyle = '#c9a25a'; g.beginPath(); g.arc(x + 16 + Math.sin(now / 500) * 3, y + 16, 3, 0, 7); g.fill(); break;
    case 'armchair': R(2, 2, 12, 12, '#5a1f1f'); R(4, 4, 8, 8, '#7a2a2a'); R(o.face === 'left' ? 11 : 2, 0, 3, 14, '#4a1818'); break;
    case 'fern': R(5, 9, 6, 5, '#8a5a3a'); g.fillStyle = '#4f8a46'; for (let i = 0; i < 5; i++) { g.beginPath(); g.ellipse(x + 16 + (i - 2) * 5, y + 8, 3, 8, (i - 2) * .4, 0, 7); g.fill(); } break;
    case 'painting': R(1, 10, o.w * 16 - 2, 12, '#c9a25a'); R(2, 11, o.w * 16 - 4, 10, '#5d7f9e'); R(3, 16, o.w * 16 - 6, 5, '#7cb36a'); g.fillStyle = '#f3d36b'; g.beginPath(); g.arc(x + w - 14, y + 26, 4, 0, 7); g.fill(); break;
    case 'barista': person(g, x + 16, y + 26, { hair: 'bun', hc: '#3a2a20', shirt: '#2f2f35' }, 'down', 0, false, 0); R(4, 7, 8, 5, '#6b4a33'); break;
    case 'menu': R(2, -6, 12, 12, '#2f3a2f'); R(3, -5, 10, 10, '#3b4a3b'); for (let i = 0; i < 3; i++) R(4, -4 + i * 3, 8, 1, '#e9e4d8'); break;
    case 'stool': g.fillStyle = '#6d4d33'; g.fillRect(x + 15, y + 18, 2, 8); g.fillStyle = '#3b3f47'; g.beginPath(); g.ellipse(x + 16, y + 17, 7, 4, 0, 0, 7); g.fill(); break;
    case 'bigtv': R(0, -2, o.w * 16, 13, '#1d1f24'); R(1, -1, o.w * 16 - 2, 11, '#f4f6fa'); R(2, 0, o.w * 16 - 4, 2, '#3d6ea8');
      for (let i = 0; i < 4; i++) R(4 + i * 5, 9 - (2 + ((i * 7 + Math.floor(now / 1500)) % 5)), 3, 2 + ((i * 7 + Math.floor(now / 1500)) % 5), ['#5aa0e0', '#f2c14e', '#7cc48a', '#f0917a'][i]);
      R(o.w * 16 - 14, 4, 9, 1, '#9aa3ad'); R(o.w * 16 - 14, 6, 6, 1, '#9aa3ad'); R(o.w * 8 - 3, 11, 6, 2, '#1d1f24'); break;
    case 'cabinet': R(2, -2, 12, 16, '#9aa3ad'); R(3, -1, 10, 4, '#b8c0c8'); R(3, 4, 10, 4, '#b8c0c8'); R(3, 9, 10, 4, '#b8c0c8'); R(7, 0, 2, 1, '#5d6670'); R(7, 5, 2, 1, '#5d6670'); R(7, 10, 2, 1, '#5d6670'); break;
    case 'lamp': R(7, 4, 2, 9, '#5d5048'); R(5, 12, 6, 2, '#3d3530'); g.fillStyle = '#f6e3a8'; g.beginPath(); g.moveTo(x + 8, y + 2); g.lineTo(x + 24, y + 2); g.lineTo(x + 21, y - 8); g.lineTo(x + 11, y - 8); g.fill(); break;
    case 'vending': R(1, -10, 14, 24, o.tint || '#c6544b'); R(3, -8, 8, 16, 'rgba(255,255,255,.8)'); for (let r = 0; r < 4; r++) for (let c = 0; c < 3; c++) R(4 + c * 2.5, -7 + r * 4, 2, 2, ['#fd6', '#6c6', '#f80', '#5aa0e0'][(r + c) % 4]); R(12, -2, 2, 4, '#2a2a30'); break;
    case 'arcade': R(2, -10, 12, 24, '#3b2f6b'); R(3, -8, 10, 8, `hsl(${(now / 30) % 360},60%,55%)`); R(4, 2, 8, 3, '#222'); R(5, 2, 2, 2, '#f44'); R(9, 2, 2, 2, '#4cf'); break;
    case 'coatrack': R(7, -8, 2, 22, '#6d4d33'); R(4, 12, 8, 2, '#6d4d33'); R(3, -6, 4, 7, '#3d6ea8'); R(9, -5, 4, 6, '#c6544b'); break;
    case 'tree': g.fillStyle = 'rgba(30,60,30,.2)'; g.beginPath(); g.ellipse(x + 16, y + 28, 12, 4, 0, 0, 7); g.fill(); R(7, 6, 3, 8, '#7a5236');
      g.fillStyle = C.plantDark; g.beginPath(); g.arc(x + 16, y + 4, 14, 0, 7); g.fill(); g.fillStyle = C.plant; g.beginPath(); g.arc(x + 13, y, 10, 0, 7); g.fill(); g.beginPath(); g.arc(x + 21, y + 4, 8, 0, 7); g.fill(); break;
    case 'flowers': for (let i = 0; i < o.w * 4; i++) { const fx = x + 4 + i * 7, fy = y + 10 + (i % 2) * 8; g.fillStyle = '#4f8a46'; g.fillRect(fx + 1, fy + 2, 2, 6); g.fillStyle = ['#f08ab4', '#f2c14e', '#e57373', '#ba68c8'][i % 4]; g.beginPath(); g.arc(fx + 2, fy, 3, 0, 7); g.fill(); } break;
  }
}

// ================== 바닥·벽(정적 레이어) ==================
function paintStatic(g) {
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const t = floor[y][x], pal = { hall: C.hall, carpetPurple: C.carpetPurple, carpetGray: C.carpetGray, wood: C.wood, cafe: C.cafe, tile: C.tile, lobby: C.lobby, meeting: C.meeting, chief: C.chief, garden: C.garden, antique: C.antique }[t] || C.hall;
    g.fillStyle = pal[(x + y) % 2]; g.fillRect(x * T, y * T, T, T);
    if (t === 'hall' || t === 'lobby') { g.fillStyle = C.hallLine; g.fillRect(x * T, y * T, T, 1); g.fillRect(x * T, y * T, 1, T); }
    if (t === 'antique') { g.fillStyle = 'rgba(30,15,5,.25)'; g.fillRect(x * T, y * T + 15, T, 1); g.fillRect(x * T + ((y % 2) ? 8 : 24), y * T, 1, T); }
    if (t === 'cafe' || t === 'wood') { g.fillStyle = 'rgba(90,50,20,.12)'; g.fillRect(x * T, y * T + (x % 2 ? 10 : 22), T, 1); }
    if (t === 'garden' && (x * 7 + y * 3) % 5 === 0) { g.fillStyle = '#86c278'; g.fillRect(x * T + 8, y * T + 12, 3, 6); g.fillRect(x * T + 20, y * T + 6, 3, 5); }
  }
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const k = wall[y][x]; if (!k) continue;
    const below = y + 1 < H && !wall[y + 1][x];
    if (k === 2) { g.fillStyle = C.glass; g.fillRect(x * T, y * T + 8, T, T - 8); g.fillStyle = C.glassFrame; g.fillRect(x * T, y * T + 6, T, 4); g.fillRect(x * T, y * T + T - 3, T, 3); continue; }
    g.fillStyle = C.wallCap; g.fillRect(x * T, y * T, T, T);
    if (below) { g.fillStyle = C.wallFace; g.fillRect(x * T, y * T + 10, T, T - 10); g.fillStyle = C.wallFaceLo; g.fillRect(x * T, y * T + T - 4, T, 4); }
  }
  // 위쪽 바깥벽 창문
  for (let x = 2; x < W - 2; x += 3) { if (wall[0][x] === 1) { g.fillStyle = '#bfe0f4'; g.fillRect(x * T + 4, 12, T * 2 - 8, 14); g.fillStyle = '#fff'; g.fillRect(x * T + T - 1, 12, 2, 14); } }
  // 정문 유리문
  for (const x of FRONT_DOOR) { g.fillStyle = 'rgba(170,215,240,.7)'; g.fillRect(x * T, (H - 1) * T + 4, T, T - 8); g.fillStyle = C.glassFrame; g.fillRect(x * T, (H - 1) * T + 2, T, 3); }
  // 방 이름
  const label = (t, x, y) => { g.font = 'bold 12px "Noto Sans KR", sans-serif'; const tw = g.measureText(t).width + 14; g.fillStyle = 'rgba(40,36,52,.55)'; g.beginPath(); g.roundRect(x * T - tw / 2, y * T - 10, tw, 20, 10); g.fill(); g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, x * T, y * T); };
  label('사장실', 3.5, 6.55); label('비서실장실', 10.5, 6.55); label('카페', 18.5, 6.55); label('대회의실', 28, 8.5); label('탕비실', 36.5, 8.5);
  label('자료실', 35.5, 16.5); label('회의실 1', 2.5, 21.6); label('회의실 2', 8.5, 21.75); label('회의실 3', 6, 26.7); label('휴게실', 34.5, 26.6); label('정원', 6, 15.6);
  label('비서실', 16.5, 15.6); label('업무팀', 22.5, 15.6); label('복지팀 · 개인팀', 28.5, 15.6); label('총무팀', 16.5, 24.6); label('개발팀', 22.5, 24.6);
}

// ================== 오피스 생성 ==================
export function createOffice(host, { agents, profileOf, statusOf, moodOf, placeOf, badgeOf, onClick, onEmpty, onBoss, onInteract, dialogOpen = () => false, meName = () => '사장님' }) {
  host.innerHTML = '';
  const cv = document.createElement('canvas'); cv.className = 'office-canvas'; cv.setAttribute('role', 'img'); cv.setAttribute('aria-label', '비서실 사무실 지도');
  host.appendChild(cv);
  const mini = document.createElement('canvas'); mini.className = 'office-mini'; host.appendChild(mini);
  const g = cv.getContext('2d');
  const bg = document.createElement('canvas'); bg.width = W * T; bg.height = H * T; paintStatic(bg.getContext('2d'));
  let dpr = 1, cw = 0, ch = 0, zoom = 1, camX = 20 * T, camY = 14 * T, camTarget = null;

  function layout() {
    dpr = Math.min(2, window.devicePixelRatio || 1); cw = host.clientWidth; ch = host.clientHeight;
    cv.width = Math.round(cw * dpr); cv.height = Math.round(ch * dpr); cv.style.width = cw + 'px'; cv.style.height = ch + 'px';
    if (!layout.done) { zoom = Math.max(0.6, Math.min(1.3, cw / (15 * T))); layout.done = true; }
    clampCam();
    mini.width = W * 4; mini.height = H * 4; drawMini();
  }
  function clampCam() {
    const vw = cw / zoom, vh = ch / zoom;
    camX = vw >= W * T ? W * T / 2 : Math.max(vw / 2, Math.min(W * T - vw / 2, camX));
    camY = vh >= H * T ? H * T / 2 : Math.max(vh / 2, Math.min(H * T - vh / 2, camY));
  }
  const toScreen = (wx, wy) => [(wx - camX) * zoom + cw / 2, (wy - camY) * zoom + ch / 2];
  const toWorld = (sx, sy) => [(sx - cw / 2) / zoom + camX, (sy - ch / 2) / zoom + camY];

  // ---------- 직원 ----------
  const actors = agents.map((a, i) => {
    const seat = SEATS[a.id] || [20, 18, 'down'];
    return { a, i, seat, x: seat[0], y: seat[1], dir: seat[2], path: [], goal: null, mode: 'sit', until: 0, spot: null,
      icon: null, bubble: null, bubbleUntil: 0, badge: 0, mood: 'idle', hit: null, scene: null, lastPlan: 0 };
  });
  const byId = (id) => actors.find((x) => x.a.id === id);
  const taken = new Map();       // "x,y" → 직원 id (자리 예약)
  let selected = null, scene = null;

  // ---------- 나(사장님): WASD·방향키·화면 방향키로 이동, 가까운 직원·기기와 상호작용 ----------
  const me = { x: 3, y: 2, tx: 3, ty: 2, dir: 'down', moving: false, item: null, itemUntil: 0, bubble: null, bubbleUntil: 0, hit: null, hx: 0, hy: 0 };
  const held = [];               // 누르고 있는 방향 (마지막에 누른 쪽 우선)
  let target = null, follow = false, locked = false;
  const tileBubbles = [];        // 기기 위 말풍선 { x, y, text, until }
  const floats = [];             // 직원 머리 위 숫자 (+0.5 올라감 / -0.5 떨어짐) { id, text, up, t0 }
  const canStand = (x, y) => (x === 3 && y === 2) || walkable(x, y);
  function stepMe(dt) {
    // 대화창이 닫혔는데 잠금만 남은 경우(대화가 다른 길로 끝남) 스스로 풀어서 사장님이 계속 움직일 수 있게 함
    if (locked && !dialogOpen()) { locked = false; updatePad(); }
    if (locked) { held.length = 0; }
    const sp = 4.6 * dt / 1000;
    if (me.x === me.tx && me.y === me.ty) {
      const d = held[held.length - 1];
      if (!d) { me.moving = false; return; }
      me.dir = d; const [dx, dy] = DIRV[d], nx = me.tx + dx, ny = me.ty + dy;
      if (!canStand(nx, ny)) { me.moving = false; return; }
      me.tx = nx; me.ty = ny; me.moving = true; follow = true;
    }
    const dx = me.tx - me.x, dy = me.ty - me.y, d = Math.hypot(dx, dy);
    if (d <= sp) { me.x = me.tx; me.y = me.ty; } else { me.x += dx / d * sp; me.y += dy / d * sp; }
  }
  function findTarget() {
    let best = null, bd = 1e9;
    for (const ac of actors) { const d = Math.hypot(ac.x - me.x, ac.y - me.y); if (d < 2.2 && d < bd) { bd = d; best = { type: 'staff', id: ac.a.id }; } }
    for (const dv of DEVICES) { const d = Math.hypot(dv.x - me.x, dv.y - me.y) + 0.2; if (d - 0.2 <= (dv.range || 1.6) && d < bd) { bd = d; best = { type: 'device', ...dv }; } }
    return best;
  }
  const sameTarget = (a, b) => (a && b ? a.type === b.type && (a.id || a.kind + a.x + ',' + a.y) === (b.id || b.kind + b.x + ',' + b.y) : a === b);
  function interact() {
    const t = target; if (!t || locked) return;
    held.length = 0;
    if (t.type === 'staff') {
      const ac = byId(t.id);
      if (ac) { const dx = me.x - ac.x, dy = me.y - ac.y; ac.dir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up');
        me.dir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'left' : 'right') : (dy > 0 ? 'up' : 'down'); }
    }
    onInteract?.(t);
  }

  function goTo(ac, tile, dir, onArrive) {
    const from = [Math.round(ac.x), Math.round(ac.y)];
    if (from[0] === tile[0] && from[1] === tile[1]) { ac.path = []; ac.dir = dir || ac.dir; onArrive?.(); return true; }
    const path = bfs(from, tile); if (!path) return false;
    ac.path = path; ac.goal = { tile, dir, onArrive }; return true;
  }
  function release(ac) { for (const [k, v] of taken) if (v === ac.a.id) taken.delete(k); }
  function reserve(ac, t) { release(ac); taken.set(K(t[0], t[1]), ac.a.id); }
  // 회의실 모임: 누가 이미 모여 있으면 70% 합류, 아니면 30%로 빈 회의실에서 새 모임 시작
  function huddleSpot() {
    const occ = ROOMS.map((r) => r.spots.filter((s) => taken.has(K(s[0], s[1]))).length);
    const joinable = ROOMS.map((_, i) => i).filter((i) => occ[i] > 0 && occ[i] < ROOMS[i].cap);
    let ri = -1;
    if (joinable.length && Math.random() < 0.7) ri = pick(joinable);
    else if (Math.random() < 0.3) { const empty = ROOMS.map((_, i) => i).filter((i) => occ[i] === 0); if (empty.length) ri = pick(empty); }
    if (ri < 0) return null;
    const free = ROOMS[ri].spots.filter((s) => !taken.has(K(s[0], s[1]))); if (!free.length) return null;
    const s = pick(free); const b = [s[0], s[1], s[2], pick(HUDDLE_ICONS), 1]; b.huddle = true; return b;
  }

  // 상황판: 상태에 맞는 장소로
  function plan(ac, now, force = false) {
    if (scene || ac.scene) return;
    if (!force && now - ac.lastPlan < 5000) return;
    ac.lastPlan = now; ac.mood = moodOf(ac.a.id); ac.badge = badgeOf(ac.a.id);
    let place = placeOf(ac.a.id);
    const atGoal = (t) => !ac.path.length && Math.round(ac.x) === t[0] && Math.round(ac.y) === t[1];
    // 한가한 직원도 대부분 자리에서 일함: 자리 2~5분 → 가끔 휴식 20~40초
    if (place === 'break') {
      if (ac.mode === 'break') {
        if (!ac.until) ac.until = now + (ac.huddle ? rand(45000, 100000) : rand(15000, 35000));
        if (now < ac.until) return;
        ac.until = 0; ac.breakTrip = false; ac.sitBreak = false; ac.huddle = false; ac.deskUntil = now + rand(50000, 140000); place = 'desk';
      } else if (ac.breakTrip) return;                                   // 휴식 장소로 가는 중
      else if (now < (ac.deskUntil ??= now + rand(8000, 90000))) place = 'desk';
      else {
        const b = huddleSpot() || (() => { const free = BREAK.filter((x) => !taken.has(K(x[0], x[1]))); return pick(free.length ? free : BREAK); })();
        ac.huddle = !!b.huddle; reserve(ac, b);
        ac.mode = 'walk'; ac.icon = null; ac.breakTrip = true; ac.until = 0;
        ac.sitBreak = false;
        if (!goTo(ac, b, b[2], () => { ac.mode = 'break'; ac.icon = b[3]; ac.sitBreak = !!b[4]; })) { ac.mode = 'break'; ac.sitBreak = !!b[4]; }
        return;
      }
    } else ac.breakTrip = false;
    const target = place === 'meeting' ? MEET[ac.i % MEET.length] : place === 'entrance' ? ENTRANCE : ac.seat;
    if (atGoal(target)) { ac.mode = place === 'entrance' ? 'stand' : 'sit'; ac.dir = target[2]; ac.icon = null; return; }
    if (ac.goal && ac.goal.tile === target && ac.path.length) return;
    reserve(ac, target); ac.mode = 'walk'; ac.icon = null;
    goTo(ac, target, target[2], () => { ac.mode = place === 'entrance' ? 'stand' : 'sit'; });
  }
  function step(ac, dt) {
    if (!ac.path.length || selected === ac.a.id) return;
    const sp = 3.4 * dt / 1000, [tx, ty] = ac.path[0], dx = tx - ac.x, dy = ty - ac.y, d = Math.hypot(dx, dy);
    ac.dir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up');
    if (d <= sp) { ac.x = tx; ac.y = ty; ac.path.shift(); if (!ac.path.length && ac.goal) { const gl = ac.goal; ac.goal = null; if (gl.dir) ac.dir = gl.dir; gl.onArrive?.(); } }
    else { ac.x += dx / d * sp; ac.y += dy / d * sp; }
  }

  // ---------- 그리기 ----------
  function draw(now) {
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.imageSmoothingEnabled = false;
    g.fillStyle = '#2a2833'; g.fillRect(0, 0, cw, ch);
    g.setTransform(dpr * zoom, 0, 0, dpr * zoom, dpr * (cw / 2 - camX * zoom), dpr * (ch / 2 - camY * zoom));
    g.drawImage(bg, 0, 0);
    // 러그 먼저, 나머지는 아래쪽(y)이 클수록 앞
    const list = [];
    for (const o of objs) if (o.kind === 'rug') drawObj(g, o, now); else list.push({ z: (o.y + o.h) * T - (o.kind === 'chair' && !o.back ? 6 : 0), f: () => drawObj(g, o, now) });
    for (const ac of actors) {
      const sit = (ac.mode === 'sit' || (ac.mode === 'break' && ac.sitBreak)) && !ac.path.length;
      const fx = (ac.x + 0.5) * T, fy = (ac.y + 1) * T - (sit ? 2 : 0);
      list.push({ z: fy + (sit && ac.dir === 'down' ? -4 : 2), f: () => {
        const walking = ac.path.length > 0 && selected !== ac.a.id;
        const day = new Date().getDay(); if (ac.lookDay !== day) { ac.look = lookFor(ac.a, day); ac.lookDay = day; }
        person(g, fx, fy, ac.look, ac.dir, walking ? Math.floor(now / 160) % 2 : 0, sit, sit ? now / 180 + ac.i : 0, walking || sit ? 'none' : ac.look.pose);
        ac.hx = fx; ac.hy = fy - 22 * PX;
      } });
    }
    {
      const sit = me.x === 3 && me.y === 2 && !me.moving, fx = (me.x + 0.5) * T, fy = (me.y + 1) * T - (sit ? 2 : 0);
      list.push({ z: fy + (sit ? 6 : 2), f: () => {
        person(g, fx, fy, BOSS_LOOK, sit ? 'down' : me.dir, me.moving ? Math.floor(now / 140) % 2 : 0, sit, 0);
        if (sit) { g.fillStyle = '#c9a25a'; g.fillRect(fx - 2, fy - 14, 4, 3); }
        me.hx = fx; me.hy = fy - 22 * PX;
      } });
    }
    list.sort((p, q) => p.z - q.z).forEach((it) => it.f());
    // 이름표·상태·말풍선 (화면 좌표로)
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    for (const ac of actors) overlay(ac, now);
    overlayMe(now);
    drawFloats(now);
    if (camTarget) { camX += (camTarget[0] - camX) * 0.12; camY += (camTarget[1] - camY) * 0.12; clampCam(); if (Math.hypot(camTarget[0] - camX, camTarget[1] - camY) < 2) camTarget = null; }
  }
  const MOODC = { urgent: '#e5534b', busy: '#f0a030', idle: '#3fbf6f' };
  function overlay(ac, now) {
    const [sx, sy] = toScreen(ac.hx, ac.hy); if (sx < -60 || sy < -60 || sx > cw + 60 || sy > ch + 60) { ac.hit = null; return; }
    const name = profileOf(ac.a).name, sel = selected === ac.a.id;
    g.font = '600 11px "Noto Sans KR", sans-serif';
    const nw = g.measureText(name).width + 22, ny = sy - 18;
    g.fillStyle = sel ? '#3563d9' : 'rgba(78,62,150,.92)'; g.beginPath(); g.roundRect(sx - nw / 2, ny, nw, 17, 8.5); g.fill();
    g.fillStyle = MOODC[ac.mood]; g.beginPath(); g.arc(sx - nw / 2 + 8, ny + 8.5, 3.5, 0, 7); g.fill();
    g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(name, sx + 5, ny + 9);
    // 상단: 말풍선 > 업무 배지 > 휴식 아이콘
    const fl = Math.sin(now / 420 + ac.i) * 1.5;
    if (ac.bubble && now < ac.bubbleUntil) {
      g.font = '500 12px "Noto Sans KR", sans-serif';
      let t = ac.bubble; while (g.measureText(t).width > 190 && t.length > 4) t = t.slice(0, -2); if (t !== ac.bubble) t += '…';
      const bw = g.measureText(t).width + 16, bx = Math.max(4, Math.min(cw - bw - 4, sx - bw / 2)), by = ny - 30 + fl;
      g.fillStyle = '#fff'; g.beginPath(); g.roundRect(bx, by, bw, 22, 10); g.fill(); g.beginPath(); g.moveTo(sx - 5, by + 22); g.lineTo(sx + 5, by + 22); g.lineTo(sx, by + 28); g.fill();
      g.strokeStyle = 'rgba(0,0,0,.12)'; g.lineWidth = 1; g.beginPath(); g.roundRect(bx, by, bw, 22, 10); g.stroke();
      g.fillStyle = '#2b2830'; g.fillText(t, bx + bw / 2, by + 11.5);
    } else if (ac.badge && ac.mood !== 'idle') {
      const t = `${ac.a.emoji} ${ac.badge > 99 ? '99+' : ac.badge}`; g.font = '600 11px "Noto Sans KR", sans-serif';
      const bw = g.measureText(t).width + 14, by = ny - 24 + fl;
      g.fillStyle = ac.mood === 'urgent' ? '#e5534b' : '#fff'; g.beginPath(); g.roundRect(sx - bw / 2, by, bw, 19, 9.5); g.fill();
      g.fillStyle = ac.mood === 'urgent' ? '#fff' : '#2b2830'; g.fillText(t, sx, by + 10);
    } else if (ac.icon) {
      g.font = '15px sans-serif'; g.fillText(ac.icon, sx, ny - 14 + fl);
    }
    const s = zoom;
    ac.hit = { x: sx - Math.max(nw / 2, 14 * s), y: ny - 6, w: Math.max(nw, 28 * s), h: (ac.hy ? (toScreen(0, ac.hy + 22 * PX)[1] - ny) : 40) + 6 };
  }
  function bubbleAt(sx, sy, text) {
    g.font = '500 12px "Noto Sans KR", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    let t = text; while (g.measureText(t).width > 200 && t.length > 4) t = t.slice(0, -2); if (t !== text) t += '…';
    const bw = g.measureText(t).width + 16, bx = Math.max(4, Math.min(cw - bw - 4, sx - bw / 2)), by = sy - 28;
    g.fillStyle = '#fff'; g.beginPath(); g.roundRect(bx, by, bw, 22, 10); g.fill(); g.beginPath(); g.moveTo(sx - 5, by + 22); g.lineTo(sx + 5, by + 22); g.lineTo(sx, by + 28); g.fill();
    g.strokeStyle = 'rgba(0,0,0,.12)'; g.lineWidth = 1; g.beginPath(); g.roundRect(bx, by, bw, 22, 10); g.stroke();
    g.fillStyle = '#2b2830'; g.fillText(t, bx + bw / 2, by + 11.5);
  }
  function drawFloats(now) {
    for (let i = floats.length - 1; i >= 0; i--) {
      const f = floats[i], p = (now - f.t0) / 1800, ac = byId(f.id);
      if (p >= 1 || !ac?.hx) { if (p >= 1) floats.splice(i, 1); continue; }
      const [sx, sy] = toScreen(ac.hx, ac.hy), e = 1 - (1 - p) ** 2;
      const y = f.up ? sy - 46 - e * 34 : sy - 46 + e * 30;
      g.globalAlpha = p < 0.7 ? 1 : 1 - (p - 0.7) / 0.3;
      g.font = '800 16px "Noto Sans KR", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.lineWidth = 4; g.strokeStyle = 'rgba(0,0,0,.55)'; g.strokeText(f.text, sx, y);
      g.fillStyle = f.up ? '#ff5a7a' : '#8fa6c8'; g.fillText(f.text, sx, y);
      g.globalAlpha = 1;
    }
  }
  function overlayMe(now) {
    const [sx, sy] = toScreen(me.hx, me.hy), name = meName();
    g.font = '700 11px "Noto Sans KR", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    const nw = g.measureText(name).width + 16, ny = sy - 18;
    g.fillStyle = 'rgba(120,60,20,.92)'; g.beginPath(); g.roundRect(sx - nw / 2, ny, nw, 17, 8.5); g.fill();
    g.fillStyle = '#fff3d6'; g.fillText(name, sx, ny + 9);
    if (me.item) { g.font = '16px sans-serif'; g.fillText(me.item, sx + 14 * zoom, sy + 26 * zoom); }
    if (me.bubble) bubbleAt(sx, ny - 2, me.bubble);
    me.hit = { x: sx - Math.max(nw / 2, 14 * zoom), y: ny - 6, w: Math.max(nw, 28 * zoom), h: (toScreen(0, me.hy + 22 * PX)[1] - ny) + 6 };
    for (const b of tileBubbles) { const [bx, by] = toScreen((b.x + 0.5) * T, b.y * T - 10); bubbleAt(bx, by, b.text); }
    // 상호작용 대상 표시 (키보드: E)
    if (target && !locked) {
      let tx, ty, label;
      if (target.type === 'staff') { const ac = byId(target.id); if (!ac) return; [tx, ty] = toScreen(ac.hx, ac.hy); ty -= 44; label = '💬 대화'; }
      else { [tx, ty] = toScreen((target.x + 0.5) * T, target.y * T - 6); label = `${target.icon} ${target.label}`; }
      if (!coarse) label += '  [E]';
      g.font = '700 11px "Noto Sans KR", sans-serif';
      const w = g.measureText(label).width + 16, y = ty - 22 + Math.sin(now / 260) * 1.5;
      g.fillStyle = 'rgba(53,99,217,.95)'; g.beginPath(); g.roundRect(tx - w / 2, y, w, 19, 9.5); g.fill();
      g.fillStyle = '#fff'; g.fillText(label, tx, y + 10);
    }
  }
  function drawMini() {
    const m = mini.getContext('2d'); m.imageSmoothingEnabled = false; m.drawImage(bg, 0, 0, mini.width, mini.height);
  }
  function drawMiniView() {
    const m = mini.getContext('2d'); drawMini();
    const [x0, y0] = toWorld(0, 0), [x1, y1] = toWorld(cw, ch), k = mini.width / (W * T);
    m.strokeStyle = '#fff'; m.lineWidth = 2; m.strokeRect(x0 * k, y0 * k, (x1 - x0) * k, (y1 - y0) * k);
    for (const ac of actors) { m.fillStyle = MOODC[ac.mood]; m.fillRect((ac.x + 0.3) * T * k, (ac.y + 0.3) * T * k, 4, 4); }
    m.fillStyle = '#ffd24a'; m.strokeStyle = '#7a3c14'; m.lineWidth = 1; m.fillRect((me.x + 0.2) * T * k, (me.y + 0.2) * T * k, 6, 6); m.strokeRect((me.x + 0.2) * T * k, (me.y + 0.2) * T * k, 6, 6);
  }

  // ---------- 루프 ----------
  let last = performance.now(), raf = 0, miniT = 0;
  function frame(now) {
    // 프레임이 드물게 와도(백그라운드·저사양) 실제 경과 시간만큼 걷도록 60ms 단위로 나눠 진행
    const dt = Math.min(1500, now - last); last = now;
    for (const ac of actors) {
      plan(ac, now);
      for (let rem = dt; rem > 0; rem -= 60) step(ac, Math.min(60, rem));
      if (ac.bubble && now > ac.bubbleUntil) ac.bubble = null;
    }
    for (let rem = dt; rem > 0; rem -= 60) stepMe(Math.min(60, rem));
    if (follow && me.moving && !drag) camTarget = [(me.x + 0.5) * T, (me.y + 0.5) * T];
    if (!me.moving) follow = false;
    const t = findTarget(); if (!sameTarget(t, target)) { target = t; updatePad(); }
    if (me.bubble && now > me.bubbleUntil) me.bubble = null;
    if (me.item && now > me.itemUntil) me.item = null;
    for (let i = tileBubbles.length - 1; i >= 0; i--) if (now > tileBubbles[i].until) tileBubbles.splice(i, 1);
    draw(now);
    if (now - miniT > 500) { drawMiniView(); miniT = now; }
    raf = requestAnimationFrame(frame);
  }

  // ---------- 입력: 끌어서 이동 · 확대 · 탭 ----------
  const pts = new Map(); let drag = null, pinch = null;
  cv.style.touchAction = 'none';
  cv.addEventListener('pointerdown', (e) => { try { cv.setPointerCapture(e.pointerId); } catch { /* 캡처 불가 환경 */ } pts.set(e.pointerId, [e.clientX, e.clientY]);
    if (pts.size === 1) drag = { x: e.clientX, y: e.clientY, cx: camX, cy: camY, moved: false };
    if (pts.size === 2) { const [a, b] = [...pts.values()]; pinch = { d: Math.hypot(a[0] - b[0], a[1] - b[1]), z: zoom }; drag = null; } });
  cv.addEventListener('pointermove', (e) => { if (!pts.has(e.pointerId)) return; pts.set(e.pointerId, [e.clientX, e.clientY]);
    if (pinch && pts.size === 2) { const [a, b] = [...pts.values()]; zoom = Math.max(0.45, Math.min(2, pinch.z * Math.hypot(a[0] - b[0], a[1] - b[1]) / pinch.d)); clampCam(); return; }
    if (drag) { const dx = e.clientX - drag.x, dy = e.clientY - drag.y; if (Math.abs(dx) + Math.abs(dy) > 6) drag.moved = true;
      if (drag.moved) { camTarget = null; camX = drag.cx - dx / zoom; camY = drag.cy - dy / zoom; clampCam(); } } });
  const end = (e) => { pts.delete(e.pointerId); if (pts.size < 2) pinch = null;
    if (drag && !drag.moved && e.type === 'pointerup') { const r = cv.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
      const hit = [...actors].reverse().find((ac) => ac.hit && x >= ac.hit.x && x <= ac.hit.x + ac.hit.w && y >= ac.hit.y && y <= ac.hit.y + ac.hit.h);
      // 나(사장님)를 탭하면 내 정보
      const boss = !hit && me.hit && x >= me.hit.x && x <= me.hit.x + me.hit.w && y >= me.hit.y && y <= me.hit.y + me.hit.h;
      if (hit) onClick(hit.a.id); else if (boss && onBoss) onBoss(); else onEmpty?.(); }   // 직원이 아닌 곳을 탭하면 대화창 닫기
    if (!pts.size) drag = null; };
  cv.addEventListener('pointerup', end); cv.addEventListener('pointercancel', end);
  cv.addEventListener('wheel', (e) => { e.preventDefault(); zoom = Math.max(0.45, Math.min(2, zoom * (e.deltaY > 0 ? 0.9 : 1.1))); clampCam(); }, { passive: false });
  mini.addEventListener('click', (e) => { const r = mini.getBoundingClientRect(); camTarget = [(e.clientX - r.left) / r.width * W * T, (e.clientY - r.top) / r.height * H * T]; });

  const coarse = matchMedia('(hover: none), (pointer: coarse)').matches;
  const pad = document.createElement('div'); pad.className = 'office-pad' + (coarse ? '' : ' fine');
  pad.innerHTML = coarse ? `<button data-d="up" aria-label="위">▲</button><button data-d="left" aria-label="왼쪽">◀</button>
    <button class="act" data-act aria-label="상호작용" disabled>·</button><button data-d="right" aria-label="오른쪽">▶</button><button data-d="down" aria-label="아래">▼</button>`
    : `<div class="keyhint">WASD·방향키 이동 · E 대화/사용</div><button class="act" data-act disabled>·</button>`;
  host.appendChild(pad);
  const actBtn = pad.querySelector('[data-act]');
  function updatePad() {
    actBtn.disabled = !target;
    actBtn.textContent = !target ? (coarse ? '·' : '가까이 가면 대화·사용') : target.type === 'staff' ? `💬 ${profileOf(byId(target.id).a).name}` : `${target.icon} ${target.label}`;
  }
  pad.querySelectorAll('[data-d]').forEach((b) => {
    const d = b.dataset.d, on = (e) => { e.preventDefault(); if (!held.includes(d)) held.push(d); b.classList.add('on'); },
      off = () => { const i = held.indexOf(d); if (i >= 0) held.splice(i, 1); b.classList.remove('on'); };
    b.addEventListener('pointerdown', (e) => { try { b.setPointerCapture(e.pointerId); } catch { /* 무시 */ } on(e); });
    b.addEventListener('pointerup', off); b.addEventListener('pointercancel', off); b.addEventListener('lostpointercapture', off);
    b.addEventListener('contextmenu', (e) => e.preventDefault());
  });
  actBtn.addEventListener('click', (e) => { e.preventDefault(); interact(); });
  updatePad();

  new ResizeObserver(layout).observe(host); layout();
  raf = requestAnimationFrame(frame);
  document.addEventListener('visibilitychange', () => { if (document.hidden) cancelAnimationFrame(raf); else { last = performance.now(); raf = requestAnimationFrame(frame); } });
  actors.forEach((ac) => plan(ac, performance.now(), true));

  // ---------- 장면: 아침 브리핑 / 알림 ----------
  const arrive = (list, ms) => new Promise((res) => { const t0 = performance.now(); const chk = () => (list.every((ac) => !ac.path.length) || performance.now() - t0 > ms ? res() : setTimeout(chk, 200)); chk(); });
  return {
    // 나(사장님)
    hold(dir, on) { const i = held.indexOf(dir); if (on && i < 0) held.push(dir); if (!on && i >= 0) held.splice(i, 1); },
    interact,
    lock(on) { locked = !!on; held.length = 0; if (on) { actBtn.disabled = true; } else updatePad(); },
    meSay(text, ms = 3000) { me.bubble = text; me.bubbleUntil = performance.now() + ms; },
    setItem(icon, ms = 60000) { me.item = icon; me.itemUntil = performance.now() + ms; },
    // 호감도 변화 표시: up이면 위로 떠오르고, 아니면 아래로 떨어짐
    floatText(id, text, up = true) { floats.push({ id, text, up, t0: performance.now() }); },
    sayTile(x, y, text, ms = 3000) { tileBubbles.push({ x, y, text, until: performance.now() + ms }); },
    focusMe() { camTarget = [(me.x + 0.5) * T, (me.y + 0.5) * T]; },
    // 직원을 회의실(room)이나 카페(cafe)로 부름 → 90초 뒤 자리로
    callTo(id, where) {
      const ac = byId(id); if (!ac) return false;
      const spots = (where === 'cafe' ? CAFE_SPOTS : ROOMS.flatMap((r) => r.spots)).filter((s) => !taken.has(K(s[0], s[1])));
      if (!spots.length) return false;
      spots.sort((a, b) => Math.hypot(a[0] - me.x, a[1] - me.y) - Math.hypot(b[0] - me.x, b[1] - me.y));
      const s = spots[0];
      ac.scene = 'called'; ac.huddle = where === 'room'; reserve(ac, s); ac.mode = 'walk'; ac.icon = null;
      goTo(ac, s, s[2], () => { ac.mode = 'break'; ac.sitBreak = true; ac.icon = where === 'cafe' ? '☕' : '📊'; });
      setTimeout(() => { ac.scene = null; ac.huddle = false; ac.icon = null; ac.until = 0; ac.breakTrip = false; ac.mode = 'sit'; plan(ac, performance.now(), true); }, 90000);
      return true;
    },
    say(id, text, ms = 3500) { const ac = byId(id); if (ac) { ac.bubble = text; ac.bubbleUntil = performance.now() + ms; } },
    setBadge(id, n) { const ac = byId(id); if (ac) ac.badge = n; },
    select(id) { selected = id; if (id) this.focus(id); },
    // 회의실 모임(huddle)·전체 브리핑 중이면 'meet', 회의실로 가는 길이면 'toMeet'
    modeOf(id) {
      const ac = byId(id); if (!ac) return 'work';
      const meeting = ac.huddle || scene === 'briefing';
      if (ac.path.length) return meeting ? 'toMeet' : 'walk';
      return meeting ? 'meet' : ac.mode === 'break' ? 'idle' : 'work';
    },
    cheer(id) { this.say(id, '✅ 완료!', 2000); },
    focus(id) { const ac = byId(id); if (ac) camTarget = [(ac.x + 0.5) * T, (ac.y + 0.5) * T + 40 / zoom]; },
    refresh() { const now = performance.now(); actors.forEach((ac) => plan(ac, now, true)); },
    // 모두 회의실로 모임 → 도착하면 resolve
    async briefingStart() {
      scene = 'briefing'; camTarget = [28 * T, 5 * T];
      const order = actors.filter((ac) => ac.a.id !== 'chief');
      order.forEach((ac, i) => { ac.icon = null; const s = MEET[i % MEET.length]; reserve(ac, s); ac.mode = 'walk'; goTo(ac, s, s[2], () => { ac.mode = 'sit'; }); });
      const chief = byId('chief'); reserve(chief, HOST); chief.mode = 'walk'; goTo(chief, HOST, 'down', () => { chief.mode = 'stand'; });
      await arrive(actors, 9000);
    },
    briefingEnd() { scene = null; this.refresh(); },
    // 알림: 담당 직원이 자리 앞 복도로 걸어 나와 화면 쪽을 봄
    async alertWalk(id) {
      const ac = byId(id); if (!ac) return;
      ac.scene = 'alert';
      const base = [Math.round(ac.x), Math.round(ac.y)];
      const cand = [[0, 3], [0, -3], [2, 2], [-2, 2], [3, 0], [-3, 0], [0, 2], [1, 1]].map(([dx, dy]) => [base[0] + dx, base[1] + dy]).find(([x, y]) => walkable(x, y) && !taken.has(K(x, y)));
      if (cand) { reserve(ac, cand); ac.mode = 'walk'; goTo(ac, cand, 'down', () => { ac.mode = 'stand'; }); }
      camTarget = [(cand ? cand[0] : ac.x) * T + T / 2, (cand ? cand[1] : ac.y) * T];
      await arrive([ac], 5000);
    },
    alertEnd(id) { const ac = byId(id); if (ac) { ac.scene = null; plan(ac, performance.now(), true); } },
  };
}
