import { FromSelect } from "@/components/Evolution/FromSelect"
import { Pill } from "@/components/OverviewMonth/Pill"
import { BUDGET_COLORS, budgetColor, chartAxis, compactMoney, evolutionCharts, evolutionTicks, MONTH_MARKS, numberFormat, standardDate, logScale, unlogScale, monthLabel } from "@/utils/functions"
import { Box, Typography, useMediaQuery } from "@mui/material"
import { useMemo, useState } from "react"
import { Bar, BarChart, CartesianGrid, Cell, Line, LineChart, ReferenceArea, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts"

/** The titles of the charts, for the one that has nothing up to the month on screen. */
const TITLES = { spent: "Spent and Income", balance: "Balance and Debit", monthly: "Instalments and Budget", owed: "Debts and Loans" }

/** The colour of a month of a series: the budget by its sign; a negative month (a refund) in the colour of the case (green); the series' own otherwise. */
function pointColor(key, value, color) {
  if (key === "budget") {
    return budgetColor(value)
  }

  return value < 0 ? BUDGET_COLORS.positive : color
}

/** The colour of the line where a negative value is: red for the budget, green for the rest. */
function negativeColor(key) {
  return key === "budget" ? BUDGET_COLORS.negative : BUDGET_COLORS.positive
}

/**
 * A gradient along the line that paints green (red, for the budget) the segments that touch a negative month. `points` are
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
 * line, joined to the last real month. `selected` is the month (`YYYY-MM`) chosen by touching any of the charts: each one
 * marks it and its title and legend are of that month. `shown`, the month on screen, is always marked (solid purple line, a
 * band behind the bars) and so is `now` (dotted blue line), with their labels in bold; `selected` (null until a chart is touched) gets a grey mark:
 * on the line charts also over the month on screen; not on the bars, where it would be one band over another. With `log` the Y axis is a log scale (`logScale`), for the charts
 * whose values are very far apart.
 */
function EvolutionChart({ chart, now, shown, selected, onSelect, log, linearNote, phone }) {
  const values = chart.data.flatMap(row => chart.series.map(({ key }) => row[key])).filter(value => value !== null)
  const negative = values.some(value => value < 0)
  const asBars = chart.key === "spent"
  // Bars start at zero; a line goes from its lowest value to its highest one.
  const axis = asBars ? chartAxis(Math.min(0, ...values), Math.max(0, ...values), log) : chartAxis(Math.min(...values), Math.max(...values), log)
  const place = log && axis ? logScale : value => value

  // Each series is split in two: the real months (`key`) and the projected ones (`key_projected`, from the current month on).
  const data = chart.data.map(row => {
    const copy = { ...row }

    chart.series.forEach(({ key }) => {
      // No income is projected.
      const value = key === "income" && row.at > now ? null : row[key]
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

  // The month the title and the legend are of: the chosen one or, where the chart does not reach it, the one on screen.
  const row = data.find(item => item.at === (selected ?? shown)) ?? [...data].reverse().find(item => item.at <= shown) ?? data[data.length - 1]

  // The gradients along each line that has a negative month, one for the real part and one for the projection.
  const negativeKeys = chart.series.filter(({ key }) => chart.data.some(item => item[key] < 0)).map(({ key }) => key)
  const alongId = (key, suffix) => `negative-${chart.key}-${key}${suffix}`
  const gradients = negativeKeys.flatMap(key => ["", "_projected"].map(suffix => {
    const points = data.flatMap((item, index) => item[`${key}${suffix}`] == null ? [] : [[index, item[`${key}_value`] < 0]])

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

  // A month every so many, counted from the last one; fewer where the chart is narrow.
  const narrow = useMediaQuery("(max-width: 1199.95px)")
  const every = Math.ceil(data.length / (phone || narrow ? 6 : 12))
  const todayIndex = data.findIndex(item => item.at === now)
  const shownIndex = data.findIndex(item => item.at === shown)
  const months = evolutionTicks(data.length, every, todayIndex, shownIndex).map(index => data[index].month)
  const tick = ({ x, y, payload }) => {
    const color = payload.value === data[shownIndex]?.month ? MONTH_MARKS.shown : payload.value === data[todayIndex]?.month ? MONTH_MARKS.today : null

    return <text x={x} y={y} dy="0.71em" textAnchor="middle" fontSize={11} fontWeight={color ? 700 : 400} fill={color ?? "#666"}>{payload.value}</text>
  }
  const xAxis = padding => <XAxis dataKey="month" tick={tick} ticks={months} interval={0} padding={padding} />
  // The current month and the one on screen; on the same month only the second one.
  const todayMark = todayIndex >= 0 && now !== shown && <ReferenceLine x={data[todayIndex].month} stroke={MONTH_MARKS.today} strokeWidth={1.5} strokeDasharray="2 3" />
  const yAxis = axis
    ? <YAxis width="auto" tick={{ fontSize: 11 }} interval={0} ticks={axis.ticks} domain={[axis.low, axis.high]} padding={{ top: 6, bottom: asBars ? 0 : 6 }} tickFormatter={position => compactMoney(log ? unlogScale(position) : position)} />
    : <YAxis width="auto" tick={{ fontSize: 11 }} domain={["auto", "auto"]} tickFormatter={compactMoney} />
  const choose = state => {
    const item = data[Number(state?.activeIndex)]

    if (state?.activeIndex != null && item) {
      onSelect(item.at)
    }
  }
  const marked = data.find(item => item.at === selected)
  const events = { data, margin: { top: 8, right: 14, left: 0, bottom: 0 }, onClick: choose, style: { cursor: "pointer" } }
  // Nothing is shown over the chart: the tooltip is only there so that a touch knows its month.
  const tooltip = <Tooltip content={() => null} cursor={false} />

  const plot = asBars
    ? <BarChart {...events} barGap={0} barCategoryGap="10%">
      <CartesianGrid strokeDasharray="3 3" vertical={false} />
      {xAxis()}
      {yAxis}
      {tooltip}
      {shownIndex >= 0 && <ReferenceArea x1={data[shownIndex].month} x2={data[shownIndex].month} fill={MONTH_MARKS.shown} fillOpacity={0.16} />}
      {marked && marked.at !== shown && <ReferenceArea x1={marked.month} x2={marked.month} fill="#000" fillOpacity={0.07} />}
      <ReferenceLine y={0} stroke="#9e9e9e" />
      {todayMark}
      {chart.series.map(({ key, color }) => <Bar key={key} dataKey={`${key}_drawn`} isAnimationActive={false}>
        {data.map(item => {
          const barColor = pointColor(key, item[`${key}_value`], color)

          return item.at > now
            ? <Cell key={item.at} fill={barColor} fillOpacity={0.25} stroke={barColor} strokeDasharray="3 3" />
            : <Cell key={item.at} fill={barColor} />
        })}
      </Bar>)}
    </BarChart>
    : <LineChart {...events}>
      <defs>{gradients}</defs>
      <CartesianGrid strokeDasharray="3 3" vertical={false} />
      {xAxis({ left: 8, right: 8 })}
      {yAxis}
      {tooltip}
      {negative && <ReferenceLine y={0} stroke="#9e9e9e" />}
      {marked && <ReferenceLine x={marked.month} stroke="#000" strokeOpacity={0.07} strokeWidth={12} />}
      {todayMark}
      {shownIndex >= 0 && <ReferenceLine x={data[shownIndex].month} stroke={MONTH_MARKS.shown} strokeWidth={1.5} />}
      {chart.series.map(({ key, label, color }) => <Line key={key} type="monotone" dataKey={key} name={label} stroke={stroke(key, color)} strokeWidth={2} dot={dot(key, color)} activeDot={false} connectNulls={false} isAnimationActive={false} />)}
      {chart.series.map(({ key, label, color }) => <Line key={`${key}_projected`} type="monotone" dataKey={`${key}_projected`} name={label} stroke={stroke(key, color, "_projected")} strokeWidth={2} strokeDasharray="4 4" dot={dot(key, color, "_projected")} activeDot={false} connectNulls={false} isAnimationActive={false} />)}
    </LineChart>

  const money = value => value == null ? "—" : numberFormat(value, 2, "$")
  const legend = [
    ...chart.series.map(({ key, label, color }) => ({ key, label, value: row[`${key}_value`], color: key === "budget" && row[`${key}_value`] != null ? budgetColor(row[`${key}_value`]) : color })),
    ...(asBars ? [["collected", "Collected"], ["debt_payments", "Payments"]].map(([key, label]) => ({ key, label, value: row.at > now ? null : row[key] })) : []),
  ]

  return <Box sx={{ minWidth: 0 }}>
    <Typography variant="subtitle2" sx={{ mb: ".25rem" }}>{chart.title} <Box component="small" sx={{ color: "#777", fontWeight: 400 }}>{row.month}{row.at > now && " · projected"}{linearNote && " · linear"}</Box></Typography>
    <ResponsiveContainer width="100%" height={phone ? 160 : 180}>{plot}</ResponsiveContainer>
    <Box sx={{ display: { xs: "grid", md: "flex" }, gridTemplateColumns: "1fr 1fr", flexWrap: "wrap", justifyContent: "center", gap: { xs: "2px 12px", md: "4px 14px" }, px: ".5rem", fontSize: ".8rem" }}>
      {legend.map(({ key, label, value, color }) => <Box key={key} sx={{ display: "flex", alignItems: "center", gap: "5px" }}>
        {color && <span style={{ width: 10, height: 10, borderRadius: 2, background: color, flex: "none" }} />}
        <span>{label} · {money(value)}</span>
      </Box>)}
    </Box>
  </Box>
}

/**
 * The place of a chart while the history arrives: its title, an empty grid and the room of its legend, so nothing moves when
 * the chart takes it.
 */
function EmptyChart({ chartKey, phone }) {
  // On a phone the legend goes in two columns, and the first chart has four entries.
  const lines = phone && chartKey === "spent" ? 2 : 1

  return <Box sx={{ minWidth: 0 }}>
    <Typography variant="subtitle2" sx={{ mb: ".25rem" }}>{TITLES[chartKey]}</Typography>
    <Box sx={{ height: phone ? 160 : 180, borderBottom: "1px solid #ccc", background: "repeating-linear-gradient(to bottom, #e0e0e0 0 1px, transparent 1px 25%)" }} />
    <Box sx={{ height: lines === 2 ? 30 : 14 }} />
  </Box>
}

/** The charts go two by two on a desktop and in one column on a phone. */
const EVOLUTION_GRID = {
  display: "grid",
  gap: ".75rem 2rem",
  gridTemplateColumns: "minmax(0, 1fr)",
  "@media (min-width: 900px)": {
    gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
  },
}

/**
 * The month by month evolution, with its controls. `history` is `{ loading, error, months }` of `GET /history`; `shown` is the month on screen (`YYYY-MM`). `From`
 * (`localStorage["overviewFrom"]`) is where the charts start; a choice after the month on screen is kept but not used.
 */
export function Evolution({ history, shown, phone, all, log, onAll, onLog }) {
  const [from, setFrom] = useState(() => localStorage.getItem("overviewFrom"))
  // The month chosen in the charts; there is none until one is touched, nor after the one on screen changes.
  const [chosen, setChosen] = useState({ shown, at: null })
  const selected = chosen.shown === shown ? chosen.at : null

  const keys = history.months.map(item => item.month.slice(0, 7))
  const start = from && (from > shown ? shown : from)
  const charts = useMemo(
    () => evolutionCharts(history.months.filter(item => !start || item.month.slice(0, 7) >= start), all ? null : shown),
    [history.months, start, all, shown],
  )
  // Every chart the history has, so that one with nothing in the months asked for says so instead of disappearing.
  const known = useMemo(() => evolutionCharts(history.months).map(chart => chart.key), [history.months])

  function chooseFrom(month) {
    month ? localStorage.setItem("overviewFrom", month) : localStorage.removeItem("overviewFrom")
    setFrom(month)
  }

  function choose(at) {
    setChosen({ shown, at })
  }

  return <>
    <Box sx={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: { xs: "center", md: "flex-start" }, gap: ".5rem", mb: ".75rem" }}>
      <Typography variant="h6" sx={{ mr: { xs: "auto", md: ".75rem" } }}>Evolution</Typography>
      <FromSelect months={keys.filter(key => key <= shown)} value={start} onChange={chooseFrom} />
      <Box sx={{ width: { xs: "100%", md: 0 } }} />
      <Pill options={["Up to month", "All"]} value={!all} onChange={value => onAll(!value)} />
      <Pill options={["Linear", "Log"]} value={!log} onChange={value => onLog(!value)} />
    </Box>
    {history.loading && <Box sx={EVOLUTION_GRID}>{Object.keys(TITLES).map(key => <EmptyChart key={key} chartKey={key} phone={phone} />)}</Box>}
    {history.error && <Typography color="error">Could not load the evolution.</Typography>}
    {!history.loading && !history.error && known.length === 0 && <Typography>Nothing to show.</Typography>}
    <Box sx={EVOLUTION_GRID}>{known.map(key => {
      const chart = charts.find(item => item.key === key)

      return chart
        ? <EvolutionChart key={key} chart={chart} now={standardDate().slice(0, 7)} shown={shown} selected={selected} onSelect={choose} log={log && key !== "balance"} linearNote={log && key === "balance"} phone={phone} />
        : <Box key={key}>
          <Typography variant="subtitle2">{TITLES[key]}</Typography>
          <Typography variant="body2" sx={{ color: "#777", textAlign: "center", py: "3rem" }}>No data up to {monthLabel(`${shown}-01`)}</Typography>
        </Box>
    })}</Box>
  </>
}
