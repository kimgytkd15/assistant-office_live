// 삼성헬스 자동 기록: 폰의 '비서실 자동화' 앱이 Health Connect에서 읽어 health_daily 표에 올림 → 여기서 읽기만.
// 운동 시간은 직접 입력한 값과 자동 값 중 큰 쪽을 씀(두 번 세지 않도록).
import { ymd, state } from './core.js';
import * as cloud from './cloud.js';

export async function loadHealth() {
  if (state.mode === 'demo') { state.healthAuto = { [ymd()]: { ex: 25, steps: 6342, at: new Date().toISOString() } }; return; }
  if (!cloud.enabled) return;
  const since = ymd(new Date(Date.now() - 30 * 864e5));
  const { data, error } = await cloud.sb.from('health_daily').select('date, exercise_min, steps, updated_at').gte('date', since);
  if (error) return;
  state.healthAuto = Object.fromEntries((data || []).map((r) => [r.date, { ex: r.exercise_min, steps: r.steps, at: r.updated_at }]));
}
export const autoDay = (d) => state.healthAuto?.[d];
// 그날 운동 시간(분): 직접 입력 vs 삼성헬스 중 큰 값
export const exerciseOf = (d) => Math.max(state.data.health.log[d]?.exercise || 0, autoDay(d)?.ex || 0);
export function autoLine() {
  const a = autoDay(ymd());
  if (!a) return state.healthAuto && Object.keys(state.healthAuto).length ? '오늘 삼성헬스 기록은 아직 안 들어왔어요.' : '';
  return `🚶 오늘 ${a.steps.toLocaleString('ko-KR')}보 · 운동 ${a.ex}분 (삼성헬스 자동, ${new Date(a.at).toTimeString().slice(0, 5)} 동기화)`;
}
