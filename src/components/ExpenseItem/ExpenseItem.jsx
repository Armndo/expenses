import { api_url } from "@/env"
import { SharedMark } from "@/components/SharedMark/SharedMark"
import { CHIP_COLORS, TABLE_GROUPS, canCut, collectRecord, collectedInFull, currencySymbol, deleteQuery, formatDate, monthlyShare, numberFormat, visibleSources, whose } from "@/utils/functions"
import { Button, ButtonGroup, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel, Radio, RadioGroup, TableCell, TableRow, Tooltip, Typography } from "@mui/material"
import axios from "axios"
import { useState } from "react"
import { useNavigate } from "react-router-dom"

function monthlyAmount(instalment) {
  if (!instalment) {
    return null
  }

  // A loan or a collection shows its amount; the arrow says which way it went.
  if (instalment.kind) {
    return instalment.amount.toFixed(2)
  }

  // A transfer shows what it means for this source: negative when it leaves, positive when it arrives.
  if (instalment.signed_amount !== undefined) {
    return instalment.signed_amount.toFixed(2)
  }

  return monthlyShare(instalment).toFixed(2)
}

const RESOURCES = { incomes: "incomes", transfers: "transfers", expenses: "expenses", recurring: "expenses", debts: "expenses", instalments: "expenses" }

/** The class of the cells of a row: what is collected, what leaves by transfer and a loan collected in full have a colour of their own. */
function cellClass(item, group) {
  if (item?.kind === "collection" || (item?.kind === "loan" && collectedInFull(item))) {
    return "collected"
  }

  return item?.direction === "out" ? "transfer-out" : group?.cell ?? null
}

/** The category of a row, after the mark of the shared ones, which needs no category to show. */
function categoryMark(item, categories) {
  const category = categories[item?.category_id]

  if (!item?.shares?.length) {
    return category ?? "-"
  }

  return <span style={{ whiteSpace: "nowrap" }}><SharedMark expense={item} />{category ? ` ${category}` : null}</span>
}

/** The class of a description cell, which has a minimum width (`td.description`), added to those of its row. */
function descriptionClass(className) {
  return className ? `${className} description` : "description"
}

/** What the columns after the amount say of a record. */
function Details({ item, target, categories, className }) {
  // Incomes and transfers have no category, nor has a collection: an empty cell there keeps the description in its column, aligned with the others.
  // Which way the money of a transfer went is in its colour and the sign of the amount.
  if (item?.kind === "collection" || target === "incomes" || (target === "transfers" && item)) {
    return <>
      <TableCell className={className} />
      <TableCell className={descriptionClass(className)}>{item?.kind === "collection" ? whose(item) : item?.description ?? "-"}</TableCell>
    </>
  }

  if (target === "lent" && item) {
    return <>
      <TableCell className={className}>{categories[item.category_id] ?? "-"}</TableCell>
      <TableCell className={descriptionClass(className)}>{whose(item)}</TableCell>
    </>
  }

  // The cell with the mark of a shared expense takes the blue of what is lent, and keeps the mark of a search result.
  // Once every part was collected it takes the colour of what was collected.
  const markColor = item?.shares?.every(collectedInFull) ? "collected" : "lent"
  const markClass = item?.shares?.length ? `${markColor}${className?.includes("highlight") ? " highlight" : ""}` : className

  return <>
    <TableCell className={markClass}>{categoryMark(item, categories)}</TableCell>
    <TableCell className={descriptionClass(className)}>{item?.description ?? "-"}</TableCell>
  </>
}

function ShownItem({ categories, setState, item, source, target = "expenses", className = null, openModal = () => null }) {
  const navigate = useNavigate()

  // A recurring expense is one rule: on a charge after the first one it asks whether to end the rule from there or to delete all of it
  // (the past charges too); the first charge has nothing before it to keep, so it only asks to delete the rule. The API asks for the scope.
  const recurring = target === "recurring"
  const [asking, setAsking] = useState(false)
  const [scope, setScope] = useState("following")

  // Something collected of a loan keeps it: the collection goes first. The excess of a collection goes with it.
  const locked = item?.collection
    ? "Overpaid loan"
    : item?.kind === "loan" && item.paid > 0 ? "Collected loan" : null

  function destroy() {
    if (recurring && canCut(item)) {
      setScope("following")
      setAsking(true)
      return
    }

    if (!confirm(recurring ? "Delete this recurring expense and all its charges?" : "Delete?")) {
      return
    }

    remove(recurring ? "?scope=all" : "")
  }

  function remove(query) {
    setAsking(false)
    setState(prev => ({
      ...prev,
      loading: true,
    }))

    axios.delete(
      `${api_url}/${item.kind === "loan" ? "lent" : item.kind === "collection" ? "collections" : RESOURCES[target]}/${item.id}${query}`,
      {
        headers: {
          Authorization: `Bearer ${localStorage.getItem("token")}`,
        },
      }
    )
    .then(() => {
      window.location.reload()
    })
    .catch(err => {
      setState(prev => ({ ...prev, loading: false }))

      if (err?.status === 401) {
        localStorage.removeItem("token")
        navigate("/login")
        return
      }

      // The API keeps what something was collected of.
      alert("It could not be deleted. If something was collected of it, delete the collection first.")
    })
  }

  return (
    <>
      <TableCell className={className}>{formatDate(item?.occurrence_date ?? item?.date)}</TableCell>
      <TableCell className={className} sx={{ whiteSpace: "nowrap" }}>{numberFormat(monthlyAmount(item) ?? "-", 2, currencySymbol(source.currency))}</TableCell>
      <Details item={item} target={target} categories={categories} className={className} />
      <TableCell className={className}>
        <ButtonGroup size="small">
          <Button variant="contained" color="warning" onClick={() => openModal(target === "transfers" ? item : { ...item, source_id: source.id })}>✎</Button>
          {locked
            ? <Tooltip title={locked}><span><Button variant="contained" color="error" disabled>⌫</Button></span></Tooltip>
            : <Button variant="contained" color="error" onClick={destroy}>⌫</Button>}
        </ButtonGroup>
        {asking && <Dialog open onClose={() => setAsking(false)}>
          <DialogTitle>Delete recurring expense</DialogTitle>
          <DialogContent>
            <RadioGroup value={scope} onChange={e => setScope(e.target.value)}>
              <FormControlLabel value="following" control={<Radio size="small" />} label={<>
                This and following charges <Typography component="span" variant="caption" color="text.secondary">stops charging from {formatDate(item.occurrence_date)}, the earlier ones stay</Typography>
              </>} />
              <FormControlLabel value="all" control={<Radio size="small" />} label={<>
                The whole rule <Typography component="span" variant="caption" color="text.secondary">deletes it with all its charges, the past ones too</Typography>
              </>} />
            </RadioGroup>
          </DialogContent>
          <DialogActions>
            <Button onClick={() => setAsking(false)}>Cancel</Button>
            <Button color="error" variant="contained" onClick={() => remove(deleteQuery(item, scope))}>Delete</Button>
          </DialogActions>
        </Dialog>}
      </TableCell>
    </>
  )
}

/**
 * The cells of a debt in its column (a debt has no source, so it is not a group of a source): its date, what it was, whom it is owed to (where the
 * category goes), its description, and `Pay`, ✎ and ⌫. A debt is deleted without its payments: they stay as ordinary expenses.
 */
function DebtCells({ debt, setState, className, simple, openDebtModal, payDebt }) {
  const navigate = useNavigate()
  // With something paid it stays: its payments are unlinked or deleted first. Every payment counts, also one billed later.
  const paid = (debt.total_paid ?? debt.paid) > 0
  const settled = (debt.total_pending ?? debt.pending) < 0.005

  function destroy() {
    if (!confirm("Delete this debt?")) {
      return
    }

    setState(prev => ({ ...prev, loading: true }))

    axios.delete(`${api_url}/debts/${debt.id}`, { headers: { Authorization: `Bearer ${localStorage.getItem("token")}` } })
    .then(() => window.location.reload())
    .catch(err => {
      setState(prev => ({ ...prev, loading: false }))

      if (err?.status === 401) {
        localStorage.removeItem("token")
        navigate("/login")
      }
    })
  }

  return (
    <>
      <TableCell className={className}>{formatDate(debt.date)}</TableCell>
      {/* What is left to pay (the whole amount while nothing is paid); the amount of the debt and what is paid are in the tooltip. */}
      <TableCell className={className} sx={{ whiteSpace: "nowrap" }}>
        <Tooltip title={`of ${numberFormat(debt.amount, 2, "$")} · paid ${numberFormat(debt.paid, 2, "$")}`}>
          <span>{numberFormat(debt.pending, 2, "$")}</span>
        </Tooltip>
      </TableCell>
      <TableCell className={className}>{debt.person}</TableCell>
      <TableCell className={descriptionClass(className)}>{debt.description ?? "-"}</TableCell>
      {!simple && <TableCell className={className}>
        <ButtonGroup size="small">
          <Button variant="contained" color="warning" onClick={() => openDebtModal(debt)}>✎</Button>
          {/* A disabled button takes no hover, so its tooltip goes on what wraps it. */}
          {paid
            ? <Tooltip title="Paid debt"><span><Button variant="contained" color="error" disabled>⌫</Button></span></Tooltip>
            : <Button variant="contained" color="error" onClick={destroy}>⌫</Button>}
          {settled
            ? <Tooltip title="Debt paid in full"><span><Button variant="contained" sx={{ bgcolor: CHIP_COLORS.peopleDebts, color: "rgba(0, 0, 0, 0.87)", fontWeight: "bold", "&:hover": { bgcolor: "#ffa726" } }} title="Pay" aria-label="Pay" disabled={settled} onClick={() => payDebt(debt)}>$</Button></span></Tooltip>
            : <Button variant="contained" sx={{ bgcolor: CHIP_COLORS.peopleDebts, color: "rgba(0, 0, 0, 0.87)", fontWeight: "bold", "&:hover": { bgcolor: "#ffa726" } }} title="Pay" aria-label="Pay" disabled={settled} onClick={() => payDebt(debt)}>$</Button>}
        </ButtonGroup>
      </TableCell>}
    </>
  )
}

/** `Collect`, for a record that is owed to the user, in its column. Disabled once nothing is left. */
function CollectButton({ record, openCollectModal }) {
  const button = <Button variant="contained" sx={{ bgcolor: CHIP_COLORS.lent, color: "rgba(0, 0, 0, 0.87)", fontWeight: "bold", "&:hover": { bgcolor: "#86c6dd" } }} title="Collect" aria-label="Collect" disabled={record.total_pending < 0.005} onClick={() => openCollectModal(collectRecord(record))}>$</Button>
  const paid = record.total_pending < 0.005 && record.forgiven == null

  // A disabled button takes no hover, so the tooltip goes on what wraps it.
  return paid ? <Tooltip title="Loan paid in full"><span>{button}</span></Tooltip> : button
}

/**
 * The cells of a record of what is owed to the user in its column: its date, what is left, who owes it, its description, and `Collect`, ✎ and ⌫.
 * A part of an expense is removed in its expense, and a loan with something collected stays until the collection goes.
 */
function LentCells({ record, setState, className, simple, openLentModal, openCollectModal }) {
  const navigate = useNavigate()
  const blocked = record.expense_id ? "Shared expense" : record.total_paid > 0 ? "Collected loan" : null

  function destroy() {
    if (!confirm("Delete this loan?")) {
      return
    }

    setState(prev => ({ ...prev, loading: true }))

    axios.delete(`${api_url}/lent/${record.id}`, { headers: { Authorization: `Bearer ${localStorage.getItem("token")}` } })
    .then(() => window.location.reload())
    .catch(err => {
      setState(prev => ({ ...prev, loading: false }))

      if (err?.status === 401) {
        localStorage.removeItem("token")
        navigate("/login")
      }
    })
  }

  return (
    <>
      <TableCell className={className}>{formatDate(record.date)}</TableCell>
      <TableCell className={className} sx={{ whiteSpace: "nowrap" }}>
        <Tooltip title={`of ${numberFormat(record.amount, 2, "$")} · collected ${numberFormat(record.paid, 2, "$")}${record.forgiven != null ? ` · forgiven ${numberFormat(record.forgiven, 2, "$")}` : ""}`}>
          <span>{numberFormat(record.pending, 2, "$")}</span>
        </Tooltip>
      </TableCell>
      <TableCell className={className}>{record.person}</TableCell>
      <TableCell className={descriptionClass(className)}>{record.description ?? "-"}</TableCell>
      {!simple && <TableCell className={className}>
        <ButtonGroup size="small">
          <Button variant="contained" color="warning" onClick={() => openLentModal(record)}>✎</Button>
          {blocked
            ? <Tooltip title={blocked}><span><Button variant="contained" color="error" disabled>⌫</Button></span></Tooltip>
            : <Button variant="contained" color="error" onClick={destroy}>⌫</Button>}
          <CollectButton record={record} openCollectModal={openCollectModal} />
        </ButtonGroup>
      </TableCell>}
    </>
  )
}

function SimpleItem({ categories, className, item, source, target = "expenses" }) {
  return (
    <>
      <TableCell className={className}>{formatDate(item?.occurrence_date ?? item?.date)}</TableCell>
      <TableCell className={className} sx={{ whiteSpace: "nowrap" }}>{numberFormat(monthlyAmount(item) ?? "-", 2, currencySymbol(source.currency))}</TableCell>
      <Details item={item} target={target} categories={categories} className={className} />
    </>
  )
}

/**
 * The rows go by block, in the order of `blocks` (see `tableBlocks`): a group of records, or everything as one list. The debts have a column
 * of their own at the end: the debt `index` is on the row `index`, which is always one of the first block, because the table makes that block
 * at least as tall as the number of debts; where a source has no record there is a `-`.
 */
export function ExpenseItem({ index, blocks, debts = [], state, setState, openModal, openIncomeModal, openTransferModal, openDebtModal = () => null, payDebt = () => null, lent = [], openLentModal = () => null, openCollectModal = () => null, categories }) {
  let position = index
  let block = blocks[0]

  for (const candidate of blocks) {
    block = candidate

    if (position < candidate.height) break

    position -= candidate.height
  }

  // The group the block is of, whose colour its empty cells take too; the mixed list has none, each of its rows has its own.
  // The collections are a block of the group of what is lent, with a colour of their own.
  const band = block.key === "collected"
    ? { ...TABLE_GROUPS.find(group => group.key === "lent"), cell: "collected" }
    : TABLE_GROUPS.find(group => group.key === block.key)
  const open = {
    expense: openModal,
    income: openIncomeModal,
    transfer: openTransferModal,
    // The row of a loan has no `expense_id` or totals of its own: they are what its collections say.
    loan: loan => openLentModal({ ...loan, total_paid: loan.paid, total_pending: loan.pending }),
    collection: collection => openCollectModal({ ...collection, amount: Math.round((collection.amount + collection.excess) * 100) / 100 }),
  }

  return (
    <TableRow key={`row_${index}`}>
      {visibleSources(state).map((source, idx) => {
        const entry = block.rows[idx]?.[position]
        const item = entry?.item
        const group = entry ? TABLE_GROUPS.find(candidate => candidate.key === entry.group) : band
        const className = cellClass(item, group)
        const target = group?.key ?? "expenses"
        // The record the search went to: its cells are marked for a moment (`td.highlight`).
        const record = item?.kind ?? group?.record
        // The search calls a loan and a part of an expense `lent`.
        const marked = !!item && (state.highlight?.type === record || (record === "loan" && state.highlight?.type === "lent")) && state.highlight?.id === item.id

        if (state.simple) return <SimpleItem
          key={`r${index}c${idx}`}
          categories={categories}
          className={`simple ${className ?? ""}${marked ? " highlight" : ""}`}
          target={target}
          item={item}
          source={source}
        />

        if (item) return <ShownItem
          key={`r${index}c${idx}`}
          categories={categories}
          setState={setState}
          source={source}
          target={target}
          className={marked ? `${className ?? ""} highlight` : className}
          item={item}
          // What was over in a collection is edited in the collection.
          openModal={item.collection ? () => open.collection(item.collection) : open[record]}
        />

        return Array(5).fill(null).map((_, i) => <TableCell key={`r${index}esp_${i}`} className={i === 3 ? descriptionClass(className) : className}>-</TableCell>)
      })}
      {debts.length > 0 && (debts[index]
        ? <DebtCells
          debt={debts[index]}
          setState={setState}
          simple={state.simple}
          // No fill while something is owed (the header says it is the debts); a paid one takes the mustard of the payments.
          className={[
            debts[index].pending < 0.005 && "debt",
            state.highlight?.type === "debt" && state.highlight?.id === debts[index].id && "highlight",
          ].filter(Boolean).join(" ") || undefined}
          openDebtModal={openDebtModal}
          payDebt={payDebt}
        />
        // The bands of the groups run through this column too: its empty cells take the colour of the block.
        : Array(state.simple ? 4 : 5).fill(null).map((_, i) => <TableCell key={`r${index}debt_${i}`} className={i === 3 ? descriptionClass(band?.cell) : band?.cell}>-</TableCell>))}
      {lent.length > 0 && (lent[index]
        ? <LentCells
          record={lent[index]}
          setState={setState}
          simple={state.simple}
          // No fill while something is owed, like the debts; a paid one takes the colour of what was collected. A forgiven one was not paid.
          className={[
            lent[index].pending < 0.005 && lent[index].forgiven == null && "collected",
            state.highlight?.type === "lent" && state.highlight?.id === lent[index].id && "highlight",
          ].filter(Boolean).join(" ") || undefined}
          openLentModal={openLentModal}
          openCollectModal={openCollectModal}
        />
        : Array(state.simple ? 4 : 5).fill(null).map((_, i) => <TableCell key={`r${index}lent_${i}`} className={i === 3 ? descriptionClass(band?.cell) : band?.cell}>-</TableCell>))}
    </TableRow>
  )
}
