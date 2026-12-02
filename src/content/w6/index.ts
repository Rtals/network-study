import type { Week } from '../types'
import { authnAuthz } from './authn-authz'
import { certificateChain } from './certificate-chain'
import { cookieAttributes } from './cookie-attributes'
import { cookieSession } from './cookie-session'
import { hashSignature } from './hash-signature'
import { httpVsHttps } from './http-vs-https'
import { jwtAnatomy } from './jwt-anatomy'
import { jwtVerify } from './jwt-verify'
import { accessRefresh } from './access-refresh'
import { tokenStorage } from './token-storage'
import { oauthPkce } from './oauth-pkce'
import { apikeyAuthz } from './apikey-authz'
import { idor } from './idor'
import { xss } from './xss'
import { csrf } from './csrf'
import { sqlInjection } from './sql-injection'
import { rateLimit } from './rate-limit'
import { headersSecrets } from './headers-secrets'
import { loginFlow } from './login-flow'
import { mfaOtp } from './mfa-otp'
import { passwordStorage } from './password-storage'
import { securityMap } from './security-map'
import { symmetricPublicKey } from './symmetric-public-key'
import { tlsHandshake } from './tls-handshake'
import { tlsLimits } from './tls-limits'

export const w6: Week = {
  id: 'w6',
  no: 6,
  title: 'Authentication & Web Security',
  // TODO: 강의자료의 "오늘의 질문"과 Learning Objectives로 채우기
  question: 'Week 5의 API는 누구든 호출할 수 있었다 → 누가, 어떤 통로로, 무엇을 하는지 통제한다',
  objectives: [],
  source: 'Week06_Authentication_Web_Security_Revised.pdf',
  steps: [securityMap, httpVsHttps, symmetricPublicKey, hashSignature, certificateChain, tlsHandshake, tlsLimits, authnAuthz, mfaOtp, passwordStorage, loginFlow, cookieSession, cookieAttributes, jwtAnatomy, jwtVerify, accessRefresh, tokenStorage, oauthPkce, apikeyAuthz, idor, xss, csrf, sqlInjection, rateLimit, headersSecrets],
}
