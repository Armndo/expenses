import { api_url, env_name } from "@/env"
import { MonthPicker } from "@/components"
import { Evolution } from "@/components/Evolution/Evolution"
import { CategoryPie } from "@/components/OverviewMonth/CategoryPie"
import { CompareList } from "@/components/OverviewMonth/CompareList"
import { Pill } from "@/components/OverviewMonth/Pill"
import { CHIP_COLORS, compareRows, monthLabel, numberFormat, overviewMonth, standardDate } from "@/utils/functions"
import { ChevronLeft, ChevronRight } from "@mui/icons-material"
import { Box, Button, Card, Chip, Tab, Tabs, Tooltip, Typography, useMediaQuery } from "@mui/material"
import axios from "axios"
import { useEffect, useRef, useState } from "react"
import { useNavigate } from "react-router-dom"
import "./OverviewView.css"

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"]

function money(value) {
  return numberFormat(value, 2, "$")
}

/** `YYYY-MM` of the month `by` months away from `key`. */
function addMonths(key, by) {
  const [year, month] = key.split("-").map(Number)

  return standardDate(new Date(year, month - 1 + by, 1)).slice(0, 7)
}

function signColor(value) {
  return value < 0 ? "#c62828" : "#2e7d32"
}

/**
 * A chip of the header: filled with `background`, or outlined in `color`. It has no label, so its tooltip says what it is;
 * on a touch screen a tap shows it.
 */
function Figure({ title, label, background, color }) {
  return <Tooltip title={title} enterTouchDelay={0} leaveTouchDelay={3000}>
    <Chip size="small" variant={background ? "filled" : "outlined"} sx={background ? { background } : { color, borderColor: color }} label={label} />
  </Tooltip>
}

/**
 * The figures of the month, as chips in one row: spent and its change against the month before, income and what is left of
 * it, what paid debts, what was collected back, and the budget (what was carried and what is left).
 */
function Figures({ summary, previous, previousKey }) {
  const net = summary.income - summary.spent
  const change = previous && summary.spent - previous.spent
  const same = previous && Math.abs(change) < 0.005
  const percent = previous && Math.abs(previous.spent) >= 0.005 ? ` (${numberFormat(Math.abs(change / previous.spent) * 100, 0)}%)` : ""
  const [year, month] = previousKey.split("-").map(Number)
  // The year is only said when it is not the one of the month on screen (January against December).
  const previousName = month === 12 ? `${MONTHS[month - 1]} ${year}` : MONTHS[month - 1]
  const some = value => Math.abs(value ?? 0) >= 0.005
  // `summary-chips` is the class of the chips of the main view (smaller and closer on a phone, in `MainView.css`).
  const row = { display: "flex", flexWrap: "wrap", gap: ".5rem" }

  return <Box className="summary-chips" sx={row}>
    <Figure title="Spent" label={money(summary.spent)} background={CHIP_COLORS.spent} />
    {/* With nothing to compare with the chip stays, so that the others do not move. */}
    {previous
      ? <Figure title={same ? `Same as ${previousName}` : `Against ${previousName}`} color={same ? "#757575" : change > 0 ? "#c62828" : "#2e7d32"}
        label={same ? "= (0%)" : `${change > 0 ? "▲" : "▼"} ${money(Math.abs(change))}${percent}`} />
      : <Figure title={`Nothing to compare with in ${previousName}`} color="#757575" label="—" />}
    <Figure title="Income" label={money(summary.income)} background={CHIP_COLORS.debit} />
    <Figure title="Net" label={`${net > 0 ? "+" : ""}${money(net)}`} color={signColor(net)} />
    {some(summary.debt_payments) && <Figure title="Debt payments" label={money(summary.debt_payments)} background={CHIP_COLORS.debtPaid} />}
    {some(summary.collected) && <Figure title="Collected" label={money(summary.collected)} background={CHIP_COLORS.collected} />}
    {summary.budget_left != null && some(summary.budget_carry) && <Figure title="Budget carried over from the previous months" label={money(summary.budget_carry)} color={signColor(summary.budget_carry)} />}
    {summary.budget_left != null && <Figure title="Budget" label={money(summary.budget_left)} background={summary.budget_left < 0 ? CHIP_COLORS.budgetOver : CHIP_COLORS.budget} />}
  </Box>
}

export function OverviewView() {
  const navigate = useNavigate()
  const phone = useMediaQuery("(max-width: 899.95px)")
  // The month on screen is shared with the main view (`localStorage["date"]`).
  const [date, setDate] = useState(() => localStorage.getItem("date") ?? standardDate())
  const [state, setState] = useState({ loading: true, error: false, data: null, previous: null, month: null })
  const [byAmount, setByAmount] = useState(() => localStorage.getItem("byAmount") !== "false")
  const [tab, setTab] = useState(() => localStorage.getItem("overviewTab") === "evolution" ? "evolution" : "month")
  const [evolutionAll, setEvolutionAll] = useState(() => localStorage.getItem("evolutionAll") === "true")
  const [evolutionLog, setEvolutionLog] = useState(() => localStorage.getItem("evolutionLog") === "true")
  const [hover, setHover] = useState(null)
  const [pin, setPin] = useState(null)
  const [showIdle, setShowIdle] = useState(false)

  // What has already been asked, kept while the screen is open (nothing is saved from here): a month and the history are
  // asked once. A request that fails is forgotten, so it is asked again.
  const months = useRef(new Map())
  const [history, setHistory] = useState({ loading: true, error: false, months: [] })
  const historyAsked = useRef(false)

  const key = date.slice(0, 7)
  const previousKey = addMonths(key, -1)

  function fail(error) {
    if (error?.response?.status === 401) {
      localStorage.removeItem("token")
      navigate("/login")
      return
    }

    setState(prev => ({ ...prev, loading: false, error: true }))
  }

  useEffect(() => {
    if (localStorage.getItem("token") === null) {
      navigate("/login")
      return
    }

    // An answer that arrives after the month changed is dropped.
    let current = true
    const get = month => {
      if (!months.current.has(month)) {
        const request = axios.get(`${api_url}/data`, { headers: { Authorization: `Bearer ${localStorage.getItem("token")}` }, params: { date: `${month}-02` } })
        months.current.set(month, request)
        request.catch(() => months.current.delete(month))
      }

      return months.current.get(month)
    }

    setState(prev => ({ ...prev, loading: true, error: false }))

    Promise.all([get(key), get(previousKey)])
    .then(([res, before]) => current && setState({ loading: false, error: false, data: res.data, previous: before.data, month: key }))
    .catch(error => current && fail(error))

    return () => { current = false }
  }, [key])

  // The history does not depend on the month: it is asked on entering, so on a phone the evolution is ready when its tab is touched.
  const showEvolution = !phone || tab === "evolution"

  useEffect(() => {
    if (historyAsked.current || localStorage.getItem("token") === null) {
      return
    }

    historyAsked.current = true
    setHistory({ loading: true, error: false, months: [] })
    axios.get(`${api_url}/history`, { headers: { Authorization: `Bearer ${localStorage.getItem("token")}` } })
    .then(res => setHistory({ loading: false, error: false, months: res.data.months ?? [] }))
    .catch(error => {
      historyAsked.current = false

      if (error?.response?.status === 401) {
        localStorage.removeItem("token")
        navigate("/login")
        return
      }

      setHistory({ loading: false, error: true, months: [] })
    })
  }, [])

  function selectMonth(year, month) {
    const selected = `${year}-${String(month + 1).padStart(2, "0")}-02`

    localStorage.setItem("date", selected)
    setDate(selected)
  }

  function step(by) {
    const [year, month] = addMonths(key, by).split("-").map(Number)

    selectMonth(year, month - 1)
  }

  /** Back to the current month, without the arrows or the calendar. */
  function goToday() {
    const now = new Date()

    selectMonth(now.getFullYear(), now.getMonth())
  }

  function remember(name, value, set) {
    localStorage.setItem(name, value)
    set(value)
  }

  // A click pins a category, moves the pin or takes it away; the second one of a double click does not count.
  function pick(row, event) {
    if (event.detail > 1) {
      return
    }

    setPin(pin === row ? null : row)
    setHover(pin === row ? null : row)
  }

  const { data } = state
  const range = data?.range && { min: data.range.first.slice(0, 7), max: data.range.last.slice(0, 7) }
  // What is on screen is of `state.month`, which is behind `key` while the new month loads.
  const shownKey = state.month ?? key
  // The header changes with the figures, once the answer is here; a month that fails is still named.
  const headerKey = state.error ? key : shownKey
  const [year, month] = headerKey.split("-").map(Number)
  const before = addMonths(shownKey, -1)
  const compare = Boolean(data?.range) && before >= data.range.first.slice(0, 7)
  const now = data && overviewMonth(data)
  const last = compare ? overviewMonth(state.previous) : null
  const list = name => compareRows(now[name], last && last[name], byAmount)
  const columns = { byAmount, month: monthLabel(`${shownKey}-01`), previousMonth: compare ? monthLabel(`${before}-01`) : "" }
  const showMonth = !phone || tab === "month"
  // On entering nothing is filled in until every request is here: the month, the one before and the history.
  const entering = history.loading || (state.loading && !data)

  function monthSection() {
    const categories = list("categories")
    const rows = showIdle ? [...categories.rows, ...categories.idle] : categories.rows
    const sources = list("sources")
    const types = list("types")

    return <>
      <Box sx={{ display: "flex", justifyContent: { xs: "center", md: "flex-start" }, mt: "12px" }}>
        <Pill options={["By Amount", "By Expenses"]} value={byAmount} onChange={value => remember("byAmount", value, setByAmount)} />
      </Box>
      <div className="categories">
        <div>
          <Typography variant="h6" sx={{ display: { md: "none" }, mt: ".5rem" }}>Categories</Typography>
          <CompareList title="Categories" big rows={rows} hover={hover} pin={pin} onHover={setHover} onPick={pick} {...columns} />
          {categories.idle.length > 0 && <Button size="small" color="inherit" onClick={() => setShowIdle(!showIdle)} sx={{ textTransform: "none", color: "#666" }}>
            {showIdle ? "▾ Hide" : "▸"} {categories.idle.length} without expenses
          </Button>}
        </div>
        <div className="pie">
          <CategoryPie rows={categories.rows} byAmount={byAmount} hover={hover} pin={pin} onHover={setHover} onPick={pick} single={phone} />
        </div>
      </div>
      <Typography variant="h6" sx={{ mt: "1rem" }}>Sources</Typography>
      {now.missing.length > 0 && <Typography variant="caption" color="error">
        Left out, with no exchange rate: {now.missing.map(source => `${source.name} (${source.currency})`).join(", ")}.
      </Typography>}
      <div className="sources">
        <CompareList title="By Source" rows={sources.rows} {...columns} />
        <CompareList title="By Type" rows={types.rows} {...columns} />
      </div>
    </>
  }

  // Until everything arrives the screen keeps its shape under the blur, empty, as the table of the main view does.
  function emptySection() {
    const nothing = <Typography variant="h6" sx={{ textAlign: "center", my: "2rem" }}>No expenses.</Typography>

    return <>
      <Box sx={{ display: "flex", justifyContent: { xs: "center", md: "flex-start" }, mt: "12px" }}>
        <Pill options={["By Amount", "By Expenses"]} value={byAmount} onChange={value => remember("byAmount", value, setByAmount)} />
      </Box>
      <Typography variant="h6" sx={{ mt: ".5rem" }}>Categories</Typography>
      {nothing}
      <Typography variant="h6" sx={{ mt: "1rem" }}>Sources</Typography>
      {nothing}
    </>
  }

  return <Box className="overview-page" sx={{ p: "1rem" }}>
    {/* The blur of the main view; what was on screen stays under it until the new month arrives. The history is only asked
        on entering, so the first load waits for it too. */}
    {(state.loading || history.loading) && <div className="expenses-loading"><div><Typography variant="h6">Loading...</Typography></div></div>}
    {/* The same margin, width and padding as the card of the main view. */}
    <Card elevation={5} sx={{ borderRadius: "1rem", p: "1rem" }}>
      <Box sx={{ display: "flex", flexDirection: "column", alignItems: "flex-start", gap: ".5rem", borderBottom: "1px solid #eee", pb: ".75rem" }}>
        <Box sx={{ display: "flex", alignItems: "center", flexWrap: "wrap", gap: { xs: ".25rem", sm: ".5rem" } }}>
          <Button size="small" color="secondary" variant="contained" aria-label="Previous month" sx={{ minWidth: 0, px: 1, height: 30 }} onClick={() => step(-1)} disabled={Boolean(range) && key <= range.min}><ChevronLeft fontSize="small" /></Button>
          <MonthPicker year={year} month={month - 1} min={range?.min} max={range?.max} onSelect={selectMonth} />
          <Button size="small" color="secondary" variant="contained" aria-label="Next month" sx={{ minWidth: 0, px: 1, height: 30 }} onClick={() => step(1)} disabled={Boolean(range) && key >= range.max}><ChevronRight fontSize="small" /></Button>
          {headerKey !== standardDate().slice(0, 7) && <Button size="small" color="secondary" variant="outlined" aria-label="Go to the current month" sx={{ minWidth: 0, px: 1.25, height: 30 }} onClick={goToday}>Today</Button>}
          {/* Where the main view has `Overview`, so everything stays in the same place on both screens. */}
          <Button size="small" color="primary" variant="contained" sx={{ height: 30 }} onClick={() => navigate("/")}>Records</Button>
          {headerKey >= standardDate().slice(0, 7) && <Chip size="small" variant="outlined" label={headerKey === standardDate().slice(0, 7) ? "in progress" : "projected"} />}
          {env_name && <Chip size="small" label={env_name} sx={{ background: "#c62828", color: "#fff", fontWeight: 500 }} />}
        </Box>
        {!entering && data?.summary && <Figures summary={data.summary} previous={compare ? state.previous.summary : null} previousKey={before} />}
      </Box>
      {phone && <Tabs value={tab} onChange={(event, value) => remember("overviewTab", value, setTab)} variant="fullWidth">
        <Tab label="Month" value="month" />
        <Tab label="Evolution" value="evolution" />
      </Tabs>}
      {state.error && <Typography color="error" sx={{ mt: "1rem" }}>Could not load the month.</Typography>}
      {showMonth && !entering && data && !state.error && monthSection()}
      {showMonth && entering && !state.error && emptySection()}
      {showEvolution && <Box sx={{ borderTop: { md: "1px solid #eee" }, mt: "1rem", pt: { md: ".75rem" } }}>
        <Evolution history={entering ? { loading: true, error: false, months: [] } : history} shown={key} phone={phone} all={evolutionAll} log={evolutionLog} onAll={value => remember("evolutionAll", value, setEvolutionAll)} onLog={value => remember("evolutionLog", value, setEvolutionLog)} />
      </Box>}
    </Card>
  </Box>
}
