import { countText, numberFormat } from "@/utils/functions"
import { Box } from "@mui/material"

const SIZE = 360
const RADIUS = 170

function point(angle) {
  return `${SIZE / 2 + RADIUS * Math.cos(angle)},${SIZE / 2 + RADIUS * Math.sin(angle)}`
}

/**
 * Pie of the categories with a positive value; the list is its legend. While one is under the pointer or pinned, the others
 * fade. Under it, the pinned one and the one under the pointer (only one line with `single`, so nothing below moves).
 */
export function CategoryPie({ rows, byAmount, hover, pin, onHover, onPick, single }) {
  const slices = rows.filter(row => row.value > 0)
  const total = slices.reduce((sum, row) => sum + row.value, 0)
  let angle = -Math.PI / 2
  const labels = (single ? [pin ?? hover] : [pin, hover !== pin ? hover : null])
    .map(key => slices.find(row => row.key === key))
    .filter(Boolean)

  return <Box sx={{ userSelect: "none" }}>
    <svg viewBox={`0 0 ${SIZE} ${SIZE}`} style={{ display: "block", width: "100%", cursor: "pointer" }} onMouseLeave={() => onHover(null)}>
      {slices.map(row => {
        const from = angle
        const to = angle += row.value / total * Math.PI * 2
        const faded = (hover !== null || pin !== null) && row.key !== hover && row.key !== pin
        const shared = { key: row.key, fill: row.color, stroke: "#fff", strokeWidth: 1.5, opacity: faded ? 0.3 : 1, onMouseEnter: () => onHover(row.key), onClick: event => onPick(row.key, event) }

        // An arc from a point to itself draws nothing: a single slice is a circle.
        return slices.length === 1
          ? <circle {...shared} cx={SIZE / 2} cy={SIZE / 2} r={RADIUS} />
          : <path {...shared} d={`M${SIZE / 2},${SIZE / 2} L${point(from)} A${RADIUS},${RADIUS} 0 ${to - from > Math.PI ? 1 : 0} 1 ${point(to)} Z`} />
      })}
    </svg>
    <Box sx={{ textAlign: "center", fontSize: ".85rem", color: "#555", minHeight: "1.3rem", mt: ".25rem" }}>
      {labels.map(row => <Box key={row.key} sx={row.key === pin ? { fontWeight: 700, color: "var(--pin)" } : undefined}>
        {row.alias} {row.name} · {byAmount ? numberFormat(row.value, 2, "$") : countText(row)} · {numberFormat(row.share * 100, 1)}%
      </Box>)}
    </Box>
  </Box>
}
