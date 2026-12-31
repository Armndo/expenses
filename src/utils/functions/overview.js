import { monthlyShare } from "./monthlyShare"
import { isCard } from "./sourceKind"

/*
 * Data of the Overview: by category (bars and pie, the mirror of `domain/Overview.kt` in the app) and the month by
 * month evolution (`GET /history`, the mirror of `domain/Evolution.kt`).
 */

/** Colour of the chips under the title of the month; the lines of the evolution charts use the same ones. */
export const CHIP_COLORS = {
  spent: "#c0c0c0",
  debit: "#c8e6c9",
  debt: "#ffcdd2",
  instalments: "#bdbaff",
  recurring: "#f0b0d8",       // between the expenses and the instalments in the table
  peopleDebts: "#ffb74d",     // the debts to people: what is owed to them (not `debt`, which is what the cards owe)
  debtPaid: "#f2d26b",        // what has been paid of them: the rows of those expenses (`td.debt`) and their chips
  lent: "#a5d5e8",            // what is owed to the user: the loans and its chips
  collected: "#8fd6c4",       // what arrives from those who owe: its rows (`td.collected`) and its chips
  lastMonthOwed: "#ef9a9a",   // the red of the "Last month owed" chip of a card
  lastMonthPaid: "#c5e1a5",   // the acid green of the "Last month paid" chip of a card
  balance: "#bbdefb",
  budget: "#a5d6a7",
  budgetOver: "#ef9a9a",
}

/** Colours of the sources in the Sources tab, by the position of each one in the list (so they do not change from month to month). */
const SOURCE_COLORS = ["#90caf9", "#a5d6a7", "#ffcc80", "#ce93d8", "#80cbc4", "#f48fb1", "#e6ee9c", "#b0bec5", "#ffab91", "#9fa8da"]

/** The colours of the split in the Sources tab: credit (like the Credit chip), debit (like the Debit chip) and instalments. */
export const SPLIT_COLORS = { credit: "#e1bee7", debit: "#d7ccc8", recurring: CHIP_COLORS.recurring, debts: CHIP_COLORS.debtPaid, instalments: CHIP_COLORS.instalments, lent: CHIP_COLORS.lent }

/**
 * The month's spending by source, from the `GET /data` sources and the exchange rates, in pesos (a source in another currency
 * counts with its rate, and one with no rate is left out and listed in `missing`, as the `summary` does). `items` have the
 * keys of a category (`expenses_count`, `expenses_sum_amount`, `alias`, `color`) so `overviewBars` and `overviewSlices` draw
 * them; `split` is how much of the total went to credit (what the cards billed in full), debit (what the debit accounts paid in
 * full) and instalments (the share of the month, on any source), each with its `share`; `top` is the source with the most.
 */
export function overviewSources(sources, rates) {
  const sum = values => values.reduce((total, value) => total + value, 0)
  const items = []
  const missing = []
  const split = { credit: 0, debit: 0, recurring: 0, debts: 0, instalments: 0, lent: 0 }
  const counts = { credit: 0, debit: 0, recurring: 0, debts: 0, instalments: 0, lent: 0 }

  sources.forEach((source, index) => {
    const cash = sum(source.expenses.map(expense => expense.amount))
    const recurring = sum((source.recurring ?? []).map(expense => expense.amount))
    // What the expenses that pay a debt cost (they are spending: the debt itself is not).
    const debts = sum((source.debts ?? []).map(expense => expense.amount))
    const instalments = sum(source.instalments.map(item => monthlyShare(item)))
    // What was lent from it is spending too (what is collected is taken off `Spent`, not off a source).
    const lent = sum((source.loans ?? []).map(loan => loan.amount))
    const count = source.expenses.length + (source.recurring ?? []).length + (source.debts ?? []).length + source.instalments.length + (source.loans ?? []).length
    const rate = source.currency === "MXN" ? 1 : rates?.[source.currency]

    if (count === 0) {
      return
    }

    if (!rate) {
      missing.push(source)

      return
    }

    split[isCard(source) ? "credit" : "debit"] += cash * rate
    split.recurring += recurring * rate
    split.debts += debts * rate
    split.instalments += instalments * rate
    split.lent += lent * rate
    counts.lent += (source.loans ?? []).length
    counts[isCard(source) ? "credit" : "debit"] += source.expenses.length
    counts.recurring += (source.recurring ?? []).length
    counts.debts += (source.debts ?? []).length
    counts.instalments += source.instalments.length

    items.push({
      id: source.id,
      name: source.name,
      alias: isCard(source) ? "💳" : "💵",
      color: SOURCE_COLORS[index % SOURCE_COLORS.length],
      disabled: Boolean(source.disabled),
      expenses_count: count,
      expenses_sum_amount: Math.round((cash + recurring + debts + instalments + lent) * rate * 100) / 100,
    })
  })

  const total = split.credit + split.debit + split.recurring + split.debts + split.instalments + split.lent
  const share = value => total > 0 ? value / total : 0
  const top = [...items].sort((a, b) => b.expenses_sum_amount - a.expenses_sum_amount)[0] ?? null

  const types = [["credit", "Credit", "💳"], ["debit", "Debit", "💵"], ["recurring", "Recurring", "🔁"], ["debts", "Debts", "🤝"], ["instalments", "Instalments", "📆"], ["lent", "Loans", "💸"]].map(([key, name, alias]) => ({
    id: key,
    name,
    alias,
    color: SPLIT_COLORS[key],
    expenses_count: counts[key],
    expenses_sum_amount: Math.round(split[key] * 100) / 100,
  }))

  return {
    items,
    types,
    missing,
    top,
    total,
    split: {
      credit: { amount: split.credit, share: share(split.credit) },
      debit: { amount: split.debit, share: share(split.debit) },
      recurring: { amount: split.recurring, share: share(split.recurring) },
      debts: { amount: split.debts, share: share(split.debts) },
      instalments: { amount: split.instalments, share: share(split.instalments) },
      lent: { amount: split.lent, share: share(split.lent) },
    },
  }
}

/**
 * Colour of each line of the evolution charts: the hue of its chip, darker so a thin line can be read. The budget is
 * green while something is left and red where it was exceeded (`BUDGET_COLORS`).
 */
export const EVOLUTION_COLORS = {
  balance: "#1e88e5",
  debit: "#43a047",
  spent: "#757575",
  income: "#a5d6a7",
  instalments: "#6a62e8",
  budget: "#2e7d32",
  pending_debts: "#ef8e00",
  pending_lent: "#3d93b8",
}

export const BUDGET_COLORS = { positive: "#2e7d32", negative: "#c62828" }
/** The marks of the evolution charts: the current month and the month on screen. */
export const MONTH_MARKS = { today: "#1976d2", shown: "#9c27b0" }

/** Colour of a budget value: red when it was exceeded, green otherwise. */
export function budgetColor(value) {
  return value < 0 ? BUDGET_COLORS.negative : BUDGET_COLORS.positive
}

/** The most months a chart shows. */
const MAX_MONTHS = 120

/**
 * The months of the charts: those of `GET /history` up to the month `upTo` (`YYYY-MM`), and, when `upTo` is after the
 * last one, empty months up to it (every value `null`, so the line leaves a gap). Without `upTo`, all of them.
 */
function monthsUpTo(months, upTo) {
  if (!upTo) {
    return months
  }

  const kept = months.filter(item => item.month.slice(0, 7) <= upTo)

  if (kept.length === 0) {
    return []
  }

  let [year, number] = kept[kept.length - 1].month.slice(0, 7).split("-").map(Number)
  const key = () => `${year}-${String(number).padStart(2, "0")}`
  const padded = []

  while (key() < upTo && padded.length < MAX_MONTHS) {
    number++

    if (number > 12) {
      number = 1
      year++
    }

    padded.push({ month: `${key()}-01` })
  }

  return [...kept, ...padded].slice(-MAX_MONTHS)
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]

/** Short money for the axes, as the app's `compactMoney`: `$900`, `$4.5k`, `$160k`, `-$1.2M`. */
export function compactMoney(value) {
  const sign = value < 0 ? "-" : ""
  const amount = Math.abs(value)
  const text = amount >= 1_000_000
    ? `${(amount / 1_000_000).toFixed(1).replace(/\.0$/, "")}M`
    : amount >= 1_000
      ? `${(amount / 1_000).toFixed(1).replace(/\.0$/, "")}k`
      : amount.toFixed(0)

  return `${sign}$${text}`
}

/** Up to this amount the log scale of the evolution charts is linear; above it, logarithmic. */
export const LOG_FROM = 1000

/**
 * The log scale of the evolution charts: linear from `-LOG_FROM` to `LOG_FROM` and logarithmic beyond, continuing the line
 * without a jump or a change of slope, the same below zero (a refund or a budget exceeded goes under it). The charts draw
 * this number on a linear axis; `unlogScale` is its inverse.
 */
export function logScale(value) {
  const size = Math.abs(value)

  return size <= LOG_FROM ? value : Math.sign(value) * LOG_FROM * (1 + Math.log(size / LOG_FROM))
}

export function unlogScale(position) {
  const size = Math.abs(position)

  return size <= LOG_FROM ? position : Math.sign(position) * LOG_FROM * Math.exp(size / LOG_FROM - 1)
}

/** Round marks for a linear axis from `min` to `max` (about `count` of them, steps of 1, 2, 2.5, 5 or 10 times a power of ten). */
function linearTicks(min, max, count = 5) {
  const span = max - min || Math.abs(max) || 1
  const raw = span / (count - 1)
  const magnitude = 10 ** Math.floor(Math.log10(raw))
  const fraction = raw / magnitude
  const step = magnitude * (fraction <= 1 ? 1 : fraction <= 2 ? 2 : fraction <= 2.5 ? 2.5 : fraction <= 5 ? 5 : 10)
  const marks = []

  for (let mark = Math.ceil(min / step) * step; mark <= max + step * 1e-9; mark += step) {
    marks.push(Math.round(mark / step) * step)
  }

  return { marks, step }
}

/**
 * The marks of a log axis that cover `min` to `max`: round marks (and zero) up to `LOG_FROM`, then the powers of ten (10k,
 * 100k...) up to the one that reaches the value, on each side of zero.
 */
function logTicks(min, max) {
  const marks = new Set([0])
  const side = (size, sign) => {
    if (size >= LOG_FROM) {
      marks.add(sign * LOG_FROM)
    }

    for (let power = 4; size > 0 && 10 ** (power - 1) < size; power++) {
      marks.add(sign * 10 ** power)
    }
  }

  if (min < LOG_FROM && max > -LOG_FROM) {
    linearTicks(Math.max(min, -LOG_FROM), Math.min(max, LOG_FROM), 3).marks.forEach(mark => marks.add(mark))
  }

  side(max, 1)
  side(-min, -1)

  return [...marks].sort((a, b) => a - b)
}

/**
 * The Y axis of an evolution chart from its lowest and highest value, as `{ low, high, ticks }`, or `null` when there is
 * nothing to lay out (the chart library then picks it). It goes from the lowest to the highest value and out to the next
 * mark only when that one is close (within 15% of the span): the library rounds the ends outward and would leave a lot of
 * empty room (-$35k for a lowest value of -$3.9k). It only has the marks inside it. On a log axis (`log`) the numbers are
 * positions of `logScale`, to be drawn on a linear axis.
 */
export function chartAxis(min, max, log = false) {
  const { marks, step } = log ? { marks: logTicks(min, max), step: null } : linearTicks(min, max)
  const near = (mark, value) => Math.abs((log ? logScale(mark) - logScale(value) : mark - value)) <= (log ? logScale(max) - logScale(min) : max - min) * 0.15
  const above = log ? marks.find(mark => mark > max) : Math.ceil(max / step) * step
  const below = log ? [...marks].reverse().find(mark => mark < min) : Math.floor(min / step) * step
  const low = below !== undefined && near(below, min) ? below : min
  const high = above !== undefined && near(above, max) ? above : max
  const inside = marks.filter(mark => mark >= low && mark <= high)
  const ticks = [...new Set([...(low < min ? [low] : []), ...inside, ...(high > max ? [high] : [])])].sort((a, b) => a - b)
  const place = log ? logScale : value => value

  return max > min && ticks.length > 1 ? { low: place(low), high: place(high), ticks: ticks.map(place) } : null
}

/** `2026-09-01` as `Sep 26`. */
/**
 * The months (indexes) that get a label on the X axis of a chart of `count` months: one every `every`, counted from the last
 * one, plus the marked ones (`today` and `shown`, -1 where the chart does not have them), which push out the neighbours they
 * would overlap.
 */
export function evolutionTicks(count, every, today, shown) {
  const marks = shown >= 0 ? [shown] : []

  // Today's label gives way to the one of the month on screen when they would overlap (its line stays).
  if (today >= 0 && (shown < 0 || Math.abs(today - shown) >= every)) {
    marks.push(today)
  }

  const regular = Array.from({ length: count }, (_, index) => index)
    .filter(index => (count - 1 - index) % every === 0 && marks.every(mark => Math.abs(index - mark) >= every))

  return [...regular, ...marks].sort((a, b) => a - b)
}

export function monthLabel(month) {
  const [year, number] = month.split("-")

  return `${MONTHS[+number - 1]} ${year.slice(2)}`
}

/**
 * The charts of the evolution from the months of `GET /history`, as `[{ key, title, series, data }]` where `series` is
 * `[{ key, label, color }]` and `data` has one `{ month, at, <series key>: value | null }` per month (`at` is `YYYY-MM`):
 * 1. Spent and Income, every month (spent exists before the balance start); each month also has `collected` and `debt_payments`.
 * 2. Balance and Debit, from the first month with a balance.
 * 3. Instalments and Budget, from the first month with either (the budget appears when it starts).
 * 4. Debts and Loans (what is owed to people and to the user), from the first month with something; left out while both are always 0.
 * A series with no value at all is left out, and so is a chart with no series. The charts end at the month `upTo`
 * (`YYYY-MM`, the one being shown), with `null` values for the months the history does not reach.
 */
export function evolutionCharts(months, upTo = null) {
  const number = value => value === null || value === undefined ? null : +value

  const rows = monthsUpTo(months, upTo).map(item => ({
    month: monthLabel(item.month),
    at: item.month.slice(0, 7),
    spent: number(item.spent),
    income: number(item.income),
    // Only said in the legend of the first chart: what was collected back and what paid debts.
    collected: number(item.collected) ?? 0,
    debt_payments: number(item.debt_payments) ?? 0,
    balance: number(item.total_money),
    debit: number(item.cash),
    instalments: number(item.pending_instalments),
    budget: number(item.budget_left),
    // What is owed each way, only while there is something: a flat line at 0 says nothing.
    pending_debts: number(item.pending_debts),
    pending_lent: number(item.pending_lent),
  }))

  const definitions = [
    { key: "spent", title: "Spent and Income", series: [["spent", "Spent"], ["income", "Income"]], extra: ["collected", "debt_payments"] },
    { key: "balance", title: "Balance and Debit", series: [["balance", "Balance"], ["debit", "Debit"]] },
    { key: "monthly", title: "Instalments and Budget", series: [["instalments", "Instalments"], ["budget", "Budget"]] },
    { key: "owed", title: "Debts and Loans", series: [["pending_debts", "Debt"], ["pending_lent", "Loans"]], nonZero: true },
  ]

  return definitions.flatMap(({ key, title, series, nonZero, extra = [] }) => {
    const has = (row, name) => row[name] !== null && (!nonZero || row[name] !== 0)
    const present = series.filter(([name]) => rows.some(row => has(row, name)))

    if (present.length === 0) {
      return []
    }

    const first = rows.findIndex(row => present.some(([name]) => has(row, name)))
    const data = rows.slice(first).map(row => ({ month: row.month, at: row.at, ...Object.fromEntries([...present.map(([name]) => name), ...extra].map(name => [name, row[name]])) }))

    return [{ key, title, series: present.map(([name, label]) => ({ key: name, label, color: EVOLUTION_COLORS[name] })), data }]
  })
}
