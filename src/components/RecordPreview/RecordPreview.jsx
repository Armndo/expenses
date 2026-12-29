/* eslint-disable react/prop-types -- the project has no PropTypes; `state` is the one big object of MainView */
import { api_url } from "@/env"
import { billingOf, chargesIn, collectionPreview, currencySymbol, debtPreview, everyText, expenseDelta, isCard, numberFormat, periodText, personBalances, previewBudget, previewRecords, previewSource, recordEffect } from "@/utils/functions"
import { Box, Typography } from "@mui/material"
import axios from "axios"
import { useEffect, useState } from "react"

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"]
const RED = "#c62828"
const GREEN = "#2e7d32"

// What `GET /period` answered in this session, by what was asked, so a form that is edited does not ask twice.
const answers = new Map()

/**
 * The billing month of an expense or an income (`{ period, last }`) from `GET /period`, asked a moment after the last change. It is
 * only informative: with no network or any error it stays `null` and the form works the same, so nothing depends on it.
 */
function usePeriod(record) {
  const valid = record && record.source_id && /^\d{4}-\d{2}-\d{2}/.test(record.date ?? "")
  // Only what its way of billing uses: instalments, or the repetition (every N months, until a date).
  const billing = record ? billingOf(record) : "one"
  const instalments = billing === "instalments" && record?.instalments && +record.instalments >= 2 ? +record.instalments : null
  const every = billing === "repeats" && record?.recurs_every && +record.recurs_every >= 1 ? +record.recurs_every : null
  const endsOn = every && record?.ends_on && record.ends_on >= (record.date ?? "") ? record.ends_on : null
  const key = valid ? `${record.source_id}|${record.date.slice(0, 10)}|${record.next ? 1 : 0}|${instalments ?? ""}|${every ?? ""}|${endsOn ?? ""}` : null
  const [info, setInfo] = useState(null)

  useEffect(() => {
    if (key === null) {
      setInfo(null)
      return
    }

    if (answers.has(key)) {
      setInfo(answers.get(key))
      return
    }

    let current = true
    const timer = setTimeout(() => {
      axios.get(`${api_url}/period`, {
        headers: { Authorization: `Bearer ${localStorage.getItem("token")}` },
        params: { source_id: record.source_id, date: record.date.slice(0, 10), next: !!record.next, ...(instalments ? { instalments } : {}), ...(every ? { recurs_every: every } : {}), ...(endsOn ? { ends_on: endsOn } : {}) },
      })
      .then(res => {
        const answer = { period: res.data.period, last: res.data.last ?? null }

        answers.set(key, answer)

        if (current) {
          setInfo(answer)
        }
      })
      .catch(() => current && setInfo(null))
    }, 350)

    setInfo(null)

    return () => {
      current = false
      clearTimeout(timer)
    }
  }, [key]) // eslint-disable-line react-hooks/exhaustive-deps -- `key` is everything that is asked

  return info
}

/** Every how many months a record of the form repeats, or `null` when it does not (an old record from the API has `recurs_every` too). */
function everyOf(record) {
  return record && billingOf(record) === "repeats" && record.recurs_every && +record.recurs_every >= 1 ? +record.recurs_every : null
}

function money(value, currency) {
  return numberFormat(value, 2, currencySymbol(currency))
}

function Line({ children, color }) {
  return <Typography component="div" variant="body2" sx={{ color: color ?? "text.secondary", fontSize: ".8125rem" }}>{children}</Typography>
}

/** An amount in pesos, or how it changes. */
function Amounts({ before, after }) {
  return Math.abs(after - before) < 0.005 ? <strong>{money(before, "MXN")}</strong> : <>{money(before, "MXN")} → <strong>{money(after, "MXN")}</strong></>
}

/**
 * One source: its balance, or what it owes when it is a card, before and after, and what is left of the debt from earlier periods. The
 * name goes first only when more than one source is shown (`named`; with just one it is the one chosen in the form), and the billing
 * month closes the first line (`billsIn`). With `current`, a source that does not change still says what it has, with no arrow.
 */
function SourceLines({ preview, named, billsIn, verb, current }) {
  const changes = Math.abs(preview.change) >= 0.005
  const label = preview.card ? "to pay" : "balance"
  const bad = !preview.card && preview.after < 0
  const settled = preview.card && preview.after <= 0.005
  const text = (words) => named ? `${preview.name} ${words}` : `${words[0].toUpperCase()}${words.slice(1)}`

  return <>
    {(changes || current) && <Line color={bad ? RED : settled && changes ? GREEN : undefined}>
      {text(label)} {changes ? <>{money(preview.before, preview.currency)} → <strong>{money(preview.after, preview.currency)}</strong></> : <strong>{money(preview.before, preview.currency)}</strong>}{billsIn && <>, {verb} in <strong>{billsIn}</strong></>}
    </Line>}
    {preview.lastOwed && Math.abs(preview.lastOwed.before - preview.lastOwed.after) >= 0.005 && <Line color={preview.lastOwed.after <= 0.005 ? GREEN : undefined}>
      {text("last month due")} {money(preview.lastOwed.before, preview.currency)} → <strong>{money(preview.lastOwed.after, preview.currency)}</strong>{!changes && !current && billsIn && <>, {verb} in <strong>{billsIn}</strong></>}
    </Line>}
  </>
}

/** The effect of an edit on every source it touches: the new record's effect and the old one's, reversed. */
function effectsBySource(entries, shown) {
  const bySource = new Map()

  for (const entry of entries) {
    const list = bySource.get(entry.sourceId) ?? []

    list.push(recordEffect(entry, shown))
    bySource.set(entry.sourceId, list)
  }

  return bySource
}

/**
 * Under the amount of a form of an expense, an income, a transfer, a loan (billed like an expense) or a collection (which counts by the
 * calendar month of its date, like a transfer, into one source): the month it is billed in (expenses and incomes) and how the
 * balance of the sources it touches would change with the amount that is written, with what is left of the debt from earlier
 * periods of a card and the month's budget. The sums use what `GET /data` already sent (`balance` and `previous_balance` as of the
 * month on screen); only the billing month of an expense or an income comes from the API. A debt has no source: it only says what is
 * owed between the user and its person (`personBalances`), like a loan and the conversion of an expense into either one.
 */
export function RecordPreview({ state, kind }) {
  // Cutting a rule ("this and the following") starts both the record and the one it was on the charge that is cut.
  const { record, original: previous } = kind === "expense" ? previewRecords(state[kind], state[`${kind}Original`] ?? null) : { record: state[kind], original: state[`${kind}Original`] ?? null }
  const original = previous ?? null
  const isTransfer = kind === "transfer"
  // What needs no billing month: it counts in the month of its date.
  const calendar = isTransfer || kind === "collection"
  // An expense that is being converted into a debt leaves its source; into a loan it is edited.
  const toDebt = kind === "expense" && record?.billing === "debt"
  // A loan that was `Already lent` has no source: it moved nothing.
  const old = original?.source_id || isTransfer ? original : null
  const sources = state.sources
  const find = id => sources.find(source => source.id === id)
  // An income of a debit account counts in the month of its date too, so it is not asked; only an old one on a card goes by the cutoff.
  const onCard = value => !!find(value?.source_id) && isCard(find(value.source_id))
  const dated = kind === "income" && !onCard(record) && !(old && onCard(old))
  const dateMonth = value => /^\d{4}-\d{2}-\d{2}/.test(value?.date ?? "") ? { period: value.date.slice(0, 7), last: null } : null
  const asked = usePeriod(calendar || dated ? null : record)
  const oldAsked = usePeriod(calendar || dated || !old ? null : old)
  const info = dated ? dateMonth(record) : asked
  const oldInfo = dated && old ? dateMonth(old) : oldAsked
  // The signed amount a source gets from a record, per period.
  const signed = value => kind === "expense" ? expenseDelta(value) : kind === "loan" ? -value.amount : +value.amount
  const now = new Date()
  const shown = state.date ? state.date.slice(0, 7) : `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`
  const amount = +record?.amount
  const hasAmount = Number.isFinite(amount) && amount !== 0 && record?.amount !== "" && record?.amount !== null

  const entries = []
  let ready = hasAmount
  let applies = null
  let budget = null

  if (isTransfer) {
    const month = `${record.date ?? ""}`.slice(0, 7)
    const from = find(record.from_source_id)
    const to = find(record.to_source_id)
    const received = from && to && from.currency !== to.currency ? +record.received_amount : amount

    if (from && /^\d{4}-\d{2}$/.test(month) && amount > 0) {
      entries.push({ sourceId: from.id, kind: "transfer", amount: -amount, period: month })
    }

    if (to && /^\d{4}-\d{2}$/.test(month) && Number.isFinite(received) && received > 0) {
      entries.push({ sourceId: to.id, kind: "transfer", amount: received, period: month })
    }

    if (original) {
      const oldMonth = `${original.date ?? ""}`.slice(0, 7)
      const oldFrom = find(original.from_source_id)
      const oldTo = find(original.to_source_id)
      const oldReceived = oldFrom && oldTo && oldFrom.currency !== oldTo.currency ? +original.received_amount : +original.amount

      if (oldFrom) entries.push({ sourceId: oldFrom.id, kind: "transfer", amount: +original.amount, period: oldMonth })
      if (oldTo && Number.isFinite(oldReceived)) entries.push({ sourceId: oldTo.id, kind: "transfer", amount: -oldReceived, period: oldMonth })
    }

    if (month > shown) {
      applies = month
    }
  } else if (kind === "collection") {
    const month = `${record.date ?? ""}`.slice(0, 7)
    const to = find(record.source_id)
    const oldMonth = `${original?.date ?? ""}`.slice(0, 7)

    if (to && /^\d{4}-\d{2}$/.test(month) && amount > 0) {
      const over = collectionPreview(state.lent, record, { shown, original })?.over ?? record.excess ?? 0

      // The whole deposit reaches the source; only what is applied pays a card.
      entries.push({ sourceId: to.id, kind: "transfer", amount, moved: amount - over, period: month })

      if (original) {
        entries.push({ sourceId: original.source_id, kind: "transfer", amount: -original.amount, moved: -(original.amount - (original.excess ?? 0)), period: oldMonth })
      }

      // What comes back is taken off what was spent, so the budget of its month gets it.
      // What is over and skips the budget does not.
      const skipped = record.skip_budget ? over : 0
      const oldSkipped = original?.skip_budget ? original.excess ?? 0 : 0
      budget = previewBudget(state.summary, state.rates, "MXN", (month === shown ? amount - skipped : 0) - (original && oldMonth === shown ? original.amount - oldSkipped : 0), shown, shown)

      if (month > shown) {
        applies = month
      }
    }
  } else {
    const source = find(record?.source_id)
    const delta = record?.source_id ? signed(record) : 0

    // A loan that becomes `Already lent` has no source now, but the old one gets its money back.
    const unsourced = ((kind === "loan" && !record?.source_id) || toDebt) && !!old

    ready = hasAmount && (unsourced || (!!source && !!info)) && (!old || !!oldInfo)

    if (ready) {
      if (!unsourced) {
        entries.push({ sourceId: source.id, kind: "periodic", amount: delta, period: info.period, last: info.last, every: everyOf(record) })
      }

      if (old) {
        entries.push({ sourceId: old.source_id, kind: "periodic", amount: -signed(old), period: oldInfo.period, last: oldInfo.last, every: everyOf(old) })
      }

      if (!unsourced && info?.period > shown) {
        applies = info.period
      }

      // The budget of the month on screen: only what falls in it, and only when the source did not change.
      if (!old || unsourced || old.source_id === record.source_id) {
        // It weighs on the budget of the month on screen when it has a charge there (a recurring expense every N months, the rest in its period).
        const budgetOf = (value, skip, data, every) => (chargesIn(data.period, data.last, shown, every) && !skip ? value : 0)
        const next = unsourced ? 0 : budgetOf(delta, kind === "income" && record.skip_budget, info, everyOf(record))
        const previous = old ? budgetOf(signed(old), kind === "income" && old.skip_budget, oldInfo, everyOf(old)) : 0

        budget = previewBudget(state.summary, state.rates, (unsourced ? find(old.source_id) : source).currency, next - previous, shown, shown)
      }
    }
  }

  // The sources of the form say what they have as soon as they are chosen (the origin first), before there is an amount.
  const chosen = (isTransfer ? [record?.from_source_id, record?.to_source_id] : [record?.source_id]).filter(id => find(id))
  const effects = hasAmount ? effectsBySource(entries, shown) : new Map()
  const previews = [...new Set([...chosen, ...effects.keys()])].map(id => previewSource(find(id), effects.get(id) ?? [])).filter(Boolean)
  const moves = preview => Math.abs(preview.change) >= 0.005 || (!!preview.lastOwed && Math.abs(preview.lastOwed.before - preview.lastOwed.after) >= 0.005)
  // Any other source that changed by nothing is not shown (an edit that keeps the amount, or a record that falls after the month on screen).
  const shownPreviews = previews.filter(preview => chosen.includes(preview.id) || (hasAmount && moves(preview)))
  // The billing month closes the line of the first source, also before there is an amount. When the record falls after the month on screen
  // it goes with one that changes, and with none it is a line of its own (which says that this month does not change).
  const billed = applies ? shownPreviews.findIndex(moves) : shownPreviews.length > 0 ? 0 : -1
  const every = calendar ? null : everyOf(record)
  // A recurring expense says how often it repeats and until when: `November 2026, every month until April 2027`.
  const billsIn = !calendar && !dated && !toDebt && info
    ? (every ? `${periodText(info.period, null, MONTHS)}, every ${everyText(every)}${info.last ? ` until ${periodText(info.last, null, MONTHS)}` : ""}` : periodText(info.period, info.last, MONTHS))
    : null

  // The debt this expense pays: how much is left of it, before and after when the amount changes it.
  const paid = kind === "expense" && billingOf(record ?? {}) === "one" ? state.allDebts?.find(debt => debt.id === record?.debt_id) : null
  const debtLine = paid ? debtPreview(state.allDebts, record, original) ?? { person: paid.person, before: paid.pending, after: paid.pending } : null

  // What is owed between the user and the person of a debt or a loan, new, edited or converted from an expense.
  const side = kind === "debt" || toDebt ? "owe" : kind === "loan" || (kind === "expense" && record?.billing === "lent") ? "owed" : null
  const change = kind === "expense" ? { amount: record?.amount } : { id: record?.id, amount: record?.amount, paid: record?.total_paid, forgiven: record?.forgiven != null }
  const people = side ? personBalances(record?.person, side, change, state.allDebts, state.lent) : []

  if (!billsIn && shownPreviews.length === 0 && !budget && !applies && !debtLine && people.length === 0) {
    return null
  }

  const named = isTransfer || shownPreviews.length > 1
  const doesNotChange = applies ? ", it does not change this month" : ""
  // Money that arrives is not billed.
  const verb = kind === "income" ? "counts" : "bills"

  return <Box className="record-preview" sx={{ mb: ".75rem" }}>
    {/* The billing month closes the first line of numbers; with no numbers (no amount yet, or it falls after the month on screen) it is a line of its own. */}
    {billsIn && billed < 0 && <Line>{verb === "counts" ? "Counts" : "Bills"} in <strong>{billsIn}</strong>{doesNotChange}</Line>}
    {!billsIn && hasAmount && applies && <Line>Applies from <strong>{periodText(applies, null, MONTHS)}</strong>{doesNotChange}</Line>}
    {shownPreviews.map((preview, index) => <SourceLines key={preview.id} preview={preview} named={named} billsIn={index === billed ? billsIn : null} verb={verb} current={chosen.includes(preview.id)} />)}
    {budget && <Line color={budget.after < 0 ? RED : undefined}>Budget {money(budget.before, "MXN")} → <strong>{money(budget.after, "MXN")}</strong></Line>}
    {debtLine && <Line color={debtLine.after <= 0.005 && debtLine.before > 0.005 ? GREEN : undefined}>Debt {debtLine.person} <Amounts before={debtLine.before} after={debtLine.after} /></Line>}
    {people.map(line => <Line key={line.key}>{line.key === "owe" ? `You owe ${record.person.trim()}` : `${record.person.trim()} owes you`} <Amounts before={line.before} after={line.after} /></Line>)}
  </Box>
}
