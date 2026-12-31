import { api_url } from "@/env"
import { BUDGET_COLORS, budgetColor, chartAxis, compactMoney, evolutionCharts, numberFormat, standardDate, logScale, unlogScale, monthLabel } from "@/utils/functions"
import { Box, Typography } from "@mui/material"
import axios from "axios"
import { useEffect, useMemo, useState } from "react"
import { useNavigate } from "react-router-dom"
import { Bar, BarChart, CartesianGrid, Cell, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts"

/** One line chart of the evolution; a `null` leaves a gap and the zero line shows when something is negative. */
/** The colour of a month of a line: the budget by its sign; a negative month (a refund) in the colour of the case (green); the line's own otherwise. */
function pointColor(key, value, color) {
  if (key === "budget") {
    return budgetColor(value)
  }

  return value < 0 ? BUDGET_COLORS.positive : color
}

/** The tooltip of a month: every line with its real value, and a note when the month is a projection or a refund. */
function EvolutionTooltip({ active, payload, label, series, projected }) {
  if (!active || !payload?.length) {
    return null
  }

  const row = payload[0].payload

  return <div style={{ background: "#fff", border: "1px solid #ccc", padding: ".5rem .75rem", fontSize: ".85rem" }}>
    <div style={{ fontWeight: 500 }}>{label}{row.at > projected && " · projected"}</div>
    {series.map(({ key, label: name, color }) => {
      const value = row[`${key}_value`]

      return value == null ? null : <div key={key} style={{ color: pointColor(key, value, color) }}>{name} : {numberFormat(value, 2, "$")}{key === "spent" && value < 0 && " · refund"}</div>
    })}
  </div>
}

/** The colour of the line where a negative value is (on a log axis, drawn as its absolute value): red for the budget, green for the rest. */
function negativeColor(key) {
  return key === "budget" ? BUDGET_COLORS.negative : BUDGET_COLORS.positive
}

/**
 * A gradient along the line that paints green (red, for the budget) the segments that touch a negative month: on a log
 * axis a negative value is drawn as its absolute value, and the colour is what says it is negative; on a linear axis it
 * is drawn where it is, and the colour marks it. `points` are
 * `[index, negative]` of the months the line has a value in, in order; the line is as wide as its first and last one.
 */
function negativeGradient(id, key, color, points) {
  const first = points[0][0]
  const width = points[points.length - 1][0] - first || 1
  const stops = []

  points.slice(0, -1).forEach(([index, negative], position) => {
    const [next, nextNegative] = points[position + 1]
    const paint = negative || nextNegative ? negativeColor(key) : color

    stops.push(<stop key={`${index}-a`} offset={(index - first) / width} stopColor={paint} />, <stop key={`${index}-b`} offset={(next - first) / width} stopColor={paint} />)
  })

  return <linearGradient key={id} id={id} x1="0" y1="0" x2="1" y2="0">{stops}</linearGradient>
}

/**
 * One chart. The months after `now` (`YYYY-MM`, the real current month) are a projection and are drawn with a dotted
 * line, joined to the last real month; the legend shows the value of the month on the screen (`shown`). With `log` the
 * Y axis is a log scale (linear up to `LOG_FROM`, logarithmic above), for the charts whose values are very far apart;
 * a negative value is drawn as its absolute value, in another colour. `hovered` is the month (`YYYY-MM`) under the cursor in
 * any of the three charts: every chart marks it with a vertical line and its legend shows the values of that month.
 */
function EvolutionChart({ chart, now, shown, log, hovered, onHover }) {
  const values = chart.data.flatMap(row => chart.series.map(({ key }) => row[key])).filter(value => value !== null)
  // On a log axis a negative value has no place: it is drawn as its absolute value (green, or red for the budget).
  const drawn = log ? values.map(Math.abs) : values
  const negative = !log && values.some(value => value < 0)
  const yAxis = chartAxis(Math.min(...drawn), Math.max(...drawn), log)
  // On a log axis the lines are drawn at the position of their value (`logScale`) and the real value travels in `<key>_value`.
  const place = log && yAxis ? value => logScale(Math.abs(value)) : value => value

  // Each line is split in two: the real months (`key`) and the projected ones (`key_projected`, from the current month on).
  const data = chart.data.map(row => {
    const copy = { ...row }

    chart.series.forEach(({ key }) => {
      const value = row[key]
      copy[`${key}_value`] = value
      copy[key] = value === null ? null : place(value)
      copy[`${key}_drawn`] = copy[key]

      if (row.at >= now) {
        copy[`${key}_projected`] = copy[key]
      }

      if (row.at > now) {
        copy[key] = null
      }
    })

    return copy
  })

  // The gradients along each line that has a negative month, one for the real part and one for the projection: they paint
  // red (the budget) or green (the rest) the segments that touch it, in the same way on a linear and on a log axis.
  const negativeKeys = chart.series.filter(({ key }) => chart.data.some(row => row[key] < 0)).map(({ key }) => key)
  const alongId = (key, suffix) => `negative-${chart.key}-${key}${suffix}`
  const gradients = negativeKeys.flatMap(key => ["", "_projected"].map(suffix => {
    const points = data.flatMap((row, index) => row[`${key}${suffix}`] == null ? [] : [[index, row[`${key}_value`] < 0]])

    return points.length > 1 ? negativeGradient(alongId(key, suffix), key, key === "budget" ? BUDGET_COLORS.positive : chart.series.find(item => item.key === key).color, points) : null
  }))

  function stroke(key, color, suffix = "") {
    return negativeKeys.includes(key) ? `url(#${alongId(key, suffix)})` : color
  }

  // The dots are drawn by hand: on a dotted line they would inherit the dash and come out as broken circles. A real month
  // is a filled dot and a projected one a hollow dot (white centre); the current month is real, so the projected line skips it.
  function dot(key, color, suffix = "") {
    return ({ cx, cy, payload }) => {
      const value = payload[`${key}${suffix}`]

      if (value == null || cx == null || cy == null || (suffix && payload.at <= now)) {
        return null
      }

      const border = pointColor(key, payload[`${key}_value`], color)

      return <circle key={`${key}${suffix}-${payload.month}`} cx={cx} cy={cy} r={3} fill={suffix ? "#fff" : border} stroke={border} strokeWidth={1.5} />
    }
  }

  // The point under the cursor: the library paints it with the colour of the line, which is not the one of the case.
  function activeDot(key, color, suffix = "") {
    return ({ cx, cy, payload }) => {
      if (payload[`${key}${suffix}`] == null || cx == null || cy == null || (suffix && payload.at <= now)) {
        return null
      }

      return <circle key={`${key}${suffix}-active-${payload.month}`} cx={cx} cy={cy} r={5} fill={pointColor(key, payload[`${key}_value`], color)} stroke="#fff" strokeWidth={2} />
    }
  }

  // Spent is a flow (what was spent that month), so it is drawn as bars: a month is a bar, filled when it is real and with a
  // dotted outline when it is a projection; a negative one (a refund) is green. The axis has the zero in it. On a log axis the
  // bar is as tall as the position of its value (`logScale`, linear up to `LOG_FROM`) and a negative one goes up too.
  const asBars = chart.key === "spent"
  const barAxis = chartAxis(Math.min(0, ...drawn), Math.max(0, ...drawn), log)

  const lineAxis = yAxis
    ? <YAxis width="auto" tick={{ fontSize: 12 }} interval={0} ticks={yAxis.ticks} domain={[yAxis.low, yAxis.high]} padding={{ top: 6, bottom: 6 }} tickFormatter={position => compactMoney(log ? unlogScale(position) : position)} />
    : <YAxis width="auto" tick={{ fontSize: 12 }} domain={["auto", "auto"]} tickFormatter={compactMoney} />
  const barsAxis = barAxis
    ? <YAxis width="auto" tick={{ fontSize: 12 }} interval={0} ticks={barAxis.ticks} domain={[barAxis.low, barAxis.high]} padding={{ top: 6, bottom: 0 }} tickFormatter={position => compactMoney(log ? unlogScale(position) : position)} />
    : <YAxis width="auto" tick={{ fontSize: 12 }} domain={["auto", "auto"]} tickFormatter={compactMoney} />

  // The month under the cursor, shared by the three charts: it is marked in each one and its legend shows that month.
  const hoveredRow = hovered ? data.find(row => row.at === hovered) : undefined
  const follow = state => {
    const row = data[Number(state?.activeIndex)]

    onHover(row ? row.at : null)
  }
  const mark = hoveredRow && <ReferenceLine x={hoveredRow.month} stroke="#9e9e9e" />

  const plot = asBars
    ? <BarChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }} onMouseMove={follow} onMouseLeave={() => onHover(null)}>
      <CartesianGrid strokeDasharray="3 3" vertical={false} />
      <XAxis dataKey="month" tick={{ fontSize: 12 }} interval="preserveStartEnd" minTickGap={16} />
      {barsAxis}
      <Tooltip content={<EvolutionTooltip series={chart.series} projected={now} />} cursor={{ fill: "rgba(0, 0, 0, .06)" }} />
      <ReferenceLine y={0} stroke="#9e9e9e" />
      {mark}
      <Bar dataKey="spent_drawn" isAnimationActive={false} maxBarSize={24}>
        {data.map(row => {
          const barColor = pointColor("spent", row.spent_value, chart.series[0].color)

          return row.at > now
            ? <Cell key={row.at} fill={barColor} fillOpacity={0.25} stroke={barColor} strokeDasharray="3 3" />
            : <Cell key={row.at} fill={barColor} />
        })}
      </Bar>
    </BarChart>
    : <LineChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }} onMouseMove={follow} onMouseLeave={() => onHover(null)}>
      <defs>{gradients}</defs>
      <CartesianGrid strokeDasharray="3 3" vertical={false} />
      <XAxis dataKey="month" tick={{ fontSize: 12 }} padding={{ left: 16, right: 16 }} interval="preserveStartEnd" minTickGap={16} />
      {lineAxis}
      <Tooltip content={<EvolutionTooltip series={chart.series} projected={now} />} />
      {negative && <ReferenceLine y={0} stroke="#9e9e9e" />}
      {mark}
      {chart.series.map(({ key, label, color }) => <Line key={key} type="linear" dataKey={key} name={label} stroke={stroke(key, color)} strokeWidth={2} dot={dot(key, color)} activeDot={activeDot(key, color)} connectNulls={false} isAnimationActive={false} />)}
      {chart.series.map(({ key, label, color }) => <Line key={`${key}_projected`} type="linear" dataKey={`${key}_projected`} name={label} stroke={stroke(key, color, "_projected")} strokeWidth={2} strokeDasharray="4 4" dot={dot(key, color, "_projected")} activeDot={activeDot(key, color, "_projected")} connectNulls={false} isAnimationActive={false} />)}
    </LineChart>

  return <Box sx={{ minWidth: 0 }}>
    <Typography variant="subtitle1" sx={{ fontWeight: 500, mb: ".25rem" }}>{chart.title}</Typography>
    <ResponsiveContainer width="100%" height={200}>{plot}</ResponsiveContainer>
    <Box sx={{ display: "flex", flexWrap: "wrap", justifyContent: "center", alignContent: "flex-start", gap: ".25rem 1rem", fontSize: ".85rem", minHeight: "2.9rem" }}>
      {hovered && <span style={{ fontWeight: 700 }}>{monthLabel(`${hovered}-01`)}{hovered > now && " · projected"}</span>}
      {chart.series.map(({ key, label, color }) => {
        // With a month under the cursor, its value (a dash where the chart has none); otherwise the one of the month on the screen.
        const value = hovered
          ? hoveredRow?.[`${key}_value`]
          : [...chart.data].reverse().find(row => row[key] !== null && row.at <= shown)?.[key]
        const refund = hovered && key === "spent" && value < 0 ? " · refund" : ""

        return <Box key={key} sx={{ display: "flex", alignItems: "center", gap: ".4rem" }}>
          <span style={{ width: 10, height: 10, borderRadius: 2, background: key === "budget" && value != null ? budgetColor(value) : color, flex: "none" }} />
          <span>{label}{value != null ? ` · ${numberFormat(value, 2, "$")}` : (hovered ? " · –" : "")}{refund}</span>
        </Box>
      })}
    </Box>
  </Box>
}

/**
 * How the charts are laid out, by the width of the window: on a desktop Spent takes the two columns of the first row and
 * Balance and Debit, and Instalments and Budget go side by side in the next one; one column on a phone.
 */
const EVOLUTION_GRID = {
  display: "grid",
  gap: "1.5rem 1rem",
  gridTemplateColumns: "minmax(0, 1fr)",
  "@media (min-width: 720px)": {
    gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
    "& > :first-of-type": { gridColumn: "span 2" },
  },
}

/** The month by month evolution, asked to `GET /history` when it is first shown. */
export function Evolution({ month, shown, log }) {
  // The month under the cursor in any of the charts (`YYYY-MM`), shared by the three.
  const [hovered, setHovered] = useState(null)
  const navigate = useNavigate()
  const [history, setHistory] = useState({ loading: true, error: false, months: [] })

  useEffect(() => {
    axios.get(`${api_url}/history`, { headers: { Authorization: `Bearer ${localStorage.getItem("token")}` } })
    .then(res => setHistory({ loading: false, error: false, months: res.data.months ?? [] }))
    .catch(err => {
      if (err?.status === 401) {
        localStorage.removeItem("token")
        navigate("/login")
        return
      }

      setHistory({ loading: false, error: true, months: [] })
    })
  }, [])

  const charts = useMemo(() => evolutionCharts(history.months, month), [history.months, month])

  if (history.loading) {
    return <Typography>Loading...</Typography>
  }

  if (history.error) {
    return <Typography color="error">Could not load the evolution.</Typography>
  }

  return charts.length > 0
    ? <Box sx={EVOLUTION_GRID}>{charts.map(chart => <EvolutionChart key={chart.key} chart={chart} now={standardDate().slice(0, 7)} shown={shown} log={log && chart.key !== "balance"} hovered={hovered} onHover={setHovered} />)}</Box>
    : <Typography>Nothing to show.</Typography>
}
