// 수아: 네이버 지도 길찾기 링크 + 주소·현재 위치 → 좌표
const enc = encodeURIComponent;
const ua = navigator.userAgent;
// 네이버 지도 웹 주소는 위경도가 아니라 웹 메르카토르 좌표를 씀
const merc = ({ lat, lng }) => [lng * 20037508.34 / 180, Math.log(Math.tan((90 + lat) * Math.PI / 360)) / Math.PI * 20037508.34].map((x) => x.toFixed(2)).join(',');

// a → b 길찾기 링크의 속성(href 등). mode: 'public'(대중교통) | 'car'(자동차)
// 폰은 네이버 지도 앱을 바로 열고(안드로이드에 앱이 없으면 Play 스토어로 감), PC는 네이버 지도 웹을 새 창으로 엶
export function naverLink(a, b, mode) {
  const q = `slat=${a.lat}&slng=${a.lng}&sname=${enc(a.name)}&dlat=${b.lat}&dlng=${b.lng}&dname=${enc(b.name)}&appname=${enc(location.origin + location.pathname)}`;
  const href = /Android/i.test(ua) ? `intent://route/${mode}?${q}#Intent;scheme=nmap;action=android.intent.action.VIEW;category=android.intent.category.BROWSABLE;package=com.nhn.android.nmap;end`
    : /iPhone|iPad/i.test(ua) ? `nmap://route/${mode}?${q}`
    : `https://map.naver.com/p/directions/${merc(a)},${enc(a.name)},,/${merc(b)},${enc(b.name)},,/-/${mode === 'car' ? 'car' : 'transit'}`;
  return `href="${href.replace(/&/g, '&amp;')}"${href.startsWith('https') ? ' target="_blank" rel="noopener"' : ''}`;
}

// 동·호수 같은 상세 주소는 빼고 도로명+건물 번호(또는 지번)까지만 남김: 검색이 잘 되고, 밖으로 나가는 정보도 줄어듦
export function shortAddress(s) {
  const t = s.replace(/\(.*?\)/g, ' ').replace(/\s+/g, ' ').trim();
  return (/^.*?(?:로|길)\s*\d+(?:-\d+)?(?![\d-]*\s?(?:번?길|가))/.exec(t) || /^.*?(?:동|리|가)\s*\d+(?:-\d+)?(?![\d-]*(?:동|호|층|가))/.exec(t) || [t])[0];
}
export async function geocode(address) {
  let d;
  try {
    const r = await fetch(`https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=kr&accept-language=ko&q=${enc(shortAddress(address))}`);
    if (!r.ok) throw 0;
    d = await r.json();
  } catch { throw new Error('위치를 찾는 서비스에 연결하지 못했어요. 잠시 뒤 다시 눌러 주세요'); }
  if (!d.length) throw new Error("이 주소를 찾지 못했어요. 도로명 주소로 바꾸거나, 그곳에서 '지금 여기로 저장'을 눌러 주세요");
  return { lat: +d[0].lat, lng: +d[0].lon, label: d[0].display_name.split(', ').slice(0, 5).join(' ') };
}
export const hereNow = () => new Promise((ok, no) => {
  if (!navigator.geolocation) return no(new Error('이 기기는 위치를 지원하지 않아요'));
  navigator.geolocation.getCurrentPosition(
    (p) => ok({ lat: +p.coords.latitude.toFixed(6), lng: +p.coords.longitude.toFixed(6), label: `직접 저장한 위치 (오차 약 ${Math.round(p.coords.accuracy)}m)` }),
    (e) => no(new Error(e.code === 1 ? '위치 권한이 필요해요 (브라우저 설정에서 허용해 주세요)' : '위치를 찾지 못했어요. 잠시 뒤 다시 눌러 주세요')),
    { timeout: 25000, enableHighAccuracy: true });
});
