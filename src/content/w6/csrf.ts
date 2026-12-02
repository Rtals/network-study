import type { CsrfConfig } from '../../lib/csrf'
import { csrfState, forgedBeats, heldTag, loginBeats, ownBeats } from '../../scenes/sandbox/csrf/scenario'
import type { Step } from '../types'

// 출처: Week06 PDF p.41 (CSRF — 내 브라우저가 나도 모르게 보낸 요청 · ①~④ 흐름 · 위조된 송금 요청서 · 방어 표)
// 완전한 가짜 시뮬레이션이다. 송금 처리 여부는 src/lib/csrf.ts의 forgedTransfer로 계산한다 (csrf.test.ts)
// 패널 글은 배경과 흐름이 보이게 풀어 쓴다. 강의자료에 없는 설명은 // 보충

const NO_DEFENSE: CsrfConfig = { auth: 'cookie', sameSite: 'None', csrfToken: false }
const LAX: CsrfConfig = { auth: 'cookie', sameSite: 'Lax', csrfToken: false }
const TOKEN: CsrfConfig = { auth: 'cookie', sameSite: 'None', csrfToken: true }
const BEARER: CsrfConfig = { auth: 'bearer', sameSite: 'None', csrfToken: false }

export const csrf: Step = {
  id: 'csrf',
  no: '6-22',
  title: '공격 실습 ③ CSRF',
  slides: [41],
  scene: 'topology',
  sandbox: true,
  easy: {
    title: '위조된 송금 요청서',
    body: '사기꾼이 **내 이름으로 \'송금 요청서\'를 미리 써 두고**, 내가 은행 창구에 갈 때 몰래 끼워 넣는다.\n\n은행은 **내 얼굴(쿠키)**을 보고 처리해 버린다.\n\n→ 요청서를 **누가 \'썼는지\'**는 확인하지 않았다.\n\n방어도 같은 그림이다.\n· SameSite = 다른 곳에서 가져온 요청서엔 얼굴을 보여 주지 않기\n· CSRF 토큰 = 창구에서 받은 번호표가 있어야 처리\n· Bearer 헤더 = 얼굴 대신 매번 직접 통장을 내밀기',
  },
  phases: [
    {
      label: '로그인',
      title: '① 은행에 로그인하면 쿠키가 저장된다',
      body: '은행에 로그인하면 브라우저에 세션 쿠키 sid가 저장된다(6-12).\n\n이후 은행으로 가는 요청에는 그 쿠키가 **자동으로** 붙는다. 그 요청을 **누가 만들었든** 상관없이.',
      state: csrfState(loginBeats(NO_DEFENSE), [{ text: '은행 쿠키가 브라우저에 저장됐다', after: 'held' }]),
    },
    {
      label: '위조 요청',
      title: '②~④ 내 브라우저가 나도 모르게 보낸 요청',
      // 보충: SameSite=None 쿠키(또는 SameSite가 없던 옛 브라우저)라는 전제
      body: '**CSRF**(Cross-Site Request Forgery)는 쿠키 \'자동 첨부\'를 악용한 위조 요청이다.\n\n이벤트 페이지(evil.example)에 숨은 form이 있어, 페이지를 여는 순간 bank.example로 송금 요청을 자동 제출한다. 브라우저는 은행 쿠키를 붙여 보내고, 은행은 쿠키만 보고 처리한다. 요청서를 **누가 \'썼는지\'**는 확인하지 않았다.',
      state: csrfState(forgedBeats(NO_DEFENSE), [{ text: '쿠키가 자동으로 붙어 송금까지', after: 'atk-res' }], [heldTag(NO_DEFENSE)]),
    },
    {
      label: 'SameSite',
      title: '다른 사이트에서 시작된 POST엔 쿠키를 안 붙인다',
      body: '**SameSite=Lax/Strict**인 쿠키는 다른 사이트에서 시작된 POST에 붙지 않는다. 쿠키 없는 송금 요청은 로그인 안 된 요청이라 거부된다.\n\n**가장 효과적**인 방어이고, 현대 브라우저의 기본값은 Lax다(6-13).',
      state: csrfState(forgedBeats(LAX), [{ text: 'SameSite: 위조 요청엔 쿠키가 안 붙는다', after: 'atk-res' }], [heldTag(LAX)]),
    },
    {
      label: 'CSRF 토큰',
      title: '공격자가 모르는 값을 함께 요구한다',
      // 보충: 쿠키가 붙는 상황(SameSite=None)을 전제로 한 비교 장면
      body: '**CSRF 토큰**은 폼마다 서버가 준 난수를 요청에 함께 보내야 처리하는 방식이다.\n\n은행 자기 화면의 폼에는 이 값이 들어 있지만, evil.example은 **이 값을 모른다.** 쿠키가 붙더라도 위조 요청은 거부된다. 세션 쿠키 방식 웹 앱에는 **필수**다.',
      state: csrfState(
        [...ownBeats(TOKEN), ...forgedBeats(TOKEN)],
        [
          { text: '내 폼: 토큰이 있어 처리', after: 'own-res' },
          { text: '위조 폼: 쿠키는 붙어도 토큰이 없어 거부', after: 'atk-res' },
        ],
        [heldTag(TOKEN)],
      ),
    },
    {
      label: 'Bearer',
      title: 'Authorization 헤더는 자동으로 붙지 않는다',
      body: '**Authorization: Bearer** 헤더는 브라우저가 자동으로 붙이지 않는다. 앱의 코드가 직접 넣어야 하므로, 다른 사이트의 form은 인증 정보를 실을 수 없다 → **CSRF에 강하다.**\n\n대신 토큰을 JS가 다루므로 **XSS에 주의**해야 한다(6-17, 6-21).',
      keyPoint: 'CSRF는 쿠키 \'자동 첨부\'를 악용한다. 자동으로 붙지 않게 하거나(SameSite · Bearer 헤더), 공격자가 모르는 값을 요구한다(CSRF 토큰).',
      state: csrfState(forgedBeats(BEARER), [{ text: '헤더는 자동 첨부되지 않아 401', after: 'atk-res' }], [heldTag(BEARER)]),
    },
  ],
  quiz: [
    {
      q: 'CSRF는 무엇을 악용하는 공격이며, SameSite · CSRF 토큰 · Bearer 헤더는 각각 어떻게 막는가?',
      answer:
        'CSRF는 브라우저가 쿠키를 자동으로 첨부하는 성질을 악용해, 다른 사이트가 만든 요청을 로그인된 사용자의 요청처럼 처리하게 만든다. SameSite=Lax/Strict는 다른 사이트에서 시작된 POST에 쿠키를 붙이지 않고, CSRF 토큰은 공격자가 모르는 난수를 함께 요구하며, Authorization: Bearer 헤더는 자동으로 첨부되지 않아 위조 요청에 인증 정보가 실리지 않는다. 다만 Bearer 방식은 토큰을 JS가 다루므로 XSS에 주의해야 한다.',
      why: 'p.41 방어 표 (원리 · 비고). (Quick Check 문항이 아니라 이 Step의 확인 문제)',
    },
  ],
}
