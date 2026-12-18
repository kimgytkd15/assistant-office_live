// 서비스 워커: 오프라인 앱 셸 + 알림/푸시 처리
// 앱 버전: version.js의 APP_VERSION과 같게 맞출 것 (설정 > 정보에 표시)
const VERSION = '1.00.001';
const CACHE = 'office-2df4c16';
// 사진 오려 내기 도구(약 30MB): 처음 쓸 때 한 번 받아 두고 배포해도 지우지 않음. vision/ 파일을 바꾸면 이 이름도 올릴 것
const VISION = 'vision-v1';
const SHELL = ['./', 'index.html', 'styles.css', 'app.js', 'core.js', 'agents.js', 'dev.js', 'expense.js', 'health.js', 'maps.js', 'talk.js', 'bond.js', 'voice.js', 'version.js', 'alarms.js', 'cloud.js', 'office.js', 'config.js', 'cutout.js', 'manifest.webmanifest',
  'icons/bisasil-192.png', 'icons/bisasil-512.png', 'icons/bisasil-maskable-512.png', 'icons/apple-touch-180.png', 'icons/badge-72.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE && k !== VISION).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

// 같은 출처 파일: 네트워크 우선, 실패 시 캐시 (Google API 등 외부 요청은 건드리지 않음)
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  if (url.pathname.includes('/vision/')) return e.respondWith(caches.open(VISION).then(async (c) => {
    const had = await c.match(url.pathname); if (had) return had;
    const r = await fetch(url.pathname); if (r.status === 200) await c.put(url.pathname, r.clone()); return r;
  }));
  e.respondWith(
    // no-cache: 브라우저 HTTP 캐시(GitHub Pages 10분)를 거치지 않고 서버에 새 버전 확인 → 배포 즉시 반영
    fetch(e.request, { cache: 'no-cache' }).then((r) => { const copy = r.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); return r; })
      .catch(() => caches.match(e.request).then((r) => r || caches.match('index.html')))
  );
});

// 서버 푸시: { title, body, tag, url, ack?: { url, token } }
// 알림 아래 버튼: 확인 = 앱을 열지 않고 체크(알림은 그대로 두고 '확인했어요'로 바뀜), 닫기 = 그냥 닫기. 알림 본문을 누르면 앱이 열림
const ACTIONS = [{ action: 'ok', title: '확인' }, { action: 'close', title: '닫기' }];
const show = (title, body, tag, data, more = {}) => self.registration.showNotification(title, { body, tag, icon: 'icons/bisasil-192.png', badge: 'icons/badge-72.png', actions: ACTIONS, data, ...more });
// 확인이 끝난 알림: 같은 자리(같은 tag)에서 소리·진동 없이 '✅ 확인했어요'로 바꾸고 닫기 버튼만 남김
const done = (n) => show(n.title, '✅ 확인했어요' + (n.body && !n.body.startsWith('✅') ? ' · ' + n.body : ''), n.tag, { ...(n.data || {}), acked: true },
  { actions: [{ action: 'close', title: '닫기' }], silent: true, renotify: false });
self.addEventListener('push', (e) => {
  let d = {}; try { d = e.data.json(); } catch { d = { title: '비서실', body: e.data && e.data.text() }; }
  e.waitUntil(show(d.title || '비서실', d.body || '', d.tag, { url: d.url || './', ack: d.ack }));
});

const windows = () => self.clients.matchAll({ type: 'window', includeUncontrolled: true });
async function openApp(url) {
  const c = (await windows()).find((x) => 'focus' in x); return c ? c.focus() : self.clients.openWindow(url);
}
async function acknowledge(n) {
  const d = n.data || {};
  if (d.ack) {   // 서버가 보낸 알림: 서버에 바로 체크하고, 열려 있는 앱에는 새로 받으라고 알림
    let ok = false, gone = false;
    try { const r = await fetch(d.ack.url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token: d.ack.token }) }); ok = r.ok; gone = r.status === 404; } catch { /* 인터넷 끊김 */ }
    if (ok) { (await windows()).forEach((c) => c.postMessage({ type: 'acked' })); return done(n); }
    if (gone) return show('확인 기한이 지난 알림이에요', '앱에서 직접 체크해 주세요.', n.tag, { url: d.url });
    return show(n.title, '⚠️ 저장하지 못했어요. 인터넷 연결을 보고 확인을 다시 눌러 주세요.', n.tag, d);
  }
  if (d.id) {    // 앱이 직접 띄운 알림(서버 푸시를 안 쓰는 기기): 열려 있는 앱이 체크
    const cs = await windows(); if (cs.length) { cs[0].postMessage({ type: 'ack', id: d.id }); return done(n); }
    n.close();
    return self.clients.openWindow('./?ack=' + encodeURIComponent(d.id));
  }
}
self.addEventListener('notificationclick', (e) => {
  const n = e.notification;
  if (e.action === 'ok') return e.waitUntil(n.data?.acked ? Promise.resolve() : acknowledge(n));   // 알림은 닫지 않음
  n.close();
  if (e.action === 'close') return;
  e.waitUntil(openApp(n.data?.url || './'));
});

// 설정 > 정보: 지금 동작 중인 서비스 워커 버전 알려 주기
self.addEventListener('message', (e) => { if (e.data?.type === 'version') e.ports[0]?.postMessage({ version: VERSION, cache: CACHE }); });
