import { api_url } from "@/env"
import { selectHint } from "@/components/selectHint"
import { RecordPreview } from "@/components/RecordPreview/RecordPreview"
import { SharesFields } from "@/components/SharesFields/SharesFields"
import { CHIP_COLORS, EVERY_OPTIONS, activeCategories, activeSources, billingOf, canConvert, canCut, canLend, canShare, convertLoanPayload, collectedBefore, debtPeople, sharesError, sharesPayload, convertPayload, debtOptionLabel, debtsAvailable, expenseError, expensePayload, filterCategories, formatDate, payableDebts, rememberPeriod, scopeOf, scopeQuery, sourceOptionLabel, startOf } from "@/utils/functions"
import { AttachMoneyTwoTone, CalendarMonthTwoTone, CategoryTwoTone, CreditCardTwoTone, EventRepeatTwoTone, HandshakeTwoTone, PersonTwoTone, RepeatTwoTone, TextSnippetTwoTone } from "@mui/icons-material"
import { Autocomplete, Button, Card, CardActions, CardContent, CardHeader, Checkbox, Chip, FormControl, FormControlLabel, FormGroup, Box, InputAdornment, InputLabel, MenuItem, Radio, RadioGroup, Select, TextField, Typography } from "@mui/material"
import axios from "axios"
import { useNavigate } from "react-router-dom"

/** The label of a row of chips. */
const rowLabel = { fontSize: "13px" }

export function ExpensesModal({ state, setState }) {
  const navigate = useNavigate()

  function selectSource(value) {
    localStorage.setItem("lastSource", value)

    setState(prev => ({
      ...prev,
      expense: {
        ...prev.expense,
        source_id: value,
      },
      lastSource: value,
    }))
  }

  function selectCategory(value) {
    localStorage.setItem("lastCategory", value)

    setState(prev => ({
      ...prev,
      expense: {
        ...prev.expense,
        category_id: value,
      },
      lastCategory: value,
    }))
  }

  /** Whether the expense of the form can have parts of others, and the records of the ones it has (what was collected of them). */
  function sharing() {
    const allowed = Array.isArray(state.lent) && canShare(state.expense, billingOf(state.expense), state.sources.find(source => source.id === state.expense.source_id))
    const records = (state.lent ?? []).filter(record => state.expense.id && record.expense_id === state.expense.id)

    return { allowed, records, had: (state.expenseOriginal?.shares?.length ?? 0) > 0 }
  }

  /** What is wrong with the whole form. */
  function formError() {
    const { allowed, records } = sharing()
    const moved = state.expense.id && state.expense.date !== state.expenseOriginal?.date
    const collected = moved ? collectedBefore(records, state.expense.date) : null

    if (collected) {
      return `A part of this expense was collected on ${formatDate(collected)}: its date cannot be after that.`
    }

    return expenseError(state.expense) ?? (allowed ? sharesError(state.expense, records) : null)
  }

  /** The body of the request: the parts go when there are or there were some (an expense that can no longer have them loses them). */
  function body() {
    const expense = expensePayload(state.expense)
    const { allowed, had } = sharing()

    if (expense.category_id === 0) delete expense.category_id
    if (had || (allowed && state.expense.shares.length > 0)) expense.shares = allowed ? sharesPayload(state.expense) : []

    return expense
  }

  /** The API keeps what was collected of a part covered and dated before its collection, which the form does not always know. */
  function failed(err) {
    setState(prev => ({ ...prev, loading: false }))

    if (err?.status === 401) {
      localStorage.removeItem("token")
      navigate("/login")
      return
    }

    alert(sharing().had
      ? "It could not be saved. If something was collected of a part, that part cannot be removed or lowered, and the date of the expense cannot be after the collection."
      : "It could not be saved. Check the values and try again.")
  }

  function store() {
    const error = formError()

    if (error) {
      alert(error)
      return
    }

    // Without the fields of the form itself, and with only what its way of billing uses (the others are cleared).
    const expense = body()

    setState(prev => ({
      ...prev,
      loading: true,
    }))

    axios.post(
      `${api_url}/expenses`,
      expense,
      {
        headers: {
          Authorization: `Bearer ${localStorage.getItem("token")}`,
        },
      }
    )
    .then(res => {
      rememberPeriod(res?.data?.period)
      window.location.reload()
    })
    .catch(failed)
  }

  function update() {
    const error = formError()

    if (error) {
      alert(error)
      return
    }

    // Without the fields of the form itself, and with only what its way of billing uses (the others are cleared).
    const expense = body()

    setState(prev => ({
      ...prev,
      loading: true,
    }))

    axios.put(
      `${api_url}/expenses/${expense.id}${scopeQuery(state.expense)}`,
      expense,
      {
        headers: {
          Authorization: `Bearer ${localStorage.getItem("token")}`,
        },
      }
    )
    .then(res => {
      rememberPeriod(res?.data?.period)
      window.location.reload()
    })
    .catch(failed)
  }

  /**
   * Converts the expense that is being edited into a debt (phase 3.10b): the debt takes what the form says plus the person, and the expense is
   * deleted, so it leaves its account and `Spent`; its payments are linked to the debt afterwards, from the expense that pays it.
   */
  function convert() {
    const error = expenseError(state.expense)

    if (error) {
      alert(error)
      return
    }

    if (!confirm("This expense becomes a debt: it leaves its account and Spent, and what you pay of it counts when you pay it. Continue?")) {
      return
    }

    setState(prev => ({ ...prev, loading: true }))

    axios.post(`${api_url}/debts`, convertPayload(state.expense), { headers: { Authorization: `Bearer ${localStorage.getItem("token")}` } })
    .then(res => {
      // The debt is in the column of the month of its date.
      rememberPeriod(`${res?.data?.date ?? state.expense.date}`.slice(0, 7))
      window.location.reload()
    })
    .catch(err => {
      setState(prev => ({ ...prev, loading: false }))

      if (err?.status === 401) {
        localStorage.removeItem("token")
        navigate("/login")
        return
      }

      alert("It could not be converted into a debt. An expense with parts of others, instalments or a repetition, or one that pays a debt, cannot be converted.")
    })
  }

  /** Converts the expense that is being edited into a loan: it keeps leaving its account and counting in `Spent`, and now it can be collected. */
  function lend() {
    const error = expenseError(state.expense)

    if (error) {
      alert(error)
      return
    }

    if (!confirm("This expense becomes a loan: it still leaves its account and counts in Spent, and you can collect it. Continue?")) {
      return
    }

    setState(prev => ({ ...prev, loading: true }))

    axios.post(`${api_url}/lent`, convertLoanPayload(state.expense), { headers: { Authorization: `Bearer ${localStorage.getItem("token")}` } })
    .then(() => window.location.reload())
    .catch(err => {
      setState(prev => ({ ...prev, loading: false }))

      if (err?.status === 401) {
        localStorage.removeItem("token")
        navigate("/login")
        return
      }

      alert("It could not be converted into a loan. An expense that is shared, billed next period, in instalments or repeated, or that pays a debt, cannot be converted.")
    })
  }

  /** The debt this expense pays (`null` for none). */
  function selectDebt(value) {
    setState(prev => ({ ...prev, expense: { ...prev.expense, debt_id: value } }))
  }

  /** How the expense bills: one payment, instalments or a repetition. Choosing one clears what the others use (the API takes only one of them). */
  function setBilling(mode) {
    setState(prev => ({
      ...prev,
      expense: {
        ...prev.expense,
        billing: mode,
        instalments: mode === "instalments" ? prev.expense.instalments : null,
        recurs_every: mode === "repeats" ? (prev.expense.recurs_every ?? 1) : null,
        ends_on: mode === "repeats" ? prev.expense.ends_on : null,
        custom_every: mode === "repeats" ? !!prev.expense.custom_every : false,
      },
    }))
  }

  /**
   * One chip of a choice of how the expense bills: only one is on. With `again`, touching the one that is on goes back to it. With `color`, its
   * border has it and, when on, its background too.
   */
  function billingChip(mode, label, again = null, color = null) {
    const chosen = billing === mode
    const tint = color && {
      border: `1px solid ${color}`,
      backgroundColor: chosen ? color : "transparent",
      "&.MuiChip-clickable:hover": { backgroundColor: chosen ? color : `${color}40` },
    }

    return <Chip
      role="radio"
      aria-checked={chosen}
      label={label}
      size="small"
      sx={{ fontSize: "13px", ...tint }}
      variant={chosen ? "filled" : "outlined"}
      onClick={() => chosen ? again && setBilling(again) : setBilling(mode)}
    />
  }

  /** The options of "Every" (month, 3 months, 6 months, year) or "Other", which shows a number of months of its own. */
  function selectEvery(value) {
    setState(prev => ({
      ...prev,
      expense: {
        ...prev.expense,
        recurs_every: value === "custom" ? (EVERY_OPTIONS.some(option => option.value === +prev.expense.recurs_every) ? 2 : prev.expense.recurs_every) : value,
        custom_every: value === "custom",
      },
    }))
  }

  /** What an edit of a charge of a rule applies to: this charge and the following ones, or all of them (the past ones too). */
  function setScope(scope) {
    setState(prev => ({ ...prev, expense: { ...prev.expense, scope } }))
  }

  function closeModal() {
    setState(prev => ({
      ...prev,
      modal: false,
      expense: null,
    }))
  }

  function editExpense(target, field, value) {
    const expense = {
      ...state[target],
      [field]: value !== "" ? value : null,
    }

    setState(prev => ({
      ...prev,
      [target]: expense,
    }))
  }

  const billing = billingOf(state.expense ?? {})
  // Editing a charge of a rule: it can cut (this and the following) or change all of it; the first charge has nothing before it to keep.
  const cuts = !!state.expense?.id && canCut(state.expense) && billing === "repeats"
  const following = scopeOf(state.expense ?? {}) === "following"
  // Converting, into a debt or a loan: only an expense that is saved and plain (`canConvert`, from what it was), and while the form still says
  // so: a repetition, instalments, a debt it pays or parts of others that are being added would be lost.
  const debtMode = billing === "debt"
  const lentMode = billing === "lent"
  const formSource = state.sources?.find(source => source.id === state.expense?.source_id)
  const originalSource = state.sources?.find(source => source.id === state.expenseOriginal?.source_id)
  const plain = debtMode || lentMode || (billing === "one" && !state.expense?.debt_id && !(state.expense?.shares?.length > 0))
  const convertible = plain && debtsAvailable(state.allDebts) && canConvert(state.expenseOriginal, originalSource)
  // A loan keeps its account, in pesos, and has no way to say it bills next period.
  const lendable = plain && Array.isArray(state.lent) && canLend(state.expenseOriginal, originalSource)
    && !state.expense?.next && (formSource?.currency ?? "MXN") === "MXN"
  // The debts a plain expense can pay.
  const payable = debtsAvailable(state.allDebts) && billing === "one" ? payableDebts(state.allDebts, state.expense?.debt_id ?? null) : []

  return (
    state.modal && <div className={`expenses-modal show`} onClick={closeModal}>
      <Card elevation={5} sx={{ borderRadius: "1rem" }} onClick={e => e.stopPropagation()}>
        <CardHeader title={debtMode ? "Convert to Debt" : lentMode ? "Convert to Loan" : state.expense?.id ? "Edit Expense" : "Add Expense"} />
        <CardContent>
          <form onSubmit={() => null}>
            {!debtMode && <FormControl fullWidth required>
              <InputLabel id="select-source" shrink>Source</InputLabel>
              <Select
                labelId="select-source"
                required
                onChange={e => selectSource(+e.target.value)}
                value={state.expense?.source_id ?? ""}
                {...selectHint(state.expense?.source_id, "Choose a source")}
                sx={{ width: "100%", mb: "1rem" }}
                label="Source"
                startAdornment={<InputAdornment sx={{ mr: 1 }}>
                  <CreditCardTwoTone />
                </InputAdornment>}
              >
                {activeSources(state.sources, state.expense?.source_id).filter(source => !lentMode || (source.currency ?? "MXN") === "MXN").map(source => <MenuItem key={`source_${source.id}`} value={source.id}>{sourceOptionLabel(source)}</MenuItem>)}
              </Select>
            </FormControl>}
            {debtMode && <Autocomplete
              freeSolo
              forcePopupIcon
              fullWidth
              sx={{ mb: "1rem" }}
              options={debtPeople(state.people, state.allDebts)}
              inputValue={state.expense?.person ?? ""}
              onInputChange={(_, value) => editExpense("expense", "person", value)}
              renderInput={params => <TextField
                {...params}
                required
                label="Owed to"
                placeholder="Whom you owe"
                slotProps={{ input: { ...params.InputProps, startAdornment: <InputAdornment sx={{ mr: 1 }}><PersonTwoTone /></InputAdornment> } }}
              />}
            />}
            {lentMode && <Autocomplete
              freeSolo
              forcePopupIcon
              fullWidth
              sx={{ mb: "1rem" }}
              options={debtPeople(state.people, state.allDebts)}
              inputValue={state.expense?.person ?? ""}
              onInputChange={(_, value) => editExpense("expense", "person", value)}
              renderInput={params => <TextField
                {...params}
                required
                label="Lent to"
                placeholder="Who owes you"
                slotProps={{ input: { ...params.InputProps, startAdornment: <InputAdornment sx={{ mr: 1 }}><PersonTwoTone /></InputAdornment> } }}
              />}
            />}
            {following ? <Typography variant="body2" color="text.secondary" sx={{ mb: ".5rem" }}>
              Starts on the charge of <strong>{formatDate(state.expense.occurrence_date)}</strong>
            </Typography> : <TextField
              // When converting there is no "Billed next period?" under it to give the amount some air.
              sx={{ width: "100%", mb: debtMode || lentMode ? "1rem" : 0 }}
              required
              type="date"
              label={billing === "repeats" ? "First charge" : "Date"}
              id="modal-date"
              value={state.expense?.date ?? ""}
              onChange={e => editExpense("expense", "date", e.target.value)}
              slotProps={{
                input: {
                  endAdornment: <InputAdornment sx={{ ml: 1, cursor: "pointer" }} onClick={() => document.querySelector("#modal-date").showPicker()}>
                    <CalendarMonthTwoTone/>
                  </InputAdornment>
                }
              }}
            />}
            {!debtMode && !lentMode && <FormGroup sx={{ float: "right" }}>
              <FormControlLabel
                control={<Checkbox
                  onChange={e => editExpense("expense", "next", e.target.checked)}
                  checked={state.expense?.next ?? false}
                  color="default"
                  sx={{ p: 0, m: "9px", mr: 0, ml: "4px", "& .MuiSvgIcon-root": { fontSize: "1rem" }}}
                />}
                label="Billed next period?"
                labelPlacement="start"
                sx={{ mr: 0, "& .MuiFormControlLabel-label": { fontSize: ".75rem" }}} />
            </FormGroup>}
            <TextField
              required
              sx={{ width: "100%" }}
              label={billing === "repeats" ? "Amount per charge" : "Amount"}
              type="number"
              placeholder={"0.01"}
              value={state.expense?.amount ?? ""}
              onChange={e => editExpense("expense", "amount", e.target.value)}
              slotProps={{
                input: {
                  startAdornment: <InputAdornment sx={{ mr: 1 }}>
                    <AttachMoneyTwoTone />
                  </InputAdornment>
                },
                htmlInput: {
                  step: 0.01,
                }
              }}
            />
            {/* The rows of chips, with the same space between them as with what is above and below. */}
            <Box sx={{ my: ".5rem", display: "flex", flexDirection: "column", gap: ".5rem" }}>
              <Box sx={{ display: "flex", alignItems: "center", gap: ".75rem" }}>
                <Typography color="text.secondary" sx={rowLabel}>How it bills</Typography>
                <Box role="radiogroup" aria-label="How it bills" sx={{ display: "flex", flexWrap: "wrap", gap: ".5rem" }}>
                  {billingChip("one", "Once")}
                  {billingChip("instalments", "Instalments", null, CHIP_COLORS.instalments)}
                  {billingChip("repeats", "Repeats", null, CHIP_COLORS.recurring)}
                </Box>
              </Box>
              {(convertible || lendable) && <Box sx={{ display: "flex", alignItems: "center", gap: ".75rem" }}>
                <Typography color="text.secondary" sx={rowLabel}>Convert to</Typography>
                {/* Touching the chosen one again goes back to the expense. */}
                <Box role="radiogroup" aria-label="Convert to" sx={{ display: "flex", gap: ".5rem" }}>
                  {convertible && billingChip("debt", "Debt", "one", CHIP_COLORS.peopleDebts)}
                  {lendable && billingChip("lent", "Loan", "one", CHIP_COLORS.lent)}
                </Box>
              </Box>}
            </Box>
            {billing === "instalments" && <TextField
              sx={{ width: "100%", mb: "1rem" }}
              required
              label="Instalments"
              placeholder={"2"}
              type="number"
              value={state.expense?.instalments ?? ""}
              onChange={e => editExpense("expense", "instalments", e.target.value)}
              slotProps={{
                input: {
                  startAdornment: <InputAdornment sx={{ mr: 1 }}>
                    <EventRepeatTwoTone />
                  </InputAdornment>
                },
                htmlInput: {
                  step: 1,
                  min: 2,
                  max: 36,
                }
              }}
            />}
            {cuts && <Box sx={{ mb: "1rem" }}>
              <Typography variant="caption" color="text.secondary">Apply to</Typography>
              <RadioGroup value={following ? "following" : "all"} onChange={e => setScope(e.target.value)}>
                <FormControlLabel value="following" control={<Radio size="small" />} label={<>
                  This and following charges <Typography component="span" variant="caption" color="text.secondary">from {formatDate(state.expense.occurrence_date)}, the earlier ones stay</Typography>
                </>} />
                <FormControlLabel value="all" control={<Radio size="small" />} label={<>
                  All charges <Typography component="span" variant="caption" color="text.secondary">from {formatDate(state.expense.date)}, the past ones change too</Typography>
                </>} />
              </RadioGroup>
            </Box>}
            {billing === "repeats" && <Box sx={{ display: "flex", gap: ".5rem", mb: "1rem" }}>
              <FormControl required sx={{ flex: 1 }}>
                <InputLabel id="select-every">Every</InputLabel>
                <Select
                  labelId="select-every"
                  label="Every"
                  value={state.expense?.custom_every ? "custom" : (state.expense?.recurs_every ?? 1)}
                  onChange={e => selectEvery(e.target.value)}
                  startAdornment={<InputAdornment sx={{ mr: 1 }}>
                    <RepeatTwoTone />
                  </InputAdornment>}
                >
                  {EVERY_OPTIONS.map(option => <MenuItem key={`every_${option.value}`} value={option.value}>{option.label}</MenuItem>)}
                  <MenuItem value="custom">Other</MenuItem>
                </Select>
              </FormControl>
              {state.expense?.custom_every && <TextField
                sx={{ flex: 1 }}
                required
                label="Months"
                placeholder={"2"}
                type="number"
                value={state.expense?.recurs_every ?? ""}
                onChange={e => editExpense("expense", "recurs_every", e.target.value)}
                slotProps={{ inputLabel: { shrink: true }, htmlInput: { step: 1, min: 1, max: 60 } }}
              />}
              <TextField
                sx={{ flex: 1 }}
                type="date"
                label="Until"
                value={state.expense?.ends_on ?? ""}
                onChange={e => editExpense("expense", "ends_on", e.target.value)}
                slotProps={{ inputLabel: { shrink: true }, htmlInput: { min: startOf(state.expense ?? {}) ?? undefined } }}
              />
            </Box>}
            {/* Becoming a loan moves no money, so there is nothing to preview. */}
            {!debtMode && !lentMode && <RecordPreview state={state} kind="expense" />}
            {/* A debt has no category: converting does not keep it. */}
            {!debtMode && <Autocomplete
                fullWidth
                autoHighlight
                sx={{ mb: "1rem" }}
                options={activeCategories(state.categories, state.expense?.category_id)}
                value={activeCategories(state.categories, state.expense?.category_id).find(category => category.id === state.expense?.category_id) ?? null}
                onChange={(_, category) => selectCategory(category ? category.id : 0)}
                getOptionLabel={category => `${category.alias ?? ""} ${category.name}`.trim()}
                isOptionEqualToValue={(option, value) => option.id === value.id}
                filterOptions={(options, { inputValue }) => filterCategories(options, inputValue)}
                noOptionsText="No categories"
                renderInput={params => <TextField
                  {...params}
                  label="Category"
                  placeholder="Search a category"
                  slotProps={{
                    input: {
                      ...params.InputProps,
                      startAdornment: <>
                        <InputAdornment sx={{ mr: 1 }}>
                          <CategoryTwoTone />
                        </InputAdornment>
                        {params.InputProps.startAdornment}
                      </>
                    },
                  }}
                />}
              />}
            {!debtMode && Array.isArray(state.lent) && canShare(state.expense, billing, state.sources.find(source => source.id === state.expense.source_id)) && <SharesFields
              expense={state.expense}
              people={state.people}
              onChange={changes => setState(prev => ({ ...prev, expense: { ...prev.expense, ...changes } }))}
            />}
            {/* A payment of a debt cannot be shared: with parts of others there is no debt to choose, so they are not lost. */}
            {payable.length > 0 && !(sharing().allowed && state.expense.shares?.length > 0) && <Autocomplete
              fullWidth
              autoHighlight
              sx={{ mb: "1rem" }}
              options={payable}
              value={payable.find(debt => debt.id === state.expense?.debt_id) ?? null}
              onChange={(_, debt) => selectDebt(debt?.id ?? null)}
              getOptionLabel={debtOptionLabel}
              isOptionEqualToValue={(option, value) => option.id === value.id}
              renderOption={({ key, ...props }, debt) => <li {...props} key={debt.id}>{debtOptionLabel(debt)}</li>}
              noOptionsText="No debts"
              renderInput={params => <TextField
                {...params}
                label="Pays debt"
                placeholder="Choose a debt"
                slotProps={{ input: { ...params.InputProps, startAdornment: <InputAdornment sx={{ mr: 1 }}><HandshakeTwoTone /></InputAdornment> } }}
              />}
            />}
            <TextField
              sx={{ width: "100%" }}
              label="Description"
              multiline
              rows={4}
              value={state.expense?.description ?? ""}
              onChange={e => editExpense("expense", "description", e.target.value)}
              placeholder="Describe your expense..."
              slotProps={{
                input: {
                  startAdornment: <InputAdornment sx={{ mr: 1 }}>
                    <TextSnippetTwoTone />
                  </InputAdornment>,
                  sx: {
                    alignItems: "flex-start"
                  }
                }
              }}
            />
          </form>
        </CardContent>
        <CardActions sx={{ p: "1rem" }}>
          <Button color="success" type="button" variant="contained" onClick={() => debtMode ? convert() : lentMode ? lend() : state.expense?.id ? update() : store()}>{debtMode ? "convert to debt" : lentMode ? "convert to loan" : state.expense?.id ? "update" : "save"}</Button>
          <Button color="error" type="button" variant="contained"  onClick={closeModal}>Close</Button>
        </CardActions>
      </Card>
    </div>
  )
}