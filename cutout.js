// 직원 사진 자동 손질: 얼굴 찾기 → 배경 지우기 → 모두 같은 크기로 보이게 자르기
// 전부 이 기기 안에서 계산 (사진을 어디에도 보내지 않음). 도구 파일은 사진을 처음 넣을 때 한 번만 받음
const DIR = new URL('./vision/', import.meta.url).href;
const CHIN = 0.48;            // 완성된 전신 사진에서 턱이 오는 높이 (0=머리 꼭대기, 1=아래 끝)
let tools = null;
const loadTools = () => (tools ||= (async () => {
  const ort = await import('./vision/ort.wasm.min.mjs');
  Object.assign(ort.env.wasm, { wasmPaths: DIR, numThreads: 1, proxy: true });   // proxy: 계산하는 동안 화면이 멈추지 않게 따로 실행
  const open = async (f) => {
    const r = await fetch(DIR + f); if (!r.ok) throw new Error(f + ' ' + r.status);
    return ort.InferenceSession.create(new Uint8Array(await r.arrayBuffer()), { executionProviders: ['wasm'], logSeverityLevel: 3 });
  };
  const face = await open('face.onnx'), matte = await open('modnet.onnx');
  return { ort, face, matte };
})().catch((e) => { tools = null; throw e; }));

const canvas = (w, h) => Object.assign(document.createElement('canvas'), { width: Math.max(1, Math.round(w)), height: Math.max(1, Math.round(h)) });
function crop(src, x, y, w, h, W = w, H = h) {
  const c = canvas(W, H), g = c.getContext('2d', { willReadFrequently: true });
  g.imageSmoothingQuality = 'high'; g.drawImage(src, x, y, w, h, 0, 0, c.width, c.height); return c;
}
const pixels = (c) => c.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, c.width, c.height);
function tensor(ort, c, f) {
  const d = pixels(c).data, n = c.width * c.height, out = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) out[i + k * n] = f(d[i * 4 + k]);
  return new ort.Tensor('float32', out, [1, 3, c.height, c.width]);
}
const run = async (s, t) => { const r = await s.run({ [s.inputNames[0]]: t }); return s.outputNames.map((n) => r[n]); };

// 가장 크고 또렷한 얼굴 하나. 겹쳐 나온 상자들을 점수로 평균
async function findFace({ ort, face }, im) {
  const out = await run(face, tensor(ort, crop(im, 0, 0, im.width, im.height, 320, 240), (v) => (v - 127) / 128));
  const s = out.find((t) => t.dims[2] === 2).data, b = out.find((t) => t.dims[2] === 4).data, n = s.length / 2;
  let best = -1, top = 0;
  for (let i = 0; i < n; i++) {
    const v = s[i * 2 + 1]; if (v <= 0.6) continue;
    const a = v * Math.sqrt(Math.max(0, (b[i * 4 + 2] - b[i * 4]) * (b[i * 4 + 3] - b[i * 4 + 1]))); if (a > top) { top = a; best = i; }
  }
  if (best < 0) return null;
  const sum = [0, 0, 0, 0]; let w = 0;
  for (let i = 0; i < n; i++) {
    const v = s[i * 2 + 1]; if (v <= 0.6 || [0, 1, 2, 3].some((k) => Math.abs(b[i * 4 + k] - b[best * 4 + k]) >= 0.06)) continue;
    for (let k = 0; k < 4; k++) sum[k] += v * b[i * 4 + k]; w += v;
  }
  return sum.map((v, k) => v / w * (k % 2 ? im.height : im.width));
}

// 번호 칸(seeds)에서 시작해 ok인 칸으로 이어진 곳을 모두 표시
function flood(w, h, seeds, ok) {
  const on = new Uint8Array(w * h), q = [];
  const add = (i) => { if (!on[i] && ok(i)) { on[i] = 1; q.push(i); } };
  seeds.forEach(add);
  while (q.length) { const i = q.pop(), x = i % w; if (x) add(i - 1); if (x < w - 1) add(i + 1); if (i >= w) add(i - w); if (i < w * (h - 1)) add(i + w); }
  return on;
}
const near = (on, w, h, r) => {   // r칸만큼 넓히기 (가로·세로 따로)
  const step = (src, dx, dy) => { const o = new Uint8Array(src.length); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (src[y * w + x]) for (let k = -r; k <= r; k++) { const X = x + k * dx, Y = y + k * dy; if (X >= 0 && X < w && Y >= 0 && Y < h) o[Y * w + X] = 1; } return o; };
  return step(step(on, 1, 0), 0, 1);
};
// 얼굴과 이어진 덩어리만 남기고(뒤의 가구 조각 제거), 옷 안쪽의 작은 구멍은 메움. 팔과 몸 사이처럼 큰 틈은 그대로 둠
function clean(a, w, h, sx, sy) {
  const seeds = []; for (let y = sy - 4; y <= sy + 4; y++) for (let x = sx - 4; x <= sx + 4; x++) if (x >= 0 && y >= 0 && x < w && y < h) seeds.push(y * w + x);
  const body = flood(w, h, seeds, (i) => a[i] > 0.5), size = body.reduce((s, v) => s + v, 0);
  if (size < w * h * 0.03) return false;
  const keep = near(body, w, h, 3); for (let i = 0; i < a.length; i++) if (!keep[i]) a[i] = 0;
  const edge = []; for (let x = 0; x < w; x++) edge.push(x, (h - 1) * w + x); for (let y = 0; y < h; y++) edge.push(y * w, y * w + w - 1);
  const seen = flood(w, h, edge, (i) => !body[i]);
  for (let i = 0; i < a.length; i++) if (!body[i] && !seen[i]) {
    const hole = flood(w, h, [i], (j) => !body[j] && !seen[j]); let n = 0;
    for (let j = 0; j < a.length; j++) if (hole[j]) { n++; seen[j] = 1; }
    if (n < size * 0.02) { const fill = near(hole, w, h, 2); for (let j = 0; j < a.length; j++) if (fill[j] && (body[j] || hole[j])) a[j] = 1; }
  }
  return true;
}
// 배경이 단색에 가까운 그림(애니·일러스트)용: 위·왼쪽·오른쪽 테두리 색이 거의 한 가지면, 테두리에서 시작해
// 그 색과 비슷한 칸을 따라가며 배경으로 표시(인물의 외곽선에서 멈춤). 아래 테두리는 몸이 잘려 있어 빼고 봄.
// 배경이 복잡하면(실사 사진 등) 아무것도 안 함 → null
export function keyBackground(d, w, h) {
  const border = []; for (let x = 0; x < w; x++) border.push(x); for (let y = 0; y < h; y++) border.push(y * w, y * w + w - 1);
  const ch = (k) => border.map((i) => d[i * 4 + k]).sort((a, b) => a - b)[border.length >> 1];
  const bg = [ch(0), ch(1), ch(2)];
  const dist = (i) => Math.hypot(d[i * 4] - bg[0], d[i * 4 + 1] - bg[1], d[i * 4 + 2] - bg[2]);
  if (border.filter((i) => dist(i) < 40).length < border.length * 0.7) return null;
  return flood(w, h, border.filter((i) => dist(i) < 40), (i) => dist(i) < 48);
}
// 테두리 다듬기: 반투명한 가장자리(배경색이 비쳐 테두리처럼 남는 곳)를 줄이고 한 칸 깎음
function tighten(a, w, h) {
  for (let i = 0; i < a.length; i++) a[i] = Math.min(1, Math.max(0, (a[i] - 0.2) / 0.6));
  const b = Float32Array.from(a);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let m = b[y * w + x]; if (!m) continue;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const X = x + dx, Y = y + dy; m = Math.min(m, X < 0 || Y < 0 || X >= w || Y >= h ? m : b[Y * w + X]); }
    a[y * w + x] = m;
  }
}
async function removeBackground({ ort, matte }, im, fx, fy) {
  const k = 512 / Math.min(im.width, im.height), w = Math.max(32, Math.round(im.width * k / 32) * 32), h = Math.max(32, Math.round(im.height * k / 32) * 32);
  const [out] = await run(matte, tensor(ort, crop(im, 0, 0, im.width, im.height, w, h), (v) => v / 127.5 - 1));
  const a = Float32Array.from(out.data, (v) => Math.min(1, Math.max(0, v)));
  const bgRegion = keyBackground(pixels(crop(im, 0, 0, im.width, im.height, w, h)).data, w, h);
  if (bgRegion) for (let i = 0; i < a.length; i++) if (bgRegion[i]) a[i] = 0;
  if (!clean(a, w, h, Math.round(fx / im.width * w), Math.round(fy / im.height * h))) return null;
  tighten(a, w, h);
  const m = canvas(w, h), d = new ImageData(w, h); for (let i = 0; i < a.length; i++) d.data[i * 4 + 3] = a[i] * 255;
  m.getContext('2d').putImageData(d, 0, 0);
  const c = crop(im, 0, 0, im.width, im.height), g = c.getContext('2d');
  g.globalCompositeOperation = 'destination-in'; g.imageSmoothingQuality = 'high'; g.drawImage(m, 0, 0, c.width, c.height); return c;
}
const openImage = (file) => new Promise((resolve, reject) => {
  const img = new Image(); img.onload = () => {
    const k = Math.min(1, 1200 / Math.max(img.width, img.height)), c = crop(img, 0, 0, img.width, img.height, img.width * k, img.height * k);
    URL.revokeObjectURL(img.src); resolve(c);
  };
  img.onerror = () => { URL.revokeObjectURL(img.src); reject(new Error('image')); }; img.src = URL.createObjectURL(file);
});

// 파일 → { photo: 얼굴 중심 정사각형, cutout: 배경 없는 인물 }. 얼굴이나 사람을 못 찾으면 null
export async function cutPerson(file) {
  const im = await openImage(file), t = await loadTools(), f = await findFace(t, im);
  if (!f) return null;
  const [x1, y1, x2, chin] = f, fx = (x1 + x2) / 2, fy = (y1 + chin) / 2;
  // 이미 배경이 없는 사진은 그 투명도를 그대로 씀. 아니면 상체 위주로 먼저 잘라(옷에 구멍이 덜 남) 배경을 지움
  const px = pixels(im).data; let clear = 0; for (let i = 3; i < px.length; i += 4) if (px[i] < 16) clear++;
  let ox = 0, oy = 0, cut = im;
  if (clear < px.length / 4 * 0.05) {
    oy = Math.max(0, y1 - (chin - y1) * 0.6); const h = Math.min(im.height, oy + (chin - oy) / CHIN * 1.04) - oy;
    ox = Math.max(0, fx - h * 0.55); oy = Math.floor(oy); ox = Math.floor(ox);
    const part = crop(im, ox, oy, Math.floor(Math.min(im.width, fx + h * 0.55) - ox), Math.floor(Math.min(h, im.height - oy)));
    cut = await removeBackground(t, part, fx - ox, fy - oy); if (!cut) return null;
  }
  // 인물의 테두리와 머리 가운데
  const { data, width: W, height: H } = pixels(cut), cy = Math.min(H, chin - oy); let l = W, r = 0, top = H, b = 0, sx = 0, n = 0;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (data[(y * W + x) * 4 + 3] > 127) { if (x < l) l = x; if (x >= r) r = x + 1; if (y < top) top = y; if (y >= b) b = y + 1; if (y < cy) { sx += x; n++; } }
  if (!n) return null;
  const cx = sx / n, head = cy - top, bottom = head / (b - top) < CHIN - 0.04 ? Math.min(b, top + head / CHIN) : b;
  const h = bottom - top, w = Math.min(r - l, h * 0.85), x0 = Math.min(Math.max(l, cx - w / 2), r - w), k = Math.min(1, 420 / h);
  const side = Math.min(head * 1.45, im.width, im.height), py = Math.min(Math.max(0, oy + top - side * 0.04), im.height - side), pxx = Math.min(Math.max(0, ox + cx - side / 2), im.width - side);
  return { photo: crop(im, pxx, py, side, side, 440, 440).toDataURL('image/webp', 0.78), cutout: crop(cut, x0, top, w, h, w * k, h * k).toDataURL('image/webp', 0.8) };
}
