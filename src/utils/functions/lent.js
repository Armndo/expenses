import { filterRecords } from "./filters"
import { numberFormat } from "./numberFormat"
import { sortItems } from "./sorting"

/*
 * What is owed to the user (phase 3.10b, stage 2): loans, and the parts of others in the user's expenses (`shares`). `GET /data` sends
 * the records of the month (`lent`), the loans that leave each source (`loans`) and what arrives from those who owe (`collections`).
 * An API that does not send `lent` has none of this, and then everything about it stays hidden. The money is worked out in the API.
 */

const cents = value => Math.round(value * 100) / 100

/** `lent` of `GET /data` (`null` with an API that does not send it) and everyone the user has debts with, either way. */
export function splitLent(data) {
  return { lent: Array.isArray(data?.lent) ? data.lent : null, people: data?.people ?? [] }
}

/**
 * The sources with their loans and collections in one group, `lent`, each item saying which it is (`kind`), so every piece that works by
 * group sees one more. `loans` and `collections` stay as they came: what a card was paid counts the collections.
 */
export function withLent(sources) {
  return sources.map(source => ({
    ...source,
    lent: [
      ...(source.loans ?? []).map(loan => ({ ...loan, kind: "loan" })),
      ...(source.collections ?? []).map(collection => ({ ...collection, kind: "collection" })),
    ],
  }))
}

let last = null

/** The records of the month to show in the `Lent` column, sorted like the rows of a group and after the filters of the month. */
export function visibleLent(state) {
  if (last && last.lent === state.lent && last.filters === state.filters && last.sort === state.sort && last.categories === state.categories) {
    return last.result
  }

  const names = Object.fromEntries((state.categories ?? []).map(category => [category.id, category.name]))
  const result = filterRecords(sortItems(state.lent ?? [], state.sort, "lent", names), "lent", "Lent", state.filters, { categories: state.categories })

  last = { lent: state.lent, filters: state.filters, sort: state.sort, categories: state.categories, result }

  return result
}

/** What the column adds up: what was lent, what has been collected and what is left (less than the difference when some was forgiven). */
export function lentTotals(records) {
  const sum = key => cents(records.reduce((total, record) => total + (record[key] ?? 0), 0))

  return { amount: sum("amount"), paid: sum("paid"), pending: sum("pending") }
}

/** Who still owes, with how much counting every collection, by name. */
export function pendingByPerson(records) {
  const people = new Map()

  for (const record of records ?? []) {
    if (record.total_pending >= 0.005) {
      const entry = people.get(record.person_id) ?? { person_id: record.person_id, person: record.person, pending: 0 }

      entry.pending = cents(entry.pending + record.total_pending)
      people.set(record.person_id, entry)
    }
  }

  return [...people.values()].sort((a, b) => a.person.localeCompare(b.person, "es", { sensitivity: "base" }))
}

// ---- the form of a loan

const DATE = /^\d{4}-\d{2}-\d{2}/

const positive = value => value !== null && value !== undefined && value !== "" && !isNaN(value) && +value > 0

/** `parts` of a debt or a loan: nothing, or a whole number from 1 to 600. */
export function partsError(parts) {
  if (parts === null || parts === undefined || parts === "") {
    return null
  }

  return Number.isInteger(+parts) && +parts >= 1 && +parts <= 600 ? null : "Parts must be a whole number from 1 to 600."
}

export function lentError(loan) {
  if (!`${loan.person ?? ""}`.trim()) {
    return "Write who owes you."
  }

  if (!positive(loan.amount)) {
    return "Incorrect 'Amount' format."
  }

  if (loan.id && +loan.amount < (loan.total_paid ?? 0) - 0.001) {
    return `You have already collected ${numberFormat(loan.total_paid, 2, "$")} of it: the amount cannot be lower.`
  }

  if (!DATE.test(loan.date ?? "")) {
    return "Choose a date."
  }

  return partsError(loan.parts)
}

/** What goes to the API to create or edit a loan. Without a source (`Already lent`) it moves no money, so it has no category either. */
export function lentPayload(loan) {
  return {
    person: loan.person.trim(),
    amount: +loan.amount,
    date: loan.date.slice(0, 10),
    description: loan.description ? loan.description : null,
    source_id: loan.source_id ?? null,
    category_id: loan.source_id ? (loan.category_id || null) : null,
    parts: loan.parts ? +loan.parts : null,
  }
}

// ---- the form of a collection

export function collectionError(collection) {
  if (!collection.source_id) {
    return "Choose where the money arrives."
  }

  if (!positive(collection.amount)) {
    return "Incorrect 'Amount' format."
  }

  return DATE.test(collection.date ?? "") ? null : "Choose a date."
}

/** What goes to the API. A new one says who pays (a record, or a person); an edit keeps who it was. `amount` is the whole deposit. */
export function collectionPayload(collection) {
  const body = {
    source_id: collection.source_id,
    amount: +collection.amount,
    date: collection.date.slice(0, 10),
    description: collection.description ? collection.description : null,
    // Of what is over, which becomes an income.
    skip_budget: collection.skip_budget ?? false,
  }

  if (collection.id) {
    return body
  }

  return { ...body, ...(collection.debt_id ? { debt_id: collection.debt_id } : { person_id: collection.person_id }) }
}

/**
 * What a person, or one record (`debt_id`), still owes before and after the collection of the form, and what it has `over` that (saved as
 * an income). An edited collection takes back what it had paid, since it is applied again. `null` when none of `records` is concerned.
 */
export function collectionPreview(records, collection) {
  const concerned = (records ?? []).filter(record => collection.debt_id ? record.id === collection.debt_id : record.person_id === collection.person_id)

  if (concerned.length === 0) {
    return null
  }

  const taken = record => collection.id ? (record.payments ?? []).filter(payment => payment.collection_id === collection.id).reduce((a, b) => a + b.amount, 0) : 0
  const before = cents(concerned.reduce((total, record) => total + (record.total_pending ?? 0) + taken(record), 0))

  const amount = positive(collection.amount) ? +collection.amount : 0

  return { person: collection.person, before, after: cents(Math.max(0, before - amount)), over: cents(Math.max(0, amount - before)) }
}

/** The form to collect one record: what its next part suggests, or all that is left of it. */
export function collectRecord(record) {
  const part = record.next_part

  return {
    debt_id: record.id,
    person_id: record.person_id,
    person: record.person,
    owed: record.total_pending,
    amount: part?.amount ?? record.total_pending,
    description: part ? `PAGO ${record.person} ${part.number}/${record.parts}` : `PAGO ${record.person}`,
  }
}

/** The form to collect from a person: all they owe, which the API applies oldest first. */
export function collectPerson({ person_id, person, pending }) {
  return { person_id, person, owed: pending, amount: pending, description: `PAGO ${person}` }
}

// ---- the parts of others in an expense

/** Whether an expense can have parts of others: a purchase in pesos, not recurring, refund or payment of a debt. */
export function canShare(expense, billing, source) {
  return (billing === "one" || billing === "instalments") && !expense.debt_id && !(+expense.amount < 0) && (source?.currency ?? "MXN") === "MXN"
}

/** The part of each of `people` when the expense is split equally among them and the user, who takes the cents left over. */
export function equalShare(amount, people) {
  return positive(amount) && people > 0 ? Math.floor(Math.round(+amount * 100) / (people + 1)) / 100 : null
}

/** The rows of the form with their amounts: the equal part while `Split equally` is on, else what was written. */
export function formShares(expense) {
  const rows = expense.shares ?? []
  const share = expense.split ? equalShare(expense.amount, rows.length) : null

  return expense.split ? rows.map(row => ({ ...row, amount: share })) : rows
}

/** What the form says of the user: the expense less the parts of the others. */
export function ownShare(expense) {
  return cents((+expense.amount || 0) - formShares(expense).reduce((total, row) => total + (+row.amount || 0), 0))
}

/**
 * What is wrong with the parts of the form, or `null` (the same rules as the API). `collected` are the records of those parts
 * (`[{ person, total_paid }]`): what was collected of one stays covered.
 */
export function sharesError(expense, collected = []) {
  const rows = formShares(expense)
  const names = rows.map(row => `${row.person ?? ""}`.trim().toLowerCase())

  if (names.some(name => !name)) {
    return "Write whose part each one is."
  }

  if (new Set(names).size !== names.length) {
    return "A person has one part of an expense."
  }

  if (rows.some(row => !positive(row.amount))) {
    return "Incorrect amount in a part."
  }

  if (ownShare(expense) < -0.001) {
    return "The parts of others are more than the expense."
  }

  for (const record of collected) {
    const row = rows[names.indexOf(record.person.trim().toLowerCase())]

    if (record.total_paid > 0 && +(row?.amount ?? 0) < record.total_paid - 0.001) {
      return `You have already collected ${numberFormat(record.total_paid, 2, "$")} from ${record.person}: that part cannot be removed or lowered.`
    }
  }

  return null
}

/** What goes to the API: by name, so the one written wins over the person the row had. */
export function sharesPayload(expense) {
  return formShares(expense).map(row => ({ person: row.person.trim(), amount: +row.amount }))
}

/** What the mark of a shared expense says, or `null` when it is not shared: who owes what, the user's own part and whether it is settled. */
export function sharesSummary(expense) {
  const shares = expense?.shares ?? []

  if (shares.length === 0) {
    return null
  }

  const settled = shares.every(share => share.pending !== undefined && share.pending < 0.005)
  const lines = shares.map(share => {
    const state = share.pending === undefined ? "" : share.pending < 0.005 ? " · settled" : share.paid > 0 ? ` · ${numberFormat(share.pending, 2, "$")} left` : " · pending"

    return `${share.person} ${numberFormat(share.amount, 2, "$")}${state}`
  })

  return { settled, lines: [...lines, `Your part ${numberFormat(cents(expense.amount - shares.reduce((total, share) => total + share.amount, 0)), 2, "$")}`] }
}
