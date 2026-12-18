// zip 안의 이미지 꺼내기 — 브라우저 내장 압축 해제(DecompressionStream)만 써서 외부 라이브러리 없이, 기기 안에서만
const sniff = (b) => (b[0] === 0xff && b[1] === 0xd8 ? 'image/jpeg'
  : b[0] === 0x89 && b[1] === 0x50 ? 'image/png'
  : b[0] === 0x52 && b[1] === 0x49 && b[8] === 0x57 && b[9] === 0x45 ? 'image/webp'
  : b[0] === 0x47 && b[1] === 0x49 ? 'image/gif' : '');

export async function unzipImages(file) {
  const buf = new Uint8Array(await file.arrayBuffer()), dv = new DataView(buf.buffer);
  let e = buf.length - 22;
  while (e >= 0 && dv.getUint32(e, true) !== 0x06054b50) e--;   // 끝 레코드(중앙 디렉터리 위치)
  if (e < 0) throw new Error('zip 아님');
  const n = dv.getUint16(e + 10, true);
  let p = dv.getUint32(e + 16, true);
  const out = [];
  for (let i = 0; i < n; i++) {
    if (dv.getUint32(p, true) !== 0x02014b50) break;
    const method = dv.getUint16(p + 10, true), size = dv.getUint32(p + 20, true), lo = dv.getUint32(p + 42, true);
    const nl = dv.getUint16(p + 28, true), xl = dv.getUint16(p + 30, true), cl = dv.getUint16(p + 32, true);
    const name = new TextDecoder().decode(buf.subarray(p + 46, p + 46 + nl));   // 이름은 파일 구분용으로만 씀 (CP949여도 무관)
    p += 46 + nl + xl + cl;
    if (name.endsWith('/') || /(^|\/)(__MACOSX|\.)/.test(name)) continue;
    const at = lo + 30 + dv.getUint16(lo + 26, true) + dv.getUint16(lo + 28, true);
    let data = buf.subarray(at, at + size);
    if (method === 8) data = new Uint8Array(await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer());
    else if (method !== 0) continue;
    const type = sniff(data);
    if (type) out.push(new File([data], name.split('/').pop() || `${i}`, { type }));
  }
  return out;
}
