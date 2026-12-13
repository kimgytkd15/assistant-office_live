// 총무팀 지원: 폰 지출 알림 → '확인 대기' → 사용자가 저장/버림
// 폰 자동화 앱(MacroDroid 등)이 카드·은행·가계부 알림을 서버 함수 ingest-expense로 보냄(비밀 토큰).
// 저장을 누른 것만 가계부(state.data.money.expenses)에 들어감.
import { $, $$, esc, uid, ymd, won, state, ctx, save, toast } from './core.js';
import * as cloud from './cloud.js';

const FN_URL = (window.OFFICE_CONFIG?.SUPABASE_URL || '') + '/functions/v1/ingest-expense';
export const pendingList = () => (state.pendingExpenses || []).filter((x) => x.status === 'new');

export async function loadPending() {
  if (state.mode === 'demo') {
    state.pendingExpenses ??= [
      { id: 'pe1', amount: 6800, merchant: '스타벅스', raw: '[Web발신] 카드 승인 6,800원 일시불 12/13 08:41 스타벅스', cancel: false, status: 'new', created_at: new Date().toISOString() },
      { id: 'pe2', amount: 32000, merchant: 'GS25', raw: '카드 승인 32,000원 12/13 12:10 GS25', cancel: false, status: 'new', created_at: new Date().toISOString() },
    ];
    return;
  }
  if (!cloud.enabled) return;
  const { data, error } = await cloud.sb.from('pending_expenses').select('*').eq('status', 'new').order('created_at', { ascending: false }).limit(50);
  if (!error) state.pendingExpenses = data || [];
}

// 사용처로 분류 추측
const CAT_RULES = [['식비', /카페|커피|스타벅스|투썸|이디야|메가|배달|요기요|쿠팡이츠|식당|김밥|치킨|피자|버거|맥도날드|롯데리아|베이커리|파리바게뜨|뚜레쥬르/], ['교통', /택시|카카오T|티머니|버스|지하철|코레일|SRT|주유|GS칼텍스|SK에너지|S-OIL|주차/],
  ['쇼핑', /쿠팡|11번가|G마켓|옥션|무신사|네이버페이|올리브영|다이소/], ['생활', /GS25|CU|세븐일레븐|이마트|홈플러스|롯데마트|약국|병원|마트/]];
const guessCat = (m) => (CAT_RULES.find(([, re]) => re.test(m)) || ['기타'])[0];

async function decide(p, status) {
  if (state.mode !== 'demo') {
    const { error } = await cloud.sb.from('pending_expenses').update({ status }).eq('id', p.id);
    if (error) { toast('저장하지 못했어요: ' + error.message); return false; }
  }
  p.status = status; return true;
}

// 지원 패널 위쪽: 확인 대기 + 폰 연결
export function pendingHTML() {
  const cats = ['식비', '교통', '쇼핑', '생활', '고정지출', '기타'];
  const l = pendingList();
  return `<h4>📥 확인 대기 지출 ${l.length ? `<span class="pill">${l.length}</span>` : ''}</h4>
    <ul class="row-list">${l.map((p) => `<li data-pe="${p.id}"><div class="time">${esc(new Date(p.created_at).toTimeString().slice(0, 5))}</div><div class="main">
      <div class="t">${p.cancel ? '취소 ' : ''}${won(p.amount)} · ${esc(p.merchant || '사용처 모름')}</div><div class="s muted">${esc(p.raw)}</div>
      <div class="inline"><select class="field" data-cat>${cats.map((c) => `<option${c === guessCat(p.merchant + ' ' + p.raw) ? ' selected' : ''}>${c}</option>`).join('')}</select>
      <button class="btn btn-small btn-primary" data-save>저장</button><button class="btn btn-small btn-ghost" data-drop>버림</button></div></div></li>`).join('') || '<li class="empty">폰에서 들어온 지출 알림이 없어요</li>'}</ul>
    <details class="link-phone"><summary>📱 폰 지출 알림 연결</summary><div class="s" id="pe-setup">
      카드·은행 앱(또는 편한가계부)의 결제 알림을 폰 자동화 앱이 이 비서실로 보내면, 제가 확인 받은 뒤 가계부에 넣어요.<br>
      <button class="btn btn-small" data-token>연결 토큰 만들기</button> <span class="muted">새로 만들면 예전 토큰은 더는 안 돼요.</span>
      <div data-token-out></div></div></details>`;
}
export function bindPending(el, onSaved) {
  $$('[data-pe]', el).forEach((li) => {
    const p = pendingList().find((x) => String(x.id) === li.dataset.pe); if (!p) return;
    $('[data-save]', li).onclick = async () => {
      if (!(await decide(p, 'saved'))) return;
      state.data.money.expenses.push({ id: uid(), date: ymd(new Date(p.created_at)), amount: p.cancel ? -p.amount : p.amount, cat: $('[data-cat]', li).value, memo: p.merchant || '폰 알림' });
      save(); ctx.say?.('money', '가계부에 넣었어요!'); onSaved();
    };
    $('[data-drop]', li).onclick = async () => { if (await decide(p, 'dismissed')) onSaved(); };
  });
  const tb = $('[data-token]', el);
  if (tb) tb.onclick = async () => {
    if (state.mode === 'demo' || !cloud.enabled) return toast('로그인한 상태에서만 만들 수 있어요');
    const bytes = crypto.getRandomValues(new Uint8Array(24)), token = [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
    const hash = [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token)))].map((b) => b.toString(16).padStart(2, '0')).join('');
    const { error } = await cloud.sb.from('ingest_tokens').upsert({ token_hash: hash });
    if (error) return toast('토큰을 만들지 못했어요: ' + error.message);
    $('[data-token-out]', el).innerHTML = `<p><b>이 토큰은 지금 한 번만 보여요.</b> 폰 자동화 앱에 넣고 나면 이 화면을 닫으세요.</p>
      <div class="s">주소(URL): <code>${esc(FN_URL)}</code></div>
      <div class="s">헤더 이름: <code>x-ingest-token</code> · 값: <code class="token">${token}</code> <button class="btn btn-small" data-copy>복사</button></div>
      <ol class="s"><li>Play 스토어에서 <b>MacroDroid</b> 설치</li><li>매크로 추가 → 트리거: <b>알림 수신</b> → 카드·은행 앱(또는 편한가계부) 선택</li>
      <li>동작: <b>HTTP 요청</b> → POST, 위 주소, 헤더 <code>x-ingest-token</code>=토큰, 본문(JSON): <code>{"title":"[not_title]","text":"[notification]","app":"[not_app_name]"}</code></li>
      <li>MacroDroid의 알림 접근 권한 허용 → 결제가 생기면 지원이 폰으로 확인을 물어봐요</li></ol>`;
    $('[data-copy]', el).onclick = () => navigator.clipboard.writeText(token).then(() => toast('복사했어요'));
  };
}
