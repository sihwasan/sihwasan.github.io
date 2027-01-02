/* 시화산노회 홈페이지 게시 창구
 *
 * 화면 파일은 Cloudflare 가 바로 내어 준다. 여기에는 파일이 없는 주소만 온다.
 *   /        첫 화면
 *   /about   about.html (지금 GitHub Pages 와 같게)
 *   그 밖     404
 * 로그인과 메뉴가 주소 끝의 .html 을 보고 움직이므로 .html 을 떼지 않는다.
 */
const NOT_FOUND = '<!doctype html><html lang="ko"><meta charset="utf-8">' +
  '<meta name="viewport" content="width=device-width"><title>없는 주소입니다 - 시화산노회</title>' +
  '<body style="font-family:sans-serif;max-width:32em;margin:20vh auto;padding:0 20px;line-height:1.7">' +
  '<h1 style="font-size:1.4rem">없는 주소입니다</h1><p>주소가 바뀌었거나 잘못 적혔습니다.</p>' +
  '<p><a href="/">첫 화면으로 가기</a></p></body></html>';

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (request.method === 'GET' || request.method === 'HEAD') {
      const path = url.pathname;
      const file = path === '/' ? '/index.html'
        : /^\/[a-z0-9-]+$/.test(path) ? path + '.html' : '';
      if (file) {
        const res = await env.ASSETS.fetch(new Request(new URL(file, url), request));
        if (res.status !== 404) return res;
      }
    }
    return new Response(request.method === 'HEAD' ? null : NOT_FOUND, {
      status: 404, headers: { 'Content-Type': 'text/html; charset=utf-8' }
    });
  }
};
