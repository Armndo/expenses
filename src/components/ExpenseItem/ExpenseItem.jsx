import { api_url } from "@/env"
import { CHIP_COLORS, TABLE_GROUPS, canCut, currencySymbol, deleteQuery, formatDate, monthlyShare, numberFormat, visibleSources } from "@/utils/functions"
import { Button, ButtonGroup, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel, Radio, RadioGroup, TableCell, TableRow, Tooltip, Typography } from "@mui/material"
import axios from "axios"
import { useState } from "react"
import { useNavigate } from "react-router-dom"

function monthlyAmount(instalment) {
  if (!instalment) {
    return null
  }

  // A transfer shows what it means for this source: negative when it leaves, positive when it arrives.
  if (instalment.signed_amount !== undefined) {
    return instalment.signed_amount.toFixed(2)
  }

  return monthlyShare(instalment).toFixed(2)
}

const RESOURCES = { incomes: "incomes", transfers: "transfers", expenses: "expenses", recurring: "expenses", debts: "expenses", instalments: "expenses" }

/** A transfer has no category: where it goes, it shows whether the money leaves the source or arrives. The other account is not shown. */
function direction(item) {
  if (!item) {
    return "-"
  }

  return item.direction === "out" ? "⬆️" : "⬇️"
}

function ShownItem({ categories, setState, item, source, target = "expenses", className = null, openModal = () => null }) {
  const navigate = useNavigate()

  // A recurring expense is one rule: on a charge after the first one it asks whether to end the rule from there or to delete all of it
  // (the past charges too); the first charge has nothing before it to keep, so it only asks to delete the rule. The API asks for the scope.
  const recurring = target === "recurring"
  const [asking, setAsking] = useState(false)
  const [scope, setScope] = useState("following")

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
      `${api_url}/${RESOURCES[target]}/${item.id}${query}`,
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
      }
    })
  }

  return (
    <>
      <TableCell className={className}>{formatDate(item?.occurrence_date ?? item?.date)}</TableCell>
      <TableCell className={className} sx={{ whiteSpace: "nowrap" }}>{numberFormat(monthlyAmount(item) ?? "-", 2, currencySymbol(source.currency))}</TableCell>
      {/* Incomes have no category: the description takes its column too. */}
      {target === "incomes" ?
        <TableCell className={className} colSpan={2}>{item?.description ?? "-"}</TableCell> :
        <>
          <TableCell className={className}>{target === "transfers" ? direction(item) : categories[item?.category_id] ?? "-"}</TableCell>
          <TableCell className={className}>{item?.description ?? "-"}</TableCell>
        </>
      }
      <TableCell className={className}>
        <ButtonGroup size="small">
          <Button variant="contained" color="warning" onClick={() => openModal(target === "transfers" ? item : { ...item, source_id: source.id })}>✎</Button>
          <Button variant="contained" color="error" onClick={destroy}>⌫</Button>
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

  function destroy() {
    if (!confirm("Delete this debt? Its payments stay as ordinary expenses.")) {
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
      <TableCell className={className}>{debt.description ?? "-"}</TableCell>
      {!simple && <TableCell className={className}>
        <ButtonGroup size="small">
          <Button variant="contained" color="warning" onClick={() => openDebtModal(debt)}>✎</Button>
          <Button variant="contained" color="error" onClick={destroy}>⌫</Button>
          <Button variant="contained" sx={{ bgcolor: CHIP_COLORS.peopleDebts, color: "rgba(0, 0, 0, 0.87)", fontWeight: "bold", "&:hover": { bgcolor: "#ffa726" } }} title="Pay" aria-label="Pay" disabled={debt.pending < 0.005} onClick={() => payDebt(debt)}>$</Button>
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
      {target === "incomes" ?
        <TableCell className={className} colSpan={2}>{item?.description ?? "-"}</TableCell> :
        <>
          <TableCell className={className}>{target === "transfers" ? direction(item) : categories[item?.category_id] ?? "-"}</TableCell>
          <TableCell className={className}>{item?.description ?? "-"}</TableCell>
        </>
      }
    </>
  )
}

/**
 * The rows go by block, in the order of `blocks` (see `tableBlocks`): a group of records, or everything as one list. The debts have a column
 * of their own at the end: the debt `index` is on the row `index`, which is always one of the first block, because the table makes that block
 * at least as tall as the number of debts; where a source has no record there is a `-`.
 */
export function ExpenseItem({ index, blocks, debts = [], state, setState, openModal, openIncomeModal, openTransferModal, openDebtModal = () => null, payDebt = () => null, categories }) {
  let position = index
  let block = blocks[0]

  for (const candidate of blocks) {
    block = candidate

    if (position < candidate.height) break

    position -= candidate.height
  }

  // The group the block is of, whose colour its empty cells take too; the mixed list has none, each of its rows has its own.
  const band = TABLE_GROUPS.find(group => group.key === block.key)
  const open = { expense: openModal, income: openIncomeModal, transfer: openTransferModal }

  return (
    <TableRow key={`row_${index}`}>
      {visibleSources(state).map((source, idx) => {
        const entry = block.rows[idx]?.[position]
        const item = entry?.item
        const group = entry ? TABLE_GROUPS.find(candidate => candidate.key === entry.group) : band
        const className = group?.cell ?? null
        const target = group?.key ?? "expenses"
        // The record the search went to: its cells are marked for a moment (`td.highlight`).
        const marked = !!item && state.highlight?.type === group.record && state.highlight?.id === item.id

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
          openModal={open[group.record]}
        />

        return Array(5).fill(null).map((_, i) => <TableCell key={`r${index}esp_${i}`} className={className}>-</TableCell>)
      })}
      {debts.length > 0 && (debts[index]
        ? <DebtCells
          debt={debts[index]}
          setState={setState}
          simple={state.simple}
          // No fill of its own (the header says it is the debts); the orange is the one of the payments, in the sources.
          className={state.highlight?.type === "debt" && state.highlight?.id === debts[index].id ? "highlight" : undefined}
          openDebtModal={openDebtModal}
          payDebt={payDebt}
        />
        // The bands of the groups run through this column too: its empty cells take the colour of the block.
        : Array(state.simple ? 4 : 5).fill(null).map((_, i) => <TableCell key={`r${index}debt_${i}`} className={band?.cell}>-</TableCell>))}
    </TableRow>
  )
}
