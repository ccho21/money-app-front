// push한 커밋이 실제 앱에 올라갈 때까지 기다리고, 실제 앱이 열리는지 본다. 읽기만 한다.
// 사용: node live.mjs [커밋]   끝나는 값: 0 올라감, 1 실패, 2 아직 모름
import { execFileSync } from 'node:child_process';
import { setTimeout as sleep } from 'node:timers/promises';

const git = (...args) =>
  execFileSync('git', args, { cwd: import.meta.dirname, encoding: 'utf8' }).trim();
const stop = (code, message) => {
  console.log(message);
  process.exit(code);
};

const sha = git('rev-parse', '--verify', `${process.argv[2] ?? 'HEAD'}^{commit}`);
const short = sha.slice(0, 7);
const repo = git('remote', 'get-url', 'origin').match(/github\.com[:/](.+?)(?:\.git)?$/)[1];

const api = async (path) => {
  const response = await fetch(`https://api.github.com/repos/${repo}${path}`, {
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) throw new Error(`GitHub이 ${response.status}로 답했다`);
  return response.json();
};

try {
  git('merge-base', '--is-ancestor', sha, 'origin/main');
} catch {
  stop(1, `실패: ${short}는 아직 origin/main에 없다. push부터 확인한다.`);
}

/** 'success', 'failure', 또는 아직 진행 중이면 undefined */
async function deployment() {
  // 커밋 상태의 success는 미리보기만 끝나도 나온다. 그래서 실패만 여기서 읽는다.
  const { statuses } = await api(`/commits/${sha}/status`);
  if (statuses.some((s) => ['failure', 'error'].includes(s.state))) return 'failure';
  const [production] = await api(`/deployments?sha=${sha}&environment=Production`);
  if (!production) return;
  const [latest] = await api(`/deployments/${production.id}/statuses`);
  if (['failure', 'error'].includes(latest?.state)) return 'failure';
  if (latest?.state === 'success') return 'success';
}

const start = Date.now();
let state;
try {
  while (!(state = await deployment()) && Date.now() - start < 90_000) await sleep(10_000);
} catch (e) {
  stop(2, `모름: 배포 상태를 읽지 못했다 (${e.message}).`);
}
if (state === 'failure') stop(1, `실패: ${short} 배포가 실패했다. Vercel의 빌드 기록을 본다.`);
if (!state) stop(2, `모름: 90초 안에 끝나지 않았다. 한 번 더 실행한다.`);

const { homepage } = await api('');
const open = (path) =>
  fetch(new URL(path, homepage), { redirect: 'manual', signal: AbortSignal.timeout(15_000) });
const [signIn, home] = await Promise.all([open('/auth/signin'), open('/')]);
const locked = home.headers.get('location')?.includes('/auth/signin');
if (signIn.status !== 200 || !locked) {
  stop(1, `실패: 배포는 됐지만 앱이 이상하다 (로그인 화면 ${signIn.status}, 홈 ${home.status}).`);
}
stop(0, `올라감: ${short}, ${homepage} (로그인 화면이 열리고, 로그인 없이는 홈이 막힌다)`);
