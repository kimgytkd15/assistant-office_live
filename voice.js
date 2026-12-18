// 직원별 말투: 대사(대화창·말풍선)를 화면에 내기 직전에 직원마다 조금씩 다르게 다듬음.
//   - 대본은 지금처럼 공통으로 쓰고, 여기서 끝맺음·입버릇·이모지만 바꿈 (규칙 기반, 외부 전송 없음)
//   - 같은 대사는 늘 같은 모양으로 나오게 대사 글자로 정한 난수를 씀 (타이핑 도중 바뀌지 않음)
//   - 호감도가 '매우 친근' 이상이면 딱딱한 말투(합쇼체)는 풀어 줌
import { tierOf } from './bond.js';

const hash = (s) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
const EMOJI = /\p{Extended_Pictographic}\uFE0F?/gu;

// ---------- 한글 글자 조작 ----------
const isHangul = (c) => c >= '가' && c <= '힣';
const jong = (c) => (isHangul(c) ? (c.charCodeAt(0) - 0xac00) % 28 : -1);
const dropJong = (c) => String.fromCharCode(c.charCodeAt(0) - jong(c));
const J_L = 8, J_SS = 20;   // 받침 ㄹ, ㅆ

// 문장 끝 '…요' 찾기: 뒤에 문장부호·이모지·줄 끝이 올 때만 (요즘·요가·중요한 같은 낱말은 건드리지 않음)
const END = /([가-힣]*)요(?:([.!?~…♪]+)|(?=\s*$|\s*\p{Extended_Pictographic}))/gu;
// fn(어간, 문장부호, 몇 번째 문장) → 바꾼 글자 (undefined면 그대로)
function endings(text, fn) {
  let i = 0;
  return text.replace(END, (m, stem, p = '') => { const r = fn(stem, p, i++); return r === undefined ? m : r; });
}
// 해요체 어간 끝을 다른 어미로 바꾸는 규칙표. 못 바꾸면 null
// form: 'formal'(합쇼체 -습니다) · 'jyo'(-죠) · 'dani'(-답니다)
function conj(stem, form) {
  const last = stem.slice(-1), prev = stem.slice(-2, -1), head = stem.slice(0, -1);
  const F = {
    formal: { cop: '입니다', past: '습니다', exist: '습니다', will: '겠습니다', do: '합니다', become: '됩니다' },
    jyo: { cop: '죠', past: '죠', exist: '죠', will: null, do: '하죠', become: '되죠' },
    dani: { cop: '랍니다', past: '답니다', exist: '답니다', will: null, do: null, become: '된답니다' },   // 해요는 동사·형용사 구분이 안 돼서 뺌
  }[form];
  if (stem.endsWith('이에')) return stem.slice(0, -2) + (form === 'formal' ? '입니다' : form === 'jyo' ? '이죠' : '이랍니다');
  if (last === '예') {
    if (prev === '거') return stem.slice(0, -2) + (form === 'formal' ? '것입니다' : form === 'jyo' ? '거죠' : '거랍니다');
    return head + F.cop;
  }
  if (last === '어' && (prev === '있' || prev === '없')) return head + F.exist;
  if (last === '어' && jong(prev) === J_SS) return head + F.past;           // 했어·봤어·끝났어
  if (last === '게' && prev === '을' && F.will) return stem.slice(0, -2) + F.will;   // 넣을게 → 넣겠습니다
  if (last === '게' && jong(prev) === J_L && F.will) return stem.slice(0, -2) + dropJong(prev) + F.will;   // 드릴게 → 드리겠습니다
  if (last === '해' && F.do) return head + F.do;
  if (last === '돼') return head + F.become;
  if (form === 'jyo' && (last === '아' || last === '어') && jong(prev) > 0) return head + '죠';   // 좋아·같아·싶어
  return null;
}
// 해요체 → 다른 어미 (평서문 '.'·'!'에만, rate%만큼)
const shift = (form, rate, keepBang = false) => (t, r) => endings(t, (stem, p, i) => {
  if (p.includes('?') || r(i) >= rate) return;
  const s = conj(stem, form); if (!s) return;
  return s + (keepBang ? p : p.replace(/!+/g, '.').replace(/~+/g, '') || '.');
});
// '요.' 의 문장부호만 바꿈
const punct = (to, rate, from = /^\.?$/) => (t, r) => endings(t, (stem, p, i) => (from.test(p) && r(i) < rate ? `${stem}요${to}` : undefined));
// 해요 → 해용 (애교)
const yong = (rate) => (t, r) => endings(t, (stem, p, i) => (!p.includes('?') && stem && r(i) < rate ? `${stem}용${p}` : undefined));
// 줄 앞 입버릇 / 줄 끝 꼬리표 (한 줄에 한 번)
const lead = (words, rate, test = () => true) => (t, r) => (r(90) < rate && t.length > 10 && /^[가-힣'"‘“{]/.test(t) && !/^[가-힣]{1,3}[,!…]/.test(t) && test(t) ? words[r(91) % words.length] + t : t);
// 물음표·이모지로 끝나는 줄에는 꼬리표를 붙이지 않음
const tail = (words, rate) => (t, r) => (r(95) < rate && t.length > 6 && !/(\?|\p{Extended_Pictographic}\uFE0F?)\s*$/u.test(t) ? t.replace(/\s*$/, '') + words[r(96) % words.length] : t);
const bang = (to, rate) => (t, r) => (r(97) < rate ? t.replace(/!+/g, to) : t);
const dry = (t) => t.replace(EMOJI, '').replace(/~+/g, '').replace(/!+/g, '.').replace(/♪/g, '').replace(/[ \t]{2,}/g, ' ').trim();
const ifTier = (max, fn) => (t, r, tier) => (tier <= max ? fn(t, r) : t);

// ---------- 직원별 말투 (위에서부터 차례로 적용) ----------
// desc는 설정·문서에서 보여 줄 한 줄 설명
export const VOICES = {
  chief: { desc: '단정한 합쇼체, 느낌표를 아낌', rules: [ifTier(1, shift('formal', 70)), ifTier(1, bang('.', 70))] },
  assist: { desc: '"사장님," 하고 다정하게 부르고 말끝을 늘임', rules: [lead(['사장님, '], 30, (t) => !t.includes('사장님')), punct('~', 40)] },
  mail: { desc: '"아," 하고 떠올린 듯 말하고 편지 이모지', rules: [lead(['아, ', '참, '], 25), tail([' ✉️', ' 📨'], 35)] },
  calendar: { desc: '느긋하게 말끝을 흐림', rules: [lead(['음, ', '그러니까… '], 20), punct('…', 45)] },
  alerts: { desc: '"띵동!" 알림처럼 또랑또랑', rules: [lead(['띵동! ', '삐빅! '], 30), punct('!', 35), tail([' 🔔'], 15)] },
  tasks: { desc: '"자," 하고 일을 밀어붙이는 시원시원한 팀장', rules: [lead(['자, ', '그럼, '], 35), punct('!', 25)] },
  project: { desc: '"정리하면," 차분하게 요점부터', rules: [lead(['정리하면, ', '일단 ', '핵심은요, '], 30), bang('.', 50)] },
  minutes: { desc: '꼼꼼한 메모 습관, 가끔 합쇼체', rules: [lead(['참고로 적어 두면, ', '메모해 보면, '], 15), ifTier(1, shift('formal', 30)), tail([' 📝'], 30)] },
  commute: { desc: '체육부장처럼 힘차게, 가끔 "파이팅!"', rules: [punct('!', 50), tail([' 파이팅!', ' 아자!'], 15)] },
  route: { desc: '날씨 요정처럼 말끝을 살랑', rules: [punct('~', 45), tail([' ☀️', ' 🌤️'], 20)] },
  money: { desc: '"흠," 깐깐하고 차분한 총무팀장', rules: [lead(['흠, ', '어디 보자, '], 25), bang('.', 60)] },
  bills: { desc: '숫자가 나오면 "정확히는," 확인 이모지', rules: [lead(['정확히는, ', '확인해 보니 '], 35, (t) => /\d/.test(t)), tail([' 👌'], 25)] },
  shopping: { desc: '발랄한 애교 "~용"', rules: [yong(35), tail([' 🛍️', ' 🛒'], 20)] },
  routine: { desc: '반짝반짝 응원하는 팀장', rules: [punct('!', 40), tail([' ✨', ' 🌿'], 35)] },
  fitness: { desc: '구령 붙이는 코치', rules: [lead(['하나, 둘! ', '파이팅! '], 15), punct('!', 40), tail([' 💪'], 35)] },
  study: { desc: '선생님처럼 "~답니다"', rules: [shift('dani', 50, true), tail([' 📖'], 15)] },
  notes: { desc: '"있잖아요," 속삭이듯 감성적인 기록가', rules: [lead(['있잖아요, ', '문득 생각났는데, '], 20), tail([' ✍️'], 25)] },
  contacts: { desc: '사교적이고 "♪" 노래하듯', rules: [lead(['어머, ', '아 맞다, '], 12), punct('♪', 35, /^[.!]?$/)] },
  devlead: { desc: '차분한 개발팀장, "~죠"로 맺음', rules: [shift('jyo', 45), bang('.', 50)] },
  devfront: { desc: '"오케이," 감각적인 디자이너', rules: [lead(['오케이, ', '굿, '], 25), tail([' 🎨'], 30)] },
  devback: { desc: '건조한 서버 담당 — 이모지·느낌표 없음, "이상."', rules: [dry, tail([' 이상.'], 20)] },
  devai: { desc: '호기심 가득 "오,"·"신기하죠?"', rules: [lead(['오, ', '오호, '], 25), tail([' 신기하죠?'], 10)] },
  dev3d: { desc: '느긋하게 "ㅎㅎ"', rules: [tail([' ㅎㅎ', ' ㅋㅋ'], 30)] },
  devtrend: { desc: '정보통 "참고로,"·"그거 아세요?"', rules: [lead(['참고로, ', '그거 아세요? ', '요즘 보니까 '], 28)] },
};

// ---------- 부르는 말: '사장님'과 '오빠'를 섞어 씀 ----------
// 한 대사 안에서는 하나로 통일. 호감도가 높을수록 '오빠'가 자주 나옴 (사무적 30% → 애인 75%)
// '빵집 사장님'·'진정한 사장님'처럼 호칭이 아니라 직업을 뜻할 때는 그대로 둠
const OPPA_RATE = [30, 45, 60, 75];
const OPPA_JOSA = { '이에요': '예요', '이세요': '세요', '이시': '시', '께서': '가', '께': '한테', '이랑': '랑', '은': '는', '이': '가', '을': '를', '과': '와' };
const BOSS = /(빵집\s*|진정한\s*|카페\s*)?사장님(이에요|이세요|이시|께서|께|이랑|은|이|을|과)?/g;
const oppa = (t) => t.replace(BOSS, (m, job, josa = '') => (job ? m : '오빠' + (josa in OPPA_JOSA ? OPPA_JOSA[josa] : josa)));

// id: 직원 id, text: 원래 대사 → 그 직원 말투로 바꾼 대사
export function voice(id, text) {
  const v = VOICES[id]; if (!v || !text || typeof text !== 'string') return text;
  const seed = hash(id + '|' + text), r = (i) => hash(seed + ':' + i) % 100;
  let tier = 0; try { tier = tierOf(id); } catch { /* 호감도 없으면 사무적 */ }
  let out = text;
  for (const f of v.rules) out = f(out, r, tier);
  if (out.includes('사장님') && r(80) < OPPA_RATE[tier]) out = oppa(out);
  return out.replace(/\s{2,}/g, ' ').trim() || text;
}
