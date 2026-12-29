import { ExpenseItem } from "@/components"
import { CHIP_COLORS, currencySymbol, debtTotals, visibleDebts, visibleLent, lentTotals, pendingByPerson, collectPerson, emptyFilters, hasFilters, isCard, kindLabel, lastMonthCleared, lastMonthOwed, lastMonthPaid, monthlyShare, numberFormat, tableBlocks, visibleSources } from "@/utils/functions"
import { Fragment, useEffect } from "react"
import { Button, Chip, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Tooltip, Typography } from "@mui/material"

const INCOME_BG = "#c8e6c9"
const OWED_BG = "#ffcdd2"
const PAID_BG = "#c5e1a5"      // an acid, light green next to the green of the incomes
const UNPAID_BG = "#ef9a9a"    // a light red, stronger than the pink of Owed
const CREDIT_BG = "#e1bee7"    // soft purple, apart from the lilac of the instalments
const DEBIT_BG = "#d7ccc8"     // soft brown
const BALANCE_BG = "#bbdefb"   // the same as the Balance chip of the month summary
const TRANSFER_BG = "#ffe0b2"   // the same as the rows of what arrives by transfer (td.transfer)
const TRANSFER_OUT_BG = "#ffab91"   // the same as the rows of what leaves by transfer (td.transfer-out)
const RECURRING_BG = CHIP_COLORS.recurring   // the same as the recurring rows (td.recurring)
const DEBTS_BG = CHIP_COLORS.peopleDebts     // the same as the rows of the expenses that pay a debt (td.debt)
const LENT_BG = CHIP_COLORS.lent              // the same as the rows of the loans and collections (td.lent)

/** The amounts of a source in the header, left out when they are 0 (to the cent), separated by a dot. */
// The chips that add up rows stay at the whole month's value; one is dimmed when the filters leave out part of what it adds up, so it is not read
// as what is shown.
const DIMMED = 0.5

/** What the chips that add up rows say for a source: incomes, expenses in full, recurring ones, instalments (their monthly share) and payments received. */
function sums(source) {
  return {
    income: source.incomes.reduce((a, b) => a + b.amount, 0),
    cash: source.expenses.reduce((a, b) => a + b.amount, 0),
    recurring: (source.recurring ?? []).reduce((a, b) => a + b.amount, 0),
    debts: (source.debts ?? []).reduce((a, b) => a + b.amount, 0),
    instalments: source.instalments.reduce((a, b) => a + monthlyShare(b), 0),
    // What was lent from it and what arrived from those who owe.
    lent: (source.lent ?? []).filter(item => item.kind === "loan").reduce((a, b) => a + b.amount, 0),
    collected: (source.lent ?? []).filter(item => item.kind === "collection").reduce((a, b) => a + b.amount, 0),
    // What arrived by transfer (the payments, for a card) and what left, which is negative.
    transferIn: (source.transfers ?? []).filter(t => t.direction === "in").reduce((a, b) => a + b.signed_amount, 0),
    transferOut: (source.transfers ?? []).filter(t => t.direction === "out").reduce((a, b) => a + b.signed_amount, 0),
  }
}

function SourceChips({ source, shown, rates }) {
  const { cash, recurring, debts, instalments, lent, collected, transferIn, transferOut } = sums(source)
  const now = sums(shown ?? source)
  // A chip is dimmed when what is shown adds up to something else than the whole month.
  const differs = (whole, part) => Math.abs(whole - part) >= 0.005
  const card = source.kind === "card"

  const symbol = currencySymbol(source.currency)
  // A source in another currency also shows what it is worth in pesos, with the current exchange rate.
  const rate = source.currency && source.currency !== "MXN" ? rates?.[source.currency] : null
  const label = value => numberFormat(value, 2, symbol) + (rate ? ` ≈ ${numberFormat(value * rate, 2, "$")}` : "")

  const chips = [
    { title: "In full", dim: differs(cash, now.cash), sx: { background: "transparent", border: "1px solid #c0c0c0" }, value: cash },
    { title: "Recurring", dim: differs(recurring, now.recurring), sx: { background: RECURRING_BG }, value: recurring },
    { title: "Debts", dim: differs(debts, now.debts), sx: { background: CHIP_COLORS.debtPaid }, value: debts },
    { title: "Loans", dim: differs(lent, now.lent), sx: { background: LENT_BG }, value: lent },
    { title: "Instalments", dim: differs(instalments, now.instalments), sx: { background: "#bdbaff" }, value: instalments },
    { title: "Total", dim: differs(cash + recurring + debts + instalments + lent, now.cash + now.recurring + now.debts + now.instalments + now.lent), sx: { background: "#c0c0c0" }, value: cash + recurring + debts + instalments + lent, equivalent: true },
    { title: "Collected", dim: differs(collected, now.collected), sx: { background: CHIP_COLORS.collected }, value: collected },
    card && { title: "Paid", dim: differs(transferIn, now.transferIn), sx: { background: TRANSFER_BG }, value: transferIn },
    !card && { title: "Transfer in", dim: differs(transferIn, now.transferIn), sx: { background: TRANSFER_BG }, value: transferIn },
    !card && { title: "Transfer out", dim: differs(transferOut, now.transferOut), sx: { background: TRANSFER_OUT_BG }, value: transferOut },
    { title: "Income", dim: differs(sums(source).income, now.income), sx: { background: INCOME_BG }, value: sums(source).income },
    source.balance != null && {
      title: card ? "To pay" : "Balance",
      sx: { background: card ? OWED_BG : BALANCE_BG },
      value: card ? -source.balance : source.balance,
      equivalent: true,
    },
  ].filter(chip => chip && Math.abs(chip.value) >= 0.005)

  return chips.map((chip, index) => <Fragment key={chip.title}>
    {index > 0 && <span className="chip-dot"> · </span>}
    <Tooltip title={chip.dim ? `${chip.title} (hidden rows)` : chip.title}>
      <Chip size="small" sx={{ ...chip.sx, fontWeight: 400, ...(chip.dim ? { opacity: DIMMED } : {}) }} label={chip.equivalent ? label(chip.value) : numberFormat(chip.value, 2, symbol)} />
    </Tooltip>
  </Fragment>)
}

export function ExpensesTable({ state, setState, openModal, openIncomeModal, openTransferModal, openDebtModal, payDebt, openLentModal, openCollectModal }) {
  let categories = {}

  for (const category of state?.categories ?? []) {
    categories[category.id] = category.alias
  }

  const sources = visibleSources(state)
  // The debts of the month are a column of their own (a debt has no source), after the sources.
  const debts = visibleDebts(state)
  const debtSums = debtTotals(debts)
  // What is owed to the user is another column, with who still owes on top (whatever the filters show).
  const lent = visibleLent(state)
  const lentSums = lentTotals(lent)
  const owing = pendingByPerson(state.lent)

  // After the search goes to a record, bring it into view.
  useEffect(() => {
    if (state.highlight) {
      document.querySelector("td.highlight")?.scrollIntoView({ block: "center", behavior: "smooth" })
    }
  }, [state.highlight, state.sources])
  // The blocks of rows of the table: one per group of records, or everything as one list when it does not group by type.
  const blocks = tableBlocks(sources, { grouped: state.grouped, sort: state.sort, categories: state.categories })
  // The debts sit on the first rows, those of the first block, which is as tall as the debts if they are more than its rows.
  blocks[0].height = Math.max(blocks[0].height, debts.length, lent.length)

  return (
    sources.length > 0 || debts.length > 0 || lent.length > 0 ?
    <TableContainer className="expenses-table-container" sx={{ maxHeight: "calc(100vh - 12rem)", overflow: "auto" }}>
      <Table size="small" stickyHeader className="expenses_table">
        <TableHead>
          <TableRow>
            {sources.map(shown => {
              // The header says what the source is for the whole month (what it owes, what was paid): the filters only hide rows.
              const source = state.sources.find(candidate => candidate.id === shown.id) ?? shown

              return (
              <TableCell
                colSpan={state.simple ? 4 : 5}
                align="center"
                sx={{ zIndex: 1 }}
                key={source.name}
              >
                <div>
                  <div className="source-title">
                    <Typography sx={{ fontSize: "1.25rem", fontWeight: "bold" }}>{source.name}</Typography>
                    <Chip size="small" sx={{ background: isCard(source) ? CREDIT_BG : DEBIT_BG, fontWeight: 400 }} label={kindLabel(source)} />
                    {lastMonthPaid(source) === true && <Tooltip title="Last month paid">
                      <Chip size="small" sx={{ background: PAID_BG, fontWeight: 400 }} label={lastMonthCleared(source) === null ? "Last month paid" : `Last month paid ${currencySymbol(source.currency)}${numberFormat(lastMonthCleared(source), 2)}`} />
                    </Tooltip>}
                    {lastMonthPaid(source) === false && <Tooltip title="Last month due">
                      <Chip size="small" sx={{ background: UNPAID_BG, fontWeight: 400 }} label={`Last month due ${currencySymbol(source.currency)}${numberFormat(lastMonthOwed(source), 2)}`} />
                    </Tooltip>}
                  </div>
                  <div className="source-chips">
                    <SourceChips source={source} shown={shown} rates={state.rates} />
                  </div>
                </div>
              </TableCell>
              )
            })}
            {debts.length > 0 && <TableCell colSpan={state.simple ? 4 : 5} align="center" sx={{ zIndex: 1 }}>
              <div>
                <div className="source-title">
                  <Typography sx={{ fontSize: "1.25rem", fontWeight: "bold" }}>Debts</Typography>
                  <Chip size="small" sx={{ background: DEBTS_BG, fontWeight: 400 }} label="Owed to people" />
                </div>
                <div className="source-chips">
                  {[["Total", debtSums.amount, "transparent"], ["Paid", debtSums.paid, CHIP_COLORS.debtPaid], ["Left", debtSums.pending, DEBTS_BG]]
                    .filter(([, value]) => Math.abs(value) >= 0.005)
                    .map(([title, value, background], index) => <Fragment key={title}>
                      {index > 0 && <span className="chip-dot"> · </span>}
                      <Tooltip title={title}><Chip size="small" sx={{ background, border: `1px solid ${title === "Paid" ? CHIP_COLORS.debtPaid : DEBTS_BG}`, fontWeight: 400 }} label={numberFormat(value, 2, "$")} /></Tooltip>
                    </Fragment>)}
                </div>
              </div>
            </TableCell>}
            {lent.length > 0 && <TableCell colSpan={state.simple ? 4 : 5} align="center" sx={{ zIndex: 1 }}>
              <div>
                <div className="source-title">
                  <Typography sx={{ fontSize: "1.25rem", fontWeight: "bold" }}>Loans</Typography>
                  <Chip size="small" sx={{ background: LENT_BG, fontWeight: 400 }} label="Owed to you" />
                  {owing.map(entry => <Tooltip key={entry.person_id} title={<>Collect from {entry.person}<br />Owed {numberFormat(entry.pending, 2, "$")}</>}>
                    <Chip size="small" variant="outlined" sx={{ borderColor: "#3d93b8", fontWeight: 400 }} label={entry.person} onClick={() => openCollectModal(collectPerson(entry))} />
                  </Tooltip>)}
                </div>
                <div className="source-chips">
                  {[["Total", lentSums.amount, "transparent"], ["Collected", lentSums.paid, CHIP_COLORS.collected], ["Left", lentSums.pending, LENT_BG]]
                    .filter(([, value]) => Math.abs(value) >= 0.005)
                    .map(([title, value, background], index) => <Fragment key={title}>
                      {index > 0 && <span className="chip-dot"> · </span>}
                      <Tooltip title={title}><Chip size="small" sx={{ background, border: `1px solid ${title === "Collected" ? CHIP_COLORS.collected : LENT_BG}`, fontWeight: 400 }} label={numberFormat(value, 2, "$")} /></Tooltip>
                    </Fragment>)}
                </div>
              </div>
            </TableCell>}
          </TableRow>
        </TableHead>
        <TableBody>
          {Array(blocks.reduce((total, block) => total + block.height, 0)).fill(null).map((_, index) =>
            <ExpenseItem
              key={index}
              index={index}
              blocks={blocks}
              debts={debts}
              openDebtModal={openDebtModal}
              payDebt={payDebt}
              lent={lent}
              openLentModal={openLentModal}
              openCollectModal={openCollectModal}
              state={state}
              setState={setState}
              openModal={openModal}
              openIncomeModal={openIncomeModal}
              openTransferModal={openTransferModal}
              categories={categories}
            />
          )}
        </TableBody>
      </Table>
    </TableContainer> :
    <TableContainer>
      <Table>
        <TableBody>
          <TableRow>
            <TableCell>
              <Typography variant="h6" >{hasFilters(state.filters) ? "Nothing matches the filters." : "No expenses."}</Typography>
              {hasFilters(state.filters) && <Button size="small" sx={{ mt: ".5rem" }} onClick={() => setState(prev => ({ ...prev, filters: emptyFilters(Object.fromEntries(Object.keys(prev.filters.types).map(key => [key, true]))) }))}>Clear the filters</Button>}
            </TableCell>
          </TableRow>
        </TableBody>
      </Table>
    </TableContainer>
  )
}