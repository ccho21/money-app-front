/** 앱을 쓰는 동안 잠기지 않게 알린다. 로그인과 잠금 확인, 시간 늘리기는 미들웨어가 한다. */
export const GET = () => new Response(null, { status: 204, headers: { 'Cache-Control': 'no-store' } });
