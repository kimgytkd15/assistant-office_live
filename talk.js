// 사장님(나)이 사무실을 걸어 다니며 하는 대화·기기 사용 — 규칙 기반(무료, 외부 전송 없음), 선택지 버튼으로 진행.
// 대본 한 줄: { id, text, choices?: [{ label, run }] }
//   id: 직원 id | 'me'(사장님) | 'barista' | 'sys:🚰 정수기'(기기, 초상화 없음)
import { ymd, state, save, toast } from './core.js';
import { AGENTS, agentById, profile, statusOf, moodOf, factsOf, chatOf } from './agents.js';
import { addBond as bump, tierOf, heartsOf, TIERS } from './bond.js';

const pick = (a) => a[Math.floor(Math.random() * a.length)];
const hash = (s) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
const pickFor = (id, list, salt = '') => list[hash(id + salt) % list.length];   // 직원마다 정해진 값(취미 등)
// 호감도 단계별 대사: [사무적, 약간 친근, 매우 친근, 애인] — 각 칸은 문장 또는 문장 배열(무작위)
const T = (id, opts) => { const o = opts[tierOf(id)]; return Array.isArray(o) ? pick(o) : o; };

const HOBBIES = ['주말마다 한강에서 러닝해요', '요즘 베이킹에 빠졌어요. 다음에 쿠키 구워 올게요', '필름 카메라로 사진 찍는 걸 좋아해요', '보드게임 모임에 나가요', '식물 키우기요. 책상 위 화분도 제가 키운 거예요',
  '클라이밍 시작했어요. 팔이 아직 아파요', '웹툰 정주행이 취미예요', '요가랑 명상을 해요', '캠핑 다니는 걸 좋아해요', '뜨개질이요! 목도리 하나 완성했어요', '동네 맛집 탐방이요', '피아노를 다시 배우고 있어요'];
const WEEKEND = ['친구들이랑 전시회 보러 가기로 했어요', '집에서 푹 쉬려고요. 밀린 잠 자기!', '부모님 댁에 다녀오려고요', '근교로 드라이브 갈 생각이에요', '대청소하고 장 볼 거예요', '새로 생긴 카페 투어 가요'];
const DATES = ['영화', '전시회', '야경 드라이브', '맛집 투어', '한강 피크닉', '놀이공원'];
const LUNCH = ['김치찌개', '돈가스', '쌀국수', '제육볶음', '초밥', '샐러드', '칼국수', '비빔밥', '마라탕', '햄버거'];
const WORRY = ['요즘 일이 몰릴 때랑 한가할 때 차이가 커서 리듬 잡기가 어려워요', '새로운 걸 더 배워 보고 싶은데 시간이 잘 안 나요', '제가 잘하고 있는지 가끔 궁금해요',
  '팀원들이랑 더 자주 이야기하고 싶어요', '아침에 일어나는 게 조금 힘들어요'];
const GOALS = { exec: '팀 전체가 놓치는 일 없이 돌아가게 하는 것', work: '마감 전에 미리미리 끝내 두는 것', admin: '새는 돈 없이 지출을 깔끔하게 관리하는 것',
  dev: '사장님 프로젝트를 한 단계씩 더 단단하게 만드는 것', care: '사장님 컨디션을 꾸준히 좋게 유지하는 것', ext: '소중한 사람들과 기록을 하나도 놓치지 않는 것' };

// 직원을 눌렀을 때 대화 끝에 붙는 한 줄 (app.js에서 사용)
export function bondLine(id) {
  return T(id, [null, ['오늘도 화이팅이에요, 사장님!', '언제든 편하게 불러 주세요!'], ['사장님 얼굴 보니까 힘이 나요 😊', '오늘 끝나고 커피 한잔 어때요? 😊'],
    ['…그리고 오늘도 사장님 보니까 좋아요 ❤️', '이따 퇴근할 때 같이 가요 ❤️', '사장님, 오늘도 제 마음 아시죠? ❤️']]);
}

export function createTalk({ office, go, openAgent, openMe }) {
  const nm = (id) => profile(agentById(id)).name;
  const addBond = (id, reason) => bump(id, reason, nm(id));
  const heartsTxt = (id) => `호감도 ♥ ${heartsOf(id)} · ${TIERS[tierOf(id)]}`;
  const back = (id) => ({ label: '↩ 다른 이야기', run: () => staff(id, true) });
  const bye = (id) => ({ label: '👋 그만', run: () => go([{ id, text: T(id, [['네, 수고하십시오.', '알겠습니다.'], ['네, 언제든 불러 주세요!', '감사합니다, 사장님!', '그럼 일하러 가 볼게요!'],
    ['또 놀러 오세요! 기다릴게요 😊', '헤헤, 이야기해서 즐거웠어요!'], ['벌써 가요? 이따 또 와요 ❤️', '보고 싶으면 또 올 거죠? ❤️', '일 끝나고 같이 퇴근해요 ❤️']]) }], { kind: 'chat', id }) });
  const say = (id, lines, choices) => go(lines.map((text, i) => ({ id, text, ...(i === lines.length - 1 && choices ? { choices } : {}) })), { kind: 'chat', id });

  // ---------- 직원: 첫 메뉴 ----------
  function staff(id, again = false) {
    const m = moodOf(id), s = statusOf(id);
    if (!again) addBond(id, 'talk');      // 하루 첫 대화 +0.5
    const greet = again ? T(id, ['다른 용건 있으십니까?', '또 어떤 이야기를 할까요?', '또 뭐 이야기할까요? 😊', '더 있다 가요 ❤️ 무슨 이야기 할까요?'])
      : m === 'urgent' ? T(id, [`사장님, 지금 ${s} 상황입니다. 확인 부탁드립니다.`, `사장님! 마침 잘 오셨어요. 지금 ${s}…`, `사장님~ 도와주세요! 지금 ${s} 상황이에요 😢`, `자기… 아니, 사장님! 지금 ${s}라서 정신없어요 😢`])
      : m === 'busy' ? T(id, [`네. 지금 ${s} 처리 중입니다. 용건 말씀하십시오.`, `네, 사장님! 지금 ${s}. 무슨 일이세요?`, `사장님! 지금 ${s}인데, 사장님 오시면 언제든 환영이에요 😊`, `바쁜데도 사장님 오니까 좋다 ❤️ 지금 ${s}예요.`])
      : T(id, [['네, 사장님. 무슨 일이신가요?', '말씀하십시오.', '네, 부르셨습니까?'], ['네, 사장님! 부르셨어요?', '앗 사장님, 안녕하세요!', '네! 무엇이든 말씀하세요.'],
        ['사장님! 마침 보고 싶었는데 오셨네요 😊', '헤헤, 사장님 오셨어요? 오늘 컨디션 어떠세요?'], ['사장님 ❤️ 기다리고 있었어요!', '왔어요? 오늘도 보고 싶었어요 ❤️', '사장님 발소리만 들어도 알아요 ❤️']]);
    say(id, [greet], [
      { label: '🗂 회의', run: () => meeting(id) },
      { label: '🙋 면담', run: () => oneOnOne(id) },
      { label: '☕ 사적 대화', run: () => smalltalk(id) },
      { label: '📋 업무 보기', run: () => openAgent(id) },
      bye(id),
    ]);
  }

  // ---------- 회의 ----------
  function meeting(id) {
    say(id, [T(id, ['네. 어떤 안건입니까?', '네, 어떤 안건으로 이야기할까요?', '좋아요, 뭐부터 볼까요?', '일 이야기도 사장님이랑 하면 좋아요 ❤️ 뭐부터 할까요?'])], [
      { label: '📊 진행 상황', run: () => { const f = factsOf(id).slice(0, 3); say(id, [...(f.length ? f : ['지금은 특별히 보고드릴 게 없어요.']), T(id, ['이상입니다.', '이상입니다!', '이 정도예요! 잘하고 있죠? 😊', '이상! 칭찬해 줘요 ❤️'])], [back(id), bye(id)]); } },
      { label: '🎯 우선순위', run: () => {
        const m = moodOf(id), s = statusOf(id);
        say(id, [m === 'urgent' ? `가장 급한 건 이거예요: ${s}. 이것부터 처리할게요.` : m === 'busy' ? `오늘은 '${s}' 이것부터 정리할게요.` : '지금은 급한 일이 없어요. 다음 일을 미리 챙겨 둘게요.'], [back(id), bye(id)]);
      } },
      { label: '🆘 막힌 부분', run: () => {
        if (moodOf(id) === 'urgent') say(id, [T(id, [`'${statusOf(id)}' 건이 지연되고 있습니다. 검토 부탁드립니다.`, `솔직히 '${statusOf(id)}' 때문에 조금 급해요. 같이 봐 주시면 좋겠어요.`, `'${statusOf(id)}' 때문에 머리 아파요… 같이 봐 줄 거죠? 😢`, `'${statusOf(id)}' 때문에 힘들어요… 사장님이 옆에 있어 주면 금방 끝낼 수 있을 것 같아요 ❤️`])], [{ label: '📋 지금 같이 보자', run: () => openAgent(id) }, back(id)]);
        else say(id, [T(id, ['특별한 문제 없습니다.', ['막힌 건 없어요! 순조로워요.', '지금은 괜찮아요. 막히면 바로 말씀드릴게요.'], '전혀요! 요즘 일이 잘 풀려요 😊', '사장님 덕분에 하나도 안 막혀요 ❤️'])], [back(id), bye(id)]);
      } },
      { label: '🏢 회의실로 가자', run: () => {
        const ok = office.callTo(id, 'room');
        say(id, [ok ? T(id, ['네, 회의실로 가겠습니다.', '네! 회의실에서 자료 준비하고 있을게요.', '좋아요! 먼저 가서 자리 잡아 둘게요 😊', '둘이서 회의요? ❤️ 먼저 가 있을게요!']) : '회의실이 다 차 있네요. 여기서 바로 이야기해요!'], ok ? null : [back(id)]);
      } },
      back(id),
    ]);
  }

  // ---------- 면담 ----------
  function oneOnOne(id) {
    say(id, [T(id, ['네. 면담 말씀이시죠? 말씀하십시오.', '네, 사장님. 편하게 말씀하세요.', '면담이요? 사장님이랑 이야기하는 거 좋아요 😊', '단둘이 면담이요? 두근거려요 ❤️']) + ` (${heartsTxt(id)})`], [
      { label: '😊 요즘 어때요?', run: () => {
        const m = moodOf(id), up = addBond(id, 'care');
        say(id, [m === 'urgent' ? T(id, ['업무량이 많습니다.', '요즘 좀 정신없어요… 그래도 버틸 만해요!', '솔직히 좀 힘들어요… 그래도 사장님이 물어봐 주니까 괜찮아요.', '힘들었는데 사장님 보니까 다 풀렸어요 ❤️'])
          : m === 'busy' ? T(id, ['바쁘지만 문제없습니다.', '바쁘긴 한데 보람 있어요.', '바빠도 재밌어요! 사장님 덕분이에요 😊', '바빠도 사장님 생각하면서 버텨요 ❤️'])
          : T(id, ['무난합니다.', ['요즘 일이 손에 잘 붙어서 좋아요.', '여유가 있어서 공부도 조금씩 하고 있어요.'], '요즘 진짜 즐거워요! 회사 오는 게 기다려져요 😊', '요즘 행복해요. 다 사장님 때문이에요 ❤️']),
          ...(up ? [T(id, ['…신경 써 주셔서 감사합니다.', '물어봐 주셔서 감사해요. 힘이 나요!', '이렇게 챙겨 주시는 거 정말 좋아요 😊', '역시 사장님밖에 없어요 ❤️'])] : [])], [back(id), bye(id)]);
      } },
      { label: '👏 칭찬하기', run: () => {
        const up = addBond(id, 'praise'); office.say(id, up ? '❤️' : '😊', 2500);
        say(id, [T(id, [['감사합니다. 더 노력하겠습니다.', '과찬이십니다.'], ['정말요? 더 열심히 할게요!', '와, 감사합니다! 오늘 하루 종일 기분 좋을 것 같아요.', '사장님 덕분이에요!'],
          ['사장님이 칭찬해 주시니까 날아갈 것 같아요!', '헤헤, 오늘 일기에 쓸래요 😊'], ['에이, 부끄럽게… 그래도 좋아요 ❤️', '사장님한테 칭찬받는 게 제일 좋아 ❤️']]), ...(up ? [`(${heartsTxt(id)})`] : [])], [back(id), bye(id)]);
      } },
      { label: '💭 고민 있어요?', run: () => say(id, [tierOf(id) === 0 ? '…업무상 특별한 고민은 없습니다.' : pickFor(id, WORRY, 'w')], tierOf(id) === 0
        ? [{ label: '🤝 그래도 말해 줘요', run: () => { addBond(id, 'worry'); say(id, ['…사실 ' + pickFor(id, WORRY, 'w') + '. 들어 주셔서 감사합니다.'], [back(id), bye(id)]); } }, back(id)]
        : [{ label: '🤝 같이 고민해 보자', run: () => { addBond(id, 'worry'); say(id, [T(id, ['', '그렇게 말씀해 주시니 마음이 놓여요. 감사합니다!', '역시 사장님이 최고예요 😊', '사장님이 있어서 다행이야 ❤️'])], [back(id), bye(id)]); } },
          { label: '💪 잘하고 있어요', run: () => { addBond(id, 'worry'); office.say(id, '😊', 2500); say(id, [T(id, ['', '그 말 한마디가 큰 힘이 돼요!', '사장님한테 그 말 들으니까 눈물 날 것 같아요 😊', '그 말 들으려고 열심히 하는 거예요 ❤️'])], [back(id), bye(id)]); } }]) },
      { label: '🎯 목표 이야기', run: () => say(id, [`제 목표는 ${GOALS[agentById(id).dept] || '맡은 일을 잘 해내는 것'}이에요.`, T(id, ['이상입니다.', ['이번 달엔 꼭 해낼게요!', '중간에 한 번씩 점검받고 싶어요.'], '사장님이 응원해 주면 꼭 해낼 수 있어요 😊', '그리고… 사장님이랑 오래오래 함께하는 것도요 ❤️'])], [back(id), bye(id)]) },
      back(id),
    ]);
  }

  // ---------- 사적 대화 ----------
  function smalltalk(id) {
    const t = tierOf(id);
    say(id, [T(id, ['업무 시간이라… 짧게만 이야기하시죠.', ['헤헤, 무슨 이야기 할까요?', '좋아요, 잠깐 쉬어 가요!'], '좋아요! 사장님이랑 수다 떠는 거 제일 좋아요.', '헤헤, 둘이서만 이야기하는 거죠? ❤️'])], [
      { label: '🌤 날씨', run: () => { const w = state.weather; say(id, [w ? `오늘 ${w.text}, ${w.temp}°래요.${w.rain >= 50 ? T(id, [' 우산 챙기십시오.', ' 비 온다니까 우산 챙기세요!', ' 비 온대요! 우산 없으면 제 거 같이 써요 😊', ' 비 온대요. 우산 하나로 같이 쓰고 가요 ❤️']) : T(id, ['', ' 산책하기 좋겠어요.', ' 점심 먹고 같이 산책할래요? 😊', ' 이런 날은 사장님이랑 걷고 싶어요 ❤️'])}` : '창밖 보니 날씨 괜찮아 보여요. 수아한테 물어보면 정확히 알려 줄 거예요.'], [back(id), bye(id)]); } },
      { label: '🍱 점심 메뉴', run: () => { const f = pick(LUNCH); say(id, [T(id, [`${f} 정도 무난할 것 같습니다.`, `오늘은 ${f} 어떠세요?`, `오늘은 ${f} 어때요? 같이 먹으러 가요!`, `${f} 먹으러 갈래요? 제가 살게요 ❤️`])], [
        { label: '👍 좋아요', run: () => say(id, [T(id, ['네, 그렇게 하시죠.', `그럼 ${f}로 가요! 맛집은 제가 알아 둘게요.`, `좋아요! 제가 자리 잡아 둘게요 😊`, `야호 ❤️ 점심시간만 기다릴게요!`])], [back(id), bye(id)]) },
        { label: '🔄 다른 거', run: () => say(id, [`그럼 ${pick(LUNCH.filter((x) => x !== f))}는요? 요즘 자주 생각나더라고요.`], [back(id), bye(id)]) },
      ]); } },
      { label: '🎨 취미', run: () => say(id, [t === 0 ? '사적인 이야기라서… ' + pickFor(id, HOBBIES, 'h').split('.')[0] + ' 정도입니다.' : pickFor(id, HOBBIES, 'h') + '.',
        ...(t >= 1 && chatOf(id).length ? [pick(chatOf(id))] : []), ...(t >= 2 ? [T(id, ['', '', '다음에 사장님도 같이 해요! 😊', '사장님이랑 같이 하면 더 재밌을 것 같아요 ❤️'])] : [])], [back(id), bye(id)]) },
      { label: '🌴 주말 계획', run: () => say(id, [t === 3 ? `주말에 사장님이랑 ${pickFor(id, DATES, ymd().slice(0, 7))} 가고 싶어요 ❤️ 시간 돼요?` : t === 0 ? '특별한 계획은 없습니다.' : pickFor(id, WEEKEND, ymd().slice(0, 7) + id) + (t === 2 ? '. 사장님은요? 같이 갈래요? 😊' : '. 사장님은요?')], [back(id), bye(id)]) },
      { label: '☕ 커피 한잔 할래요?', run: () => {
        const ok = office.callTo(id, 'cafe'); if (ok) addBond(id, 'coffee');
        say(id, [ok ? T(id, ['…네, 잠깐이라면요.', '좋아요! 카페에서 기다릴게요 ☕', '완전 좋아요! 먼저 가서 자리 잡을게요 😊', '커피 데이트예요? ❤️ 카페에서 기다릴게요!']) : '카페 자리가 꽉 찼네요. 다음에 꼭 같이 가요!'], ok ? null : [back(id)]);
      } },
      back(id),
    ]);
  }

  // ---------- 카페 (바리스타) ----------
  const DRINKS = [['☕', '아메리카노', true], ['🥛', '카페라테', true], ['🍦', '바닐라라테', true], ['🍵', '녹차라테', true], ['🧋', '밀크티', false], ['🍹', '자몽에이드', false]];
  function cafe() {
    go([{ id: 'barista', text: pick(['어서 오세요, 사장님! 뭐 드릴까요?', '안녕하세요! 오늘도 늘 드시던 걸로 하실까요?']), choices: [
      ...DRINKS.map(([ic, name, hot]) => ({ label: `${ic} ${name}`, run: () => (hot ? temp(ic, name) : order(ic, name)) })),
      { label: '🎉 직원들 커피 쏘기', run: treat },
      { label: '👋 다음에', run: () => go([{ id: 'barista', text: '네, 또 오세요!' }], { kind: 'chat' }) },
    ] }], { kind: 'chat' });
  }
  const temp = (ic, name) => go([{ id: 'barista', text: `${name}, 따뜻하게 드릴까요 차갑게 드릴까요?`, choices: [
    { label: '🔥 따뜻하게', run: () => order(ic, '따뜻한 ' + name) }, { label: '🧊 차갑게', run: () => order(ic === '☕' ? '🧊' : ic, '아이스 ' + name) }] }], { kind: 'chat' });
  function order(ic, name) {
    go([{ id: 'barista', text: `${name} 주문 받았습니다! 잠시만 기다려 주세요.` }], { kind: 'chat' });
    office.sayTile(17, 1, '☕ 만드는 중…', 3500);
    setTimeout(() => { office.sayTile(17, 1, `${ic} ${name} 나왔습니다!`, 3500); office.setItem(ic); office.meSay('고마워요!', 2000); }, 3600);
  }
  function treat() {
    const n = AGENTS.length;
    go([{ id: 'barista', text: `와, 직원분들 ${n}잔이요? 바로 만들어서 자리로 보내 드릴게요!` }], { kind: 'chat' });
    office.sayTile(17, 1, `☕ ${n}잔 만드는 중…`, 4000);
    setTimeout(() => {
      AGENTS.forEach((a, i) => setTimeout(() => { addBond(a.id, 'treat'); office.say(a.id, pick(['감사합니다 사장님! ☕', '잘 마실게요! ❤️', '최고예요! 🙌']), 3000); }, i * 180));
      toast(`직원 ${n}명에게 커피를 쐈어요 (호감도 +0.5)`);
    }, 4200);
  }

  // ---------- 기기 ----------
  const sys = (dv) => `sys:${dv.icon} ${dv.label}`;
  const use = (dv, text, choices) => go([{ id: sys(dv), text, ...(choices ? { choices } : {}) }], { kind: 'chat' });
  const done = (dv) => ({ label: '👋 그만', run: () => go([], { kind: 'chat' }) });
  function device(dv) {
    switch (dv.kind) {
      case 'chair': return use(dv, '사장님 자리예요. 등받이가 푹신해요.', [{ label: '👤 내 정보 보기', run: () => openMe() }, done(dv)]);
      case 'barista': return cafe();
      case 'water': return use(dv, '시원한 물이 나와요.', [
        { label: '💧 물 한 잔', run: () => drink(dv, '💧', '꿀꺽꿀꺽… 시원하다!') },
        { label: '🧊 얼음물', run: () => drink(dv, '🧊', '으, 이가 시리다! 그래도 개운해요.') }, done(dv)]);
      case 'microwave': return use(dv, '무엇을 데울까요?', [
        ['🍱', '도시락', 4], ['🍿', '팝콘', 3], ['🥛', '우유', 2]].map(([ic, name, sec]) => ({ label: `${ic} ${name}`, run: () => heat(dv, ic, name, sec) })).concat(done(dv)));
      case 'fridge': return use(dv, pick(['냉장고 안에 이것저것 있어요.', '누가 넣어 둔 케이크가 보여요… 이름표가 붙어 있네요.']), [
        { label: '🧃 주스', run: () => grab(dv, '🧃', '오렌지 주스를 꺼냈어요.') }, { label: '🥛 우유', run: () => grab(dv, '🥛', '우유를 꺼냈어요.') },
        { label: '🍰 케이크', run: () => use(dv, `케이크에 "${nm('bills')} 거예요, 먹지 마세요 ㅠㅠ"라고 써 있어요. 다시 넣어 뒀어요.`, [done(dv)]) }, done(dv)]);
      case 'snack': return use(dv, '간식 바구니가 꽉 차 있어요.', [['🍪', '쿠키'], ['🍫', '초콜릿'], ['🍌', '바나나']].map(([ic, n]) => ({ label: `${ic} ${n}`, run: () => grab(dv, ic, `${n} 하나 집었어요. 냠냠!`) })).concat(done(dv)));
      case 'vending': return use(dv, '자판기예요. 어떤 걸 뽑을까요?', [['🥤', '콜라'], ['🍋', '사이다'], ['💧', '이온음료'], ['🥫', '캔커피'], ['🎲', '아무거나']].map(([ic, n]) => ({ label: `${ic} ${n}`, run: () => vend(dv, ic, n) })).concat(done(dv)));
      case 'arcade': return use(dv, `🕹️ 최고 점수: ${Number(localStorage.getItem('office.arcadeBest') || 0).toLocaleString('ko-KR')}점`, [{ label: '🎮 한 판 하기', run: () => arcade(dv) }, done(dv)]);
      case 'printer': return use(dv, '프린터가 대기 중이에요.', [
        { label: '🖨️ 오늘 할 일 출력', run: () => { const n = state.data.items.filter((i) => !i.done).length; office.sayTile(dv.x, dv.y, '🖨️ 위잉… 철컥', 2500); use(dv, n ? `오늘 할 일 ${n}개를 뽑았어요. 책상에 올려 둘게요.` : '남은 할 일이 없어서 빈 종이만 나왔어요. 오늘 다 끝내셨네요!', [done(dv)]); } },
        { label: '📄 용지 확인', run: () => use(dv, pick(['용지 넉넉해요.', '용지가 얼마 안 남았어요. 예린에게 말해 둘게요.']), [done(dv)]) }, done(dv)]);
      default: return use(dv, '아직 쓸 수 없어요.', [done(dv)]);
    }
  }
  function drink(dv, ic, text) {
    const h = (state.data.health.log[ymd()] ||= {}); h.water = (h.water || 0) + 1; save();
    office.meSay(ic + ' ' + text, 2500);
    use(dv, `${text} (오늘 ${h.water}잔째)`, [{ label: '💧 한 잔 더', run: () => drink(dv, ic, '한 잔 더 마셨어요.') }, done(dv)]);
  }
  function grab(dv, ic, text) { office.setItem(ic, 40000); office.meSay(ic, 2000); use(dv, text, [done(dv)]); }
  function heat(dv, ic, name, sec) {
    use(dv, `${name}을(를) 넣고 돌렸어요. 위이잉…`);
    for (let i = sec; i > 0; i--) setTimeout(() => office.sayTile(dv.x, dv.y, `⏳ ${i}`, 1000), (sec - i) * 1000);
    setTimeout(() => { office.sayTile(dv.x, dv.y, '🔔 띵!', 2500); office.setItem(ic, 40000); office.meSay(`${ic} 따끈따끈!`, 2500); }, sec * 1000);
  }
  function vend(dv, ic, n) {
    if (n === '아무거나') { const r = pick([['🥤', '콜라'], ['🍋', '사이다'], ['💧', '이온음료'], ['🥫', '캔커피']]); [ic, n] = r; }
    const lucky = Math.random() < 0.1;
    office.sayTile(dv.x, dv.y, '덜컹!', 1500);
    office.setItem(ic, 40000);
    use(dv, `${ic} ${n}이(가) 나왔어요.${lucky ? ' 어? 하나 더 나왔어요! 🎉 당첨!' : ''}`, [{ label: '🥤 하나 더', run: () => vend(dv, ic, n) }, done(dv)]);
  }
  function arcade(dv) {
    const score = Math.round(Math.random() ** 2 * 99000 + 1000), best = Number(localStorage.getItem('office.arcadeBest') || 0);
    office.sayTile(dv.x, dv.y, '🎮 뿅뿅…', 2000);
    if (score > best) localStorage.setItem('office.arcadeBest', score);
    use(dv, `점수: ${score.toLocaleString('ko-KR')}점${score > best ? ' — 🏆 최고 기록!' : ` (최고 ${best.toLocaleString('ko-KR')}점)`}`, [{ label: '🔁 한 판 더', run: () => arcade(dv) }, done(dv)]);
  }

  return { staff, device, cafe };
}
