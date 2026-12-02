/**
 * 6-23 공격 실습 ④ SQL Injection (Week06 p.42).
 * 가짜 users 표와 아주 작은 SQL 해석기(따옴표 · -- 주석 · AND/OR/NOT · = 비교 · 괄호)로
 * 문자열을 이어 붙인 쿼리와 파라미터 바인딩의 차이를 계산한다.
 * 완전한 가짜 시뮬레이션이다. 실제 DB · eval을 쓰지 않는다.
 */

export type UserRow = { id: string; pw: string; role: string }

// 보충: 가짜 users 표와 예시 비밀번호 (강의자료에 없는 값)
export const USERS: UserRow[] = [
  { id: 'admin', pw: 'Adm!n#2026', role: 'admin' },
  { id: 'kim', pw: 'inu1234', role: 'student' },
]

/** p.42 공격 입력 */
export const INJECTION = "admin' --"
// 보충: 또 다른 고전적인 입력
export const OR_TRUE = "' OR '1'='1' --"

/** p.42 취약한 코드: q = f"SELECT * FROM users WHERE id='{uid}' AND pw='{pw}'" */
export const concatQuery = (uid: string, pw: string) => `SELECT * FROM users WHERE id='${uid}' AND pw='${pw}'`

/** p.42 안전한 코드: 파라미터 바인딩 */
export const BOUND_SQL = 'SELECT id, pw_hash FROM users WHERE id = ?'

/* ── 토큰화 ── */

type Tok =
  | { t: 'ident'; v: string; at: number }
  | { t: 'str'; v: string; at: number }
  | { t: 'num'; v: string; at: number }
  | { t: 'op'; v: string; at: number }

export type Lexed = { toks: Tok[]; /** 주석(--)이 시작되는 위치. 없으면 -1 */ commentAt: number; error?: string }

export function lex(sql: string): Lexed {
  const toks: Tok[] = []
  let i = 0
  while (i < sql.length) {
    const c = sql[i]
    if (/\s/.test(c)) {
      i++
    } else if (c === '-' && sql[i + 1] === '-') {
      return { toks, commentAt: i }
    } else if (c === "'") {
      let v = ''
      let j = i + 1
      for (;;) {
        if (j >= sql.length) return { toks, commentAt: -1, error: '닫히지 않은 따옴표' }
        if (sql[j] === "'" && sql[j + 1] === "'") {
          v += "'"
          j += 2
        } else if (sql[j] === "'") break
        else v += sql[j++]
      }
      toks.push({ t: 'str', v, at: i })
      i = j + 1
    } else if (/[A-Za-z_*]/.test(c)) {
      let j = i
      while (j < sql.length && /[A-Za-z0-9_*]/.test(sql[j])) j++
      toks.push({ t: 'ident', v: sql.slice(i, j), at: i })
      i = j
    } else if (/\d/.test(c)) {
      let j = i
      while (j < sql.length && /\d/.test(sql[j])) j++
      toks.push({ t: 'num', v: sql.slice(i, j), at: i })
      i = j
    } else if (sql.startsWith('<>', i) || sql.startsWith('!=', i)) {
      toks.push({ t: 'op', v: '<>', at: i })
      i += 2
    } else if ('=(),;'.includes(c)) {
      if (c === ';') return { toks, commentAt: -1, error: '여러 문장(;)은 지원하지 않음' }
      toks.push({ t: 'op', v: c, at: i })
      i++
    } else {
      return { toks, commentAt: -1, error: `알 수 없는 문자 ${c}` }
    }
  }
  return { toks, commentAt: -1 }
}

/* ── WHERE 식 해석 (재귀 하강) ── */

type Expr =
  | { k: 'or' | 'and'; a: Expr; b: Expr }
  | { k: 'not'; a: Expr }
  | { k: 'eq' | 'ne'; a: Expr; b: Expr }
  | { k: 'col'; name: string }
  | { k: 'lit'; v: string }

class Parser {
  private i = 0
  private toks: Tok[]
  constructor(toks: Tok[]) {
    this.toks = toks
  }
  private peek = () => this.toks[this.i]
  private kw = (w: string) => {
    const t = this.peek()
    if (t?.t === 'ident' && t.v.toUpperCase() === w) {
      this.i++
      return true
    }
    return false
  }
  private expect(w: string) {
    if (!this.kw(w)) throw new Error(`${w}가 와야 함`)
  }
  /** SELECT … FROM users WHERE <식> */
  query(): Expr {
    this.expect('SELECT')
    while (this.peek() && !(this.peek()!.t === 'ident' && this.peek()!.v.toUpperCase() === 'FROM')) this.i++
    this.expect('FROM')
    if (!this.kw('USERS')) throw new Error('users 표만 있음')
    this.expect('WHERE')
    const e = this.or()
    if (this.peek()) throw new Error('식 뒤에 남는 글자가 있음')
    return e
  }
  private or(): Expr {
    let a = this.and()
    while (this.kw('OR')) a = { k: 'or', a, b: this.and() }
    return a
  }
  private and(): Expr {
    let a = this.not()
    while (this.kw('AND')) a = { k: 'and', a, b: this.not() }
    return a
  }
  private not(): Expr {
    if (this.kw('NOT')) return { k: 'not', a: this.not() }
    return this.cmp()
  }
  private cmp(): Expr {
    const a = this.atom()
    const t = this.peek()
    if (t?.t === 'op' && (t.v === '=' || t.v === '<>')) {
      this.i++
      return { k: t.v === '=' ? 'eq' : 'ne', a, b: this.atom() }
    }
    return a
  }
  private atom(): Expr {
    const t = this.peek()
    if (!t) throw new Error('식이 끝나 버림')
    this.i++
    if (t.t === 'str' || t.t === 'num') return { k: 'lit', v: t.v }
    if (t.t === 'op' && t.v === '(') {
      const e = this.or()
      const close = this.peek()
      if (close?.t !== 'op' || close.v !== ')') throw new Error(') 가 와야 함')
      this.i++
      return e
    }
    if (t.t === 'ident' && ['id', 'pw', 'pw_hash', 'role'].includes(t.v.toLowerCase())) return { k: 'col', name: t.v.toLowerCase() }
    if (t.t === 'ident' && ['TRUE', 'FALSE'].includes(t.v.toUpperCase())) return { k: 'lit', v: t.v.toUpperCase() === 'TRUE' ? '1' : '0' }
    throw new Error(`알 수 없는 낱말 ${t.v}`)
  }
}

const value = (e: Expr, row: UserRow): string => {
  if (e.k === 'col') return e.name === 'id' ? row.id : e.name === 'role' ? row.role : row.pw
  if (e.k === 'lit') return e.v
  return truthy(e, row) ? '1' : '0'
}
/** 맨 글자도 조건이 될 수 있다 ('1'은 참, ''·'0'은 거짓) */
function truthy(e: Expr, row: UserRow): boolean {
  switch (e.k) {
    case 'or':
      return truthy(e.a, row) || truthy(e.b, row)
    case 'and':
      return truthy(e.a, row) && truthy(e.b, row)
    case 'not':
      return !truthy(e.a, row)
    case 'eq':
      return value(e.a, row) === value(e.b, row)
    case 'ne':
      return value(e.a, row) !== value(e.b, row)
    default: {
      const v = value(e, row)
      return v !== '' && v !== '0'
    }
  }
}

export type QueryRun = { rows: UserRow[]; commentAt: number; error?: string }

/** 문자열 SQL 하나를 가짜 users 표에 실행한다 */
export function runSql(sql: string): QueryRun {
  const lx = lex(sql)
  if (lx.error) return { rows: [], commentAt: lx.commentAt, error: lx.error }
  try {
    const where = new Parser(lx.toks).query()
    return { rows: USERS.filter((r) => truthy(where, r)), commentAt: lx.commentAt }
  } catch (e) {
    return { rows: [], commentAt: lx.commentAt, error: (e as Error).message }
  }
}

/* ── 로그인 ── */

export type LoginMode = 'concat' | 'bound'
export type LoginResult = {
  /** 화면에 보여 줄 SQL */
  sql: string
  /** 바인딩일 때 함께 보내는 값 */
  params?: string[]
  /** sql에서 주석이 시작되는 위치 (-1이면 없음) */
  commentAt: number
  status: 200 | 401 | 500
  /** 로그인된 사용자 */
  user?: UserRow
  /** 비밀번호 검사 없이 들어갔는가 */
  bypass: boolean
  rowCount: number
  reason: string
}

export function login(uid: string, pw: string, mode: LoginMode): LoginResult {
  if (mode === 'bound') {
    // 입력은 '값'으로만 비교된다: id 칸 전체가 하나의 id 문자열
    const row = USERS.find((r) => r.id === uid)
    const ok = !!row && row.pw === pw
    return {
      sql: BOUND_SQL,
      params: [uid],
      commentAt: -1,
      status: ok ? 200 : 401,
      user: ok ? row : undefined,
      bypass: false,
      rowCount: row ? 1 : 0,
      reason: ok ? `${row!.id} 계정으로 로그인` : row ? '비밀번호 불일치 → 로그인 실패' : '그런 id 없음 → 로그인 실패',
    }
  }
  const sql = concatQuery(uid, pw)
  const run = runSql(sql)
  if (run.error) return { sql, commentAt: run.commentAt, status: 500, bypass: false, rowCount: 0, reason: `SQL 문법 오류 (${run.error})` }
  const user = run.rows[0]
  if (!user) return { sql, commentAt: run.commentAt, status: 401, bypass: false, rowCount: 0, reason: '일치하는 행 없음 → 로그인 실패' }
  const bypass = !(user.id === uid && user.pw === pw)
  return { sql, commentAt: run.commentAt, status: 200, user, bypass, rowCount: run.rows.length, reason: bypass ? `비밀번호 검사 없이 ${user.id} 계정으로 로그인` : `${user.id} 계정으로 로그인` }
}
