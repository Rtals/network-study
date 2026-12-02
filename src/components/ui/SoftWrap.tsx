import { Fragment } from 'react'

/**
 * 긴 코드 · 주소 · SQL을 좁은 칸에 보여 줄 때, 단어 중간이 아니라 기호(/ ? & . = ( , ;) 뒤에서 줄이 바뀌게 한다.
 * 글자는 그대로이고 줄바꿈 후보(<wbr>)만 끼워 넣는다. 그래도 넘치면 overflow-wrap: anywhere가 마지막으로 자른다.
 */
export function SoftWrap({ text }: { text: string }) {
  const parts = text.split(/(?<=[/?&.=(,;])/)
  return (
    <>
      {parts.map((p, i) => (
        <Fragment key={i}>
          {p}
          {i < parts.length - 1 && <wbr />}
        </Fragment>
      ))}
    </>
  )
}
