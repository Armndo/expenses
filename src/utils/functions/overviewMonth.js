import { withDebtPayments } from "./debts"
import { withLent } from "./lent"
import { overviewSources } from "./overview"
import { withRecurring } from "./recurring"

/*
 * The month of the Overview: one row per category, source and type of expense, out of a `GET /data` answer, and the
 * comparison of each with the month before.
 */

/** The number of expenses of a row, and its loans told apart; only the loans when it has nothing else. */
export function countText(item) {
  if (!item.loans) {
    return `${item.count}`
  }

  const loans = `${item.loans} loan${item.loans === 1 ? "" : "s"}`

  return item.count ? `${item.count} + ${loans}` : loans
}

/** A source or a type of `overviewSources` as a row of the lists, with its `loans` told apart from the rest of its records. */
function row({ id, name, alias, color, expenses_count: count, expenses_sum_amount: amount }, loans) {
  return { key: id, name, alias, color, amount, count: count - loans, loans }
}

/**
 * What was spent without a category (old records, a loan with none): what `spent` has over the sum of the categories, so that
 * the list and the pie add up to it. `null` when there is nothing of the kind.
 */
function uncategorized(data, categories, loans) {
  if (!data.summary) {
    return null
  }

  const amount = Math.round((data.summary.spent - categories.reduce((sum, category) => sum + category.amount, 0)) * 100) / 100
  const without = item => item.category_id === null || item.category_id === undefined
  const count = data.sources.reduce((sum, source) => sum + [...source.expenses, ...source.instalments].filter(without).length, 0)
  const lent = (loans.null ?? 0) + (loans.undefined ?? 0)

  return Math.abs(amount) < 0.005 && count === 0 && lent === 0
    ? null
    : { key: "none", name: "No category", alias: "❔", color: "#bdbdbd", disabled: false, amount, count, loans: lent }
}

export function overviewMonth(data) {
  const loans = {}

  data.sources.forEach(source => (source.loans ?? []).forEach(loan => {
    loans[loan.category_id] = (loans[loan.category_id] ?? 0) + 1
  }))

  const bySource = overviewSources(withLent(withDebtPayments(withRecurring(data.sources))), data.rates)

  const categories = data.categories.map(category => ({
    key: category.id,
    name: category.name,
    alias: category.alias,
    color: category.color,
    disabled: Boolean(category.disabled),
    // In pesos, with the loans added and the collections taken off (the API does it).
    amount: +category.expenses_sum_amount,
    count: +category.expenses_count,
    loans: loans[category.id] ?? 0,
  }))
  const none = uncategorized(data, categories, loans)

  return {
    categories: none ? [...categories, none] : categories,
    sources: bySource.items.map(item => row(item, data.sources.find(source => source.id === item.id)?.loans?.length ?? 0)),
    // No type mixes loans with anything else, and the one of the loans is already named after them.
    types: bySource.types.map(type => row(type, 0)),
    missing: bySource.missing,
  }
}

/** Whether a row has money or expenses. A loan that was collected in full leaves neither. */
function moved(item) {
  return Boolean(item) && (Math.abs(item.amount) >= 0.005 || item.count > 0)
}

/**
 * The rows of a list, largest first and the negative ones last. `previous` is the same list of the month before, or `null`
 * when there is nothing to compare with. A row is listed when it moved in either month; the rest go to `idle`. `value` is
 * the amount or the number of records (loans included), `bar` its length against the largest one (0 to 1), `share` its part
 * of the positive total and `delta` what it changed, `"new"`, or `null` with nothing to say.
 */
export function compareRows(current, previous, byAmount) {
  const valueOf = item => !item ? 0 : byAmount ? item.amount : item.count + (item.loans ?? 0)
  const before = new Map((previous ?? []).map(item => [item.key, item]))
  const now = new Map(current.map(item => [item.key, item]))
  const gone = (previous ?? []).filter(item => !now.has(item.key)).map(item => ({ ...item, amount: 0, count: 0, loans: 0 }))
  const all = [...current, ...gone]
  const listed = all.filter(item => moved(item) || moved(before.get(item.key)))
  const max = Math.max(0, ...listed.map(item => Math.abs(valueOf(item))))
  const total = listed.reduce((sum, item) => sum + Math.max(0, valueOf(item)), 0)

  const delta = item => {
    const last = before.get(item.key)

    if (previous === null) {
      return null
    }

    if (!moved(last) && !last?.loans) {
      return moved(item) ? "new" : null
    }

    return Math.round((valueOf(item) - valueOf(last)) * 100) / 100
  }

  const build = item => {
    const value = valueOf(item)

    return { ...item, value, bar: max > 0 ? Math.abs(value) / max : 0, share: value > 0 && total > 0 ? value / total : null, delta: delta(item) }
  }

  return {
    rows: listed.map(build).sort((a, b) => (a.value < 0) - (b.value < 0) || b.value - a.value || valueOf(before.get(b.key)) - valueOf(before.get(a.key))),
    idle: all.filter(item => !listed.includes(item) && !item.disabled).map(build),
  }
}
