import { numberFormat } from "@/utils/functions"

function text(value, byAmount) {
  return numberFormat(value, byAmount ? 2 : 0, byAmount ? "$" : "")
}

function Delta({ delta, byAmount }) {
  if (delta === null) {
    return null
  }

  if (delta === "new") {
    return "new"
  }

  if (Math.abs(delta) < 0.005) {
    return "="
  }

  return <span className={delta > 0 ? "up" : "down"}>{delta > 0 ? "▲" : "▼"} {text(Math.abs(delta), byAmount)}</span>
}

/** The number of expenses of a row, and its loans when it has them. */
function countText(row) {
  return row.loans ? `${row.count} + ${row.loans} loan${row.loans === 1 ? "" : "s"}` : `${row.count}`
}

/**
 * One row for each category, source or type: name, records, bar, amount, share and the change against the month before.
 * On a phone the bar is behind the row (CSS). With `onHover` and `onPick` the rows follow the pie.
 */
export function CompareList({ title, big, rows, byAmount, month, previousMonth, hover = null, pin = null, onHover, onPick }) {
  return <div className="compare" onMouseLeave={onHover && (() => onHover(null))}>
    <div className="compare-row compare-head">
      <span className={big ? "compare-title big" : "compare-title"}>{title}</span>
      <span className="track" />
      <span className="value">{month}</span>
      <span />
      <span className="delta">{previousMonth && `vs ${previousMonth}`}</span>
    </div>
    {rows.map(row => <div
      key={row.key}
      className={["compare-row", row.value === 0 && "zero", onPick && "pickable", row.key === pin ? "pinned" : row.key === hover && "hovered"].filter(Boolean).join(" ")}
      onMouseEnter={onHover && (() => onHover(row.key))}
      onClick={onPick && (event => onPick(row.key, event))}
    >
      <span className="name">{row.alias} {row.name} {(byAmount || row.loans > 0) && <small>· {countText(row)}</small>}</span>
      <span className="track">{row.value !== 0 && <i className={row.value < 0 ? "negative" : undefined} style={{ width: `${row.bar * 100}%`, background: row.color }} />}</span>
      <span className={row.value < 0 ? "value negative-text" : "value"}>{text(row.value, byAmount)}</span>
      <span className="share">{row.share !== null && `${numberFormat(row.share * 100, 1)}%`}</span>
      <span className="delta"><Delta delta={row.delta} byAmount={byAmount} /></span>
    </div>)}
  </div>
}
