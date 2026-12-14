// 개발팀: 사용자의 개인 프로젝트(PC의 작업 폴더)를 맡아 관리
// · 사람마다 하루 하나 "공부해 볼 아이디어"를 아침 브리핑에서 발표
// · 코드 수정은 '제안'만 올리고, 사용자가 승인한 것만 PC 쪽 작업이 실제로 고침
// · 새 기술 / 내 스택에서 더 볼 것 / 부족한 부분을 탐색해 알려 줌
// 데이터는 Supabase dev_feed 표(PC 작업이 씀, 앱은 읽고 승인 상태만 바꿈). 프로젝트 이름 등은 공개 코드에 넣지 않는다.
import { $$, esc, ymd, state, ctx, toast } from './core.js';
import * as cloud from './cloud.js';

export const DEV_AGENTS = [
  { id: 'devlead', dept: 'dev', lead: true, name: '시우', short: '총괄', role: '개발팀장 · 코드 수정 총괄', emoji: '🧑‍💻', color: '#3b4a6b', body: '#8fa3cf', look: { hair: 'short', hc: '#2b2320', shirt: '#3b4a6b' } },
  { id: 'devfront', dept: 'dev', name: '예나', short: '프런트', role: '프런트엔드 담당', emoji: '🎨', color: '#c98a1a', body: '#f2c14e', look: { hair: 'pony', hc: '#5a3a28', shirt: '#f2c14e' } },
  { id: 'devback', dept: 'dev', name: '유나', short: '백엔드', role: '백엔드·서버 담당', emoji: '🗄️', color: '#5d6670', body: '#a9b2bc', look: { hair: 'bob', hc: '#1f1f26', shirt: '#5d6670' } },
  { id: 'devai', dept: 'dev', name: '세아', short: 'AI·LLM', role: 'AI·LLM 담당', emoji: '🤖', color: '#3f8f5c', body: '#7cc48a', look: { hair: 'long', hc: '#2b2320', shirt: '#7cc48a' } },
  { id: 'dev3d', dept: 'dev', name: '하은', short: '3D·트윈', role: '3D·디지털 트윈 담당', emoji: '🧊', color: '#c0504d', body: '#e57373', look: { hair: 'bun', hc: '#8a5a3c', shirt: '#e57373' } },
  { id: 'devtrend', dept: 'dev', name: '윤서', short: '기술 탐색', role: '기술 리서치 담당', emoji: '🔭', color: '#2f7fa8', body: '#6fb7d8', look: { hair: 'wavybob', hc: '#3b2a22', shirt: '#6fb7d8' } },
];
export const DEV_IDS = DEV_AGENTS.map((a) => a.id);
export const isDev = (id) => DEV_IDS.includes(id);

export const DEV_PERSONA = {
  devlead: {
    intro: ['개발팀장 {name}입니다. 프로젝트들은 저희가 챙길게요.', '{name}예요. 코드는 꼭 허락받고 고칠게요.'],
    time: { morning: ['오늘 팀원들 공부 아이디어 모아 왔어요.'], lunch: ['오전에 프로젝트들 한 바퀴 돌아봤어요.'], afternoon: ['승인해 주신 수정은 PC에서 바로 반영할게요.'], evening: ['오늘 바뀐 코드 정리해 둘게요.'], night: ['늦었어요. 코드는 내일 맑은 머리로 봐요.'], weekend: ['주말엔 작은 리팩터링 하나면 충분해요.'] },
    chat: ['수정 제안은 승인 전엔 절대 손대지 않아요.', '커밋은 작게, 자주가 좋아요.', '테스트 없는 수정은 제안에 꼭 표시해 둘게요.', '팀원들이 하루 하나씩 아이디어를 가져와요.'],
  },
  devfront: {
    intro: ['프런트엔드 담당 {name}예요!', '{name}입니다. 화면 쪽은 제가 봐요.'],
    time: { morning: ['오늘은 화면 하나만 더 매끄럽게 만들어 봐요.'], lunch: ['점심 먹고 UI 다듬기 좋죠.'], afternoon: ['번들 크기도 가끔 확인해 봐요.'], evening: ['오늘 만든 화면, 폰에서도 한번 봐 주세요.'], night: ['CSS는 내일 보면 답이 보여요.'], weekend: ['주말엔 새 컴포넌트 하나 실험해 봐요.'] },
    chat: ['React·Next·Vite 프로젝트는 제가 맡아요.', '접근성도 조금씩 챙겨요.', '상태 관리는 단순할수록 좋아요.', '반응형은 처음부터 생각해요.'],
  },
  devback: {
    intro: ['백엔드 담당 {name}입니다.', '{name}예요. 서버와 DB는 제가 지켜요.'],
    time: { morning: ['서버들 의존성부터 점검했어요.'], lunch: ['API 응답 속도 한번 볼까요?'], afternoon: ['에러 처리 빠진 곳 찾아볼게요.'], evening: ['비밀키가 코드에 없는지 확인했어요.'], night: ['서버도 쉬어야죠. 내일 봐요.'], weekend: ['주말엔 DB 스키마 정리 어때요?'] },
    chat: ['Node·Express·FastAPI 쪽은 제가 맡아요.', '비밀키는 꼭 환경변수로!', '로그는 나중의 나를 구해요.', '느린 쿼리는 인덱스부터 봐요.'],
  },
  devai: {
    intro: ['AI 담당 {name}예요.', '{name}입니다. LLM 프로젝트들은 제가 봐요.'],
    time: { morning: ['새 모델 소식부터 확인했어요.'], lunch: ['로컬 모델 벤치마크 하나 돌려 볼까요?'], afternoon: ['프롬프트 하나만 다듬어 봐요.'], evening: ['오늘 실험 결과 메모해 둘게요.'], night: ['GPU도 좀 쉬게 해 줘요.'], weekend: ['주말엔 논문 하나 읽어 봐요.'] },
    chat: ['Ollama·llama.cpp·에이전트 실습은 제가 맡아요.', '평가 데이터부터 만들면 실험이 쉬워져요.', '작은 모델도 잘 쓰면 충분해요.', 'RAG는 검색 품질이 절반이에요.'],
  },
  dev3d: {
    intro: ['3D 담당 {name}예요.', '{name}입니다. three.js랑 트윈은 저한테!'],
    time: { morning: ['오늘은 장면 하나 가볍게 만들어 봐요.'], lunch: ['프레임 속도 한번 재 볼까요?'], afternoon: ['셰이더 하나 공부해 봐요.'], evening: ['오늘 만든 장면 캡처해 둘게요.'], night: ['렌더는 내일 다시!'], weekend: ['주말엔 블렌더로 모델 하나 어때요?'] },
    chat: ['three.js·디지털 트윈·블렌더 쪽은 제가 맡아요.', '드로우콜 줄이기가 성능의 시작이에요.', '인스턴싱을 쓰면 많이 빨라져요.', '좌표계 통일이 트윈의 기본이에요.'],
  },
  devtrend: {
    intro: ['기술 리서치 {name}입니다.', '{name}예요. 새 기술 소식은 제가 물어 와요.'],
    time: { morning: ['밤사이 나온 기술 소식 정리했어요.'], lunch: ['점심에 읽기 좋은 글 골라 뒀어요.'], afternoon: ['지금 스택에서 더 파 볼 곳 찾아봤어요.'], evening: ['부족한 부분은 하나씩 채우면 돼요.'], night: ['새 소식은 내일 아침에 전해 드릴게요.'], weekend: ['주말엔 튜토리얼 하나 따라 해 봐요.'] },
    chat: ['새 기술·더 볼 것·부족한 것, 세 갈래로 알려 드려요.', '유행보다 내 프로젝트에 쓸모 있는 걸 골라요.', '한 주에 하나만 깊게 봐도 충분해요.', '공식 문서가 제일 정확해요.'],
  },
};

// ---------- 데이터 ----------
const feed = () => state.devFeed || [];
const byMe = (id, kind) => feed().filter((x) => x.kind === kind && (id === 'devlead' && kind === 'proposal' ? true : x.by_agent === id));
const latestIdea = (id) => feed().find((x) => x.kind === 'idea' && x.by_agent === id);
const isToday = (x) => x && x.created_at && ymd(new Date(x.created_at)) === ymd();
const pending = (id) => byMe(id, 'proposal').filter((x) => x.status === 'new');
// 의존성 점검 보고(kind 'deps'): 같은 프로젝트·패키지는 최신 것만, 우선순위(1 긴급·보안 ~ 4 낮음) 순
const PRI = { 1: ['🔴', '긴급'], 2: ['🟠', '높음'], 3: ['🟡', '보통'], 4: ['⚪', '낮음'] };
function depsOf(id) {
  const seen = new Set();
  return feed().filter((x) => x.kind === 'deps' && (id === 'devlead' || x.by_agent === id))
    .filter((x) => { const k = (x.project || '') + '|' + (x.title || '').split(' ')[0]; return !seen.has(k) && seen.add(k); })
    .sort((a, b) => (a.priority || 3) - (b.priority || 3) || new Date(b.created_at) - new Date(a.created_at));
}
const depsOpen = (id) => depsOf(id).filter((x) => x.status === 'new');
const depsHot = (id) => depsOpen(id).filter((x) => (x.priority || 3) <= 2);

export async function loadDev() {
  if (state.mode === 'demo') { state.devFeed = demoFeed(); state.devLoaded = true; return; }
  if (!cloud.enabled) return;
  const since = new Date(Date.now() - 14 * 864e5).toISOString();
  const { data, error } = await cloud.sb.from('dev_feed').select('*').gte('created_at', since).order('created_at', { ascending: false }).limit(300);
  state.devError = error ? error.message : ''; state.devFeed = data || []; state.devLoaded = true;
}
async function setStatus(row, status) {
  if (state.mode !== 'demo') {
    // select()로 실제로 바뀐 행을 돌려받아, 권한 등으로 0건이면 실패로 알림 (조용히 무시되지 않게)
    const { data, error } = await cloud.sb.from('dev_feed').update({ status, updated_at: new Date().toISOString() }).eq('id', row.id).select('id');
    if (error || !data?.length) { toast('저장하지 못했어요' + (error ? ': ' + error.message : ' (권한 없음)') + '. 잠시 뒤 다시 눌러 주세요.'); return; }
  }
  row.status = status; ctx.rerenderPanel(); ctx.refresh();
  const dep = row.kind === 'deps';
  toast(status === 'approved' ? (dep ? '업데이트를 맡겼어요. 09·14·19시 PC 작업이 작업 브랜치에서 올립니다.' : '승인했어요. 09·14·19시 PC 작업이 작업 브랜치에서 고칩니다.') : (dep ? '이번 업데이트는 넘길게요.' : '보류했어요.'));
}

// ---------- 상태·대사 ----------
export function devStatus(id) {
  if (id === 'devlead') { const n = pending('devlead').length; return n ? `승인 대기 수정 ${n}건` : state.devFeed?.length ? '프로젝트 순조로움' : 'PC 작업 연결 전'; }
  if (id === 'devtrend') { const n = feed().filter((x) => x.kind === 'tech').length; if (n) return `기술 소식 ${n}건`; }
  { const h = depsHot(id).length; if (h) return `업데이트 필요 ${h}건${depsOpen(id).some((x) => x.priority === 1) ? ' (긴급)' : ''}`; }
  const i = latestIdea(id); return i ? `아이디어: ${i.title}` : '오늘 아이디어 준비 중';
}
export const devBadge = (id) => pending(id).length + depsHot(id).length;
export const devMood = (id) => (depsOpen(id).some((x) => x.priority === 1) ? 'urgent' : pending(id).length || depsHot(id).length ? 'busy' : 'idle');
export function devFacts(id) {
  const i = latestIdea(id), out = [];
  if (i) out.push(`${isToday(i) ? '오늘' : '최근'} 공부해 볼 아이디어는 '${i.title}'예요.`);
  else out.push(state.devFeed?.length ? '오늘 아이디어는 아직 고민 중이에요.' : 'PC 작업이 연결되면 매일 아이디어를 가져올게요.');
  const p = pending(id).length;
  if (p) out.push(`승인 기다리는 코드 수정 제안이 ${p}건 있어요.`);
  const d = depsOpen(id), d1 = d.filter((x) => x.priority === 1);
  if (d.length) out.push(`의존성 점검 결과 확인할 게 ${d.length}건이에요${d1.length ? ` — 그중 긴급 ${d1.length}건: ${d1[0].title}` : `. 제일 먼저 볼 건 '${d[0].title}'예요`}.`);
  if (id === 'devtrend') { const t = feed().filter((x) => x.kind === 'tech'); if (t.length) out.push(`새 기술·더 볼 것·부족한 것 합쳐 ${t.length}건 정리했어요.`); }
  return out;
}
export const devBrief = (id) => {
  const i = latestIdea(id), h = depsHot(id).filter((x) => id === 'devlead' ? false : true);
  const idea = i && isToday(i) ? `오늘 공부 아이디어: '${i.title}'${i.project ? ` (${i.project})` : ''}` : '';
  const dep = h.length ? `업데이트 필요 ${h.length}건 — 1순위 '${h[0].title}'` : '';
  return [idea, dep].filter(Boolean).join(' · ');
};

// ---------- 패널 ----------
const TECH = { new: '🆕 새로 나온 기술', deepen: '📈 내 스택에서 더 볼 것', gap: '🧩 부족한 부분' };
const DST = { new: '확인 전', approved: '업데이트 맡김 · PC 반영 대기', rejected: '괜찮음(넘김)', done: '업데이트 완료', failed: '업데이트 실패' };
const ST = { new: '승인 대기', approved: '승인됨 · 반영 대기', rejected: '보류', done: '반영 완료', failed: '반영 실패' };
const card = (x, extra = '') => `<li><div class="main"><div class="t">${esc(x.title)}${x.project ? ` <small class="muted">· ${esc(x.project)}</small>` : ''}</div>${x.body ? `<div class="s">${esc(x.body)}</div>` : ''}${x.link ? `<div class="s"><a href="${esc(x.link)}" target="_blank" rel="noopener">자료 보기 ↗</a></div>` : ''}${extra}</div></li>`;
const nameOf = (id) => DEV_AGENTS.find((a) => a.id === id)?.name || '';

export function devPanel(el, id) {
  const f = feed(), lead = id === 'devlead';
  const ideas = lead ? DEV_IDS.map(latestIdea).filter(Boolean) : f.filter((x) => x.kind === 'idea' && x.by_agent === id).slice(0, 5);
  const props = (lead ? f.filter((x) => x.kind === 'proposal') : f.filter((x) => x.kind === 'proposal' && x.by_agent === id)).slice(0, 20);
  const tech = f.filter((x) => x.kind === 'tech' && (id === 'devtrend' || lead || x.by_agent === id)).slice(0, 15);
  const projs = f.filter((x) => x.kind === 'project' && (lead || x.by_agent === id));
  const seen = new Set(), proj = projs.filter((x) => !seen.has(x.project) && seen.add(x.project));
  const off = !state.devFeed?.length;
  el.innerHTML = `
    <div class="say">${esc(devFacts(id).join(' '))}</div>
    ${off ? `<div class="s muted">${state.devError ? '개발팀 자료를 불러오지 못했어요: ' + esc(state.devError) : 'PC에서 개발팀 작업이 아직 실행되지 않았어요. 실행되면 프로젝트 점검·아이디어·수정 제안이 여기에 올라와요.'}</div>` : ''}
    <h4>💡 공부해 볼 아이디어${lead ? ' (팀원별 최신)' : ''}</h4>
    <ul class="row-list">${ideas.map((x) => card(x, lead ? `<div class="s muted">${esc(nameOf(x.by_agent))}</div>` : '')).join('') || '<li class="muted">아직 없어요</li>'}</ul>
    <h4>📦 의존성 점검 (우선순위순)</h4>
    <ul class="row-list">${depsOf(id).slice(0, lead ? 20 : 12).map((x) => { const [ic, pl] = PRI[x.priority || 3];
      return card({ ...x, title: `${ic} ${x.title}` }, `<div class="s"><b>${pl}</b> · ${DST[x.status] || x.status}${lead ? ` · ${esc(nameOf(x.by_agent))}` : ''}${x.result ? ` · ${esc(x.result)}` : ''}</div>` +
        (x.status === 'new' ? `<div class="inline"><button class="btn btn-primary" data-ok="${x.id}">업데이트 맡기기</button><button class="btn" data-no="${x.id}">괜찮아요</button></div>` : '')); }).join('') || '<li class="muted">아직 점검 결과가 없어요</li>'}</ul>
    <h4>🛠️ 코드 수정 제안</h4>
    <ul class="row-list">${props.map((x) => card(x, `<div class="s"><b>${ST[x.status] || x.status}</b>${lead ? ` · ${esc(nameOf(x.by_agent))}` : ''}${x.result ? ` · ${esc(x.result)}` : ''}</div>` +
      (x.status === 'new' ? `<div class="inline"><button class="btn btn-primary" data-ok="${x.id}">승인</button><button class="btn" data-no="${x.id}">보류</button></div>` : x.status === 'rejected' ? `<div class="inline"><button class="btn" data-ok="${x.id}">다시 승인</button></div>` : ''))).join('') || '<li class="muted">제안 없음</li>'}</ul>
    ${tech.length || id === 'devtrend' ? `<h4>🔭 기술 탐색</h4>${Object.entries(TECH).map(([k, t]) => { const l = tech.filter((x) => x.project === k); return l.length ? `<div class="s"><b>${t}</b></div><ul class="row-list">${l.map((x) => card({ ...x, project: '' })).join('')}</ul>` : ''; }).join('') || '<div class="s muted">아직 없어요</div>'}` : ''}
    <h4>📁 담당 프로젝트</h4>
    <ul class="row-list">${proj.map((x) => card(x)).join('') || '<li class="muted">점검 기록 없음</li>'}</ul>
    <div class="s muted">수정은 승인한 것만 PC에서 반영해요. 보류하면 손대지 않아요.</div>`;
  const row = (rid) => f.find((x) => String(x.id) === rid);
  $$('[data-ok]', el).forEach((b) => b.onclick = () => setStatus(row(b.dataset.ok), 'approved'));
  $$('[data-no]', el).forEach((b) => b.onclick = () => setStatus(row(b.dataset.no), 'rejected'));
}

// ---------- 데모 ----------
function demoFeed() {
  const now = new Date().toISOString(); let n = 0;
  const r = (kind, by_agent, title, body, project = '', status = 'new', link = '') => ({ id: 'dv' + (++n), kind, by_agent, title, body, project, status, link, created_at: now });
  return [
    r('idea', 'devlead', 'GitHub Actions로 프로젝트별 자동 점검', '린트·빌드·테스트를 PR마다 돌려 보기', '포트폴리오 사이트'),
    r('idea', 'devfront', 'React 서버 컴포넌트로 첫 화면 줄이기', '데이터 가져오기를 서버로 옮겨 번들 크기 비교', '포트폴리오 사이트'),
    r('idea', 'devback', 'SQLite WAL 모드와 동시 쓰기', '작은 서버에서 쓰기 충돌 줄이는 법', '로컬 AI 워크벤치'),
    r('idea', 'devai', '작은 모델용 평가 세트 만들기', '질문 30개로 모델 3개 정확도 비교', '로컬 AI 서버'),
    r('idea', 'dev3d', 'three.js InstancedMesh로 설비 1만 개 그리기', '드로우콜 1로 줄이고 FPS 비교', '3D 뷰어'),
    r('idea', 'devtrend', 'WebGPU 컴퓨트 셰이더 맛보기', '브라우저에서 행렬 곱 속도 비교', ''),
    r('proposal', 'devback', '.env 예시 파일 추가, 키 하드코딩 제거', 'server.js에 적힌 API 주소·키를 환경변수로', '대시보드 데모'),
    r('proposal', 'devfront', '사용하지 않는 의존성 3개 제거', 'package.json 정리 후 빌드 확인', '할 일 앱'),
    r('tech', 'devtrend', 'React 19.2 새 기능', '오프스크린 렌더링(Activity)으로 탭 전환 빠르게', 'new'),
    r('tech', 'devtrend', 'TypeScript 엄격 모드 단계적 적용', '지금 프로젝트 대부분이 strict 꺼짐', 'deepen'),
    r('tech', 'devtrend', '테스트 코드가 거의 없음', 'Vitest로 핵심 함수부터 테스트 5개', 'gap'),
    { ...r('deps', 'devback', 'express 4.19 → 4.21', '보안 패치(경로 처리 취약점) 포함. 4.x 안에서 올리는 거라 코드 수정 거의 없음. npm test로 확인.', '대시보드 데모', 'new', 'https://github.com/expressjs/express/releases'), priority: 1 },
    { ...r('deps', 'devfront', 'vite 5.4 → 7.1', '빌드 속도 개선. 메이저 2단계라 설정 파일 일부(Node 20 이상 필요) 바꿔야 해요. 급하진 않음.', '할 일 앱', 'new', 'https://vite.dev/blog/'), priority: 3 },
    { ...r('deps', 'devfront', 'react 18.3 → 19.2', '새 훅·서버 컴포넌트. forwardRef 등 일부 문법 변경 필요. 공부 겸 브랜치에서 해 보길 추천.', '포트폴리오 사이트', 'new', 'https://react.dev/blog'), priority: 2 },
    { ...r('deps', 'devai', 'ollama 파이썬 0.3 → 0.5', '스트리밍 응답 형식이 바뀜. 지금 코드의 chat() 호출 2곳 확인 필요.', '로컬 AI 서버', 'new', 'https://github.com/ollama/ollama-python/releases'), priority: 2 },
    { ...r('deps', 'dev3d', 'three 0.160 → 0.180', 'WebGPU 렌더러 안정화. 쓰는 기능엔 큰 변화 없어 여유 있을 때.', '3D 뷰어', 'new', 'https://github.com/mrdoob/three.js/releases'), priority: 4 },
    r('project', 'dev3d', '3D 뷰어', '최근 커밋 12일 전 · 빌드 정상', '3D 뷰어'),
    r('project', 'devai', '로컬 AI 서버', '의존성 업데이트 2개 있음', '로컬 AI 서버'),
  ];
}
