/* eslint-disable react/prop-types -- the project has no PropTypes; `state` is the one big object of MainView */
import { api_url } from "@/env"
import { RecordPreview } from "@/components/RecordPreview/RecordPreview"
import { activeCategories, activeSources, filterCategories, formatDate, lentError, lentPayload, numberFormat, rememberPeriod, sourceOptionLabel } from "@/utils/functions"
import { AttachMoneyTwoTone, CalendarMonthTwoTone, EventRepeatTwoTone, CategoryTwoTone, CreditCardTwoTone, PersonTwoTone, TextSnippetTwoTone } from "@mui/icons-material"
import { Autocomplete, Box, Button, Card, CardActions, CardContent, CardHeader, FormControl, InputAdornment, InputLabel, MenuItem, Select, TextField, Typography } from "@mui/material"
import axios from "axios"
import { useNavigate } from "react-router-dom"

const ALREADY = "already"

/**
 * The form of what someone owes the user: a loan, which leaves an account or card and counts as spent, or what was `Already lent`, which
 * moves nothing. A part of an expense (`expense_id`) is changed in its expense, so here it can only be forgiven.
 */
export function LentModal({ state, setState }) {
  const navigate = useNavigate()
  const loan = state.loan

  if (!state.lentModal || !loan) {
    return null
  }

  const share = !!loan.expense_id
  const people = state.people.map(person => person.name)
  // A loan is in pesos.
  const sources = activeSources(state.sources, loan.source_id).filter(source => (source.currency ?? "MXN") === "MXN")
  const categories = activeCategories(state.categories, loan.category_id)

  function edit(field, value) {
    // Its own last account, not the one of the expenses. `Already lent` is not one.
    const remember = field === "source_id" && !!value

    if (remember) {
      localStorage.setItem("lastLentSource", value)
    }

    setState(prev => ({ ...prev, ...(remember ? { lastLentSource: value } : {}), loan: { ...prev.loan, [field]: value !== "" ? value : null } }))
  }

  function close() {
    setState(prev => ({ ...prev, lentModal: false, loan: null }))
  }

  /** The month a loan is billed in (by the cutoff of its source; `Already lent` goes by its date), to show it after saving. */
  function billedIn(body) {
    const month = body.date.slice(0, 7)

    if (!body.source_id) {
      return Promise.resolve(month)
    }

    return axios.get(`${api_url}/period`, {
      headers: { Authorization: `Bearer ${localStorage.getItem("token")}` },
      params: { source_id: body.source_id, date: body.date, next: false },
    })
    .then(res => res.data.period)
    .catch(() => month)
  }

  function send(method, url, body, { saved = null, refused = "It could not be saved." } = {}) {
    setState(prev => ({ ...prev, loading: true }))

    axios({ method, url: `${api_url}${url}`, data: body, headers: { Authorization: `Bearer ${localStorage.getItem("token")}` } })
    .then(async () => {
      if (saved) {
        rememberPeriod(await billedIn(saved))
      }

      window.location.reload()
    })
    .catch(err => {
      setState(prev => ({ ...prev, loading: false }))

      if (err?.status === 401) {
        localStorage.removeItem("token")
        navigate("/login")
        return
      }

      alert(refused)
    })
  }

  function save() {
    const error = lentError(loan, state.loanOriginal, state.lent)

    if (error) {
      alert(error)
      return
    }

    const body = lentPayload(loan)

    send(loan.id ? "put" : "post", loan.id ? `/lent/${loan.id}` : "/lent", body, {
      saved: body,
      refused: loan.id
        ? "It could not be saved. Once something is collected of a loan, its person cannot change, its date cannot be after the collection and its amount cannot be below what was collected."
        : "It could not be saved. Check the person, the amount, the date and the source.",
    })
  }

  function forgive() {
    if (!confirm(`Forgive the ${numberFormat(loan.total_pending, 2, "$")} ${loan.person} still owes? No money moves, and it can be undone.`)) {
      return
    }

    send("post", `/lent/${loan.id}/forgive`, {})
  }

  const title = share ? `${loan.person}'s part` : loan.id ? "Edit Lent" : "Add Lent"

  return (
    <div className="expenses-modal show" onClick={close}>
      <Card elevation={5} sx={{ borderRadius: "1rem" }} onClick={e => e.stopPropagation()}>
        <CardHeader title={title} subheader={share ? "A part of an expense: its amount is changed in the expense." : "What someone owes you."} />
        <CardContent>
          {share ? <Box>
            <Typography>{loan.description ?? "-"} · {formatDate(loan.date)}</Typography>
            <Typography>{numberFormat(loan.amount, 2, "$")}</Typography>
          </Box> : <form onSubmit={() => null}>
            <Autocomplete
              freeSolo
              forcePopupIcon
              fullWidth
              sx={{ mb: "1rem" }}
              options={people}
              inputValue={loan.person ?? ""}
              onInputChange={(_, value) => edit("person", value)}
              renderInput={params => <TextField
                {...params}
                required
                label="Person"
                placeholder="Who owes you"
                slotProps={{ input: { ...params.InputProps, startAdornment: <InputAdornment sx={{ mr: 1 }}><PersonTwoTone /></InputAdornment> } }}
              />}
            />
            <TextField
              required
              sx={{ width: "100%", mb: "1rem" }}
              label="Amount"
              type="number"
              placeholder={"0.01"}
              value={loan.amount ?? ""}
              onChange={e => edit("amount", e.target.value)}
              slotProps={{ input: { startAdornment: <InputAdornment sx={{ mr: 1 }}><AttachMoneyTwoTone /></InputAdornment> }, htmlInput: { step: 0.01, min: 0 } }}
            />
            <RecordPreview state={state} kind="loan" />
            <FormControl fullWidth required sx={{ mb: "1rem" }}>
              <InputLabel id="select-lent-source">From</InputLabel>
              <Select
                labelId="select-lent-source"
                label="From"
                value={loan.source_id ?? ALREADY}
                onChange={e => edit("source_id", e.target.value === ALREADY ? null : +e.target.value)}
                startAdornment={<InputAdornment sx={{ mr: 1 }}><CreditCardTwoTone /></InputAdornment>}
              >
                <MenuItem value={ALREADY}>Already lent</MenuItem>
                {sources.map(source => <MenuItem key={source.id} value={source.id}>{sourceOptionLabel(source)}</MenuItem>)}
              </Select>
            </FormControl>
            {loan.source_id && <Autocomplete
              fullWidth
              autoHighlight
              sx={{ mb: "1rem" }}
              options={categories}
              value={categories.find(category => category.id === loan.category_id) ?? null}
              onChange={(_, category) => edit("category_id", category?.id ?? null)}
              getOptionLabel={category => `${category.alias ?? ""} ${category.name}`.trim()}
              isOptionEqualToValue={(option, value) => option.id === value.id}
              filterOptions={(options, { inputValue }) => filterCategories(options, inputValue)}
              noOptionsText="No categories"
              renderInput={params => <TextField
                {...params}
                label="Category"
                placeholder="Search a category"
                slotProps={{ input: { ...params.InputProps, startAdornment: <InputAdornment sx={{ mr: 1 }}><CategoryTwoTone /></InputAdornment> } }}
              />}
            />}
            <TextField
              required
              sx={{ width: "100%", mb: "1rem" }}
              type="date"
              label="Date"
              id="lent-date"
              value={loan.date?.slice(0, 10) ?? ""}
              onChange={e => edit("date", e.target.value)}
              slotProps={{ input: { endAdornment: <InputAdornment sx={{ ml: 1, cursor: "pointer" }} onClick={() => document.querySelector("#lent-date").showPicker()}><CalendarMonthTwoTone /></InputAdornment> } }}
            />
            <TextField
              sx={{ width: "100%", mb: "1rem" }}
              label="Parts"
              type="number"
              placeholder={"2"}
              value={loan.parts ?? ""}
              onChange={e => edit("parts", e.target.value)}
              slotProps={{ input: { startAdornment: <InputAdornment sx={{ mr: 1 }}><EventRepeatTwoTone /></InputAdornment> }, htmlInput: { step: 1, min: 1, max: 600 } }}
            />
            <TextField
              sx={{ width: "100%", mb: "1rem" }}
              label="Description"
              placeholder="Describe your loan..."
              multiline
              rows={3}
              value={loan.description ?? ""}
              onChange={e => edit("description", e.target.value)}
              slotProps={{ input: { startAdornment: <InputAdornment sx={{ mr: 1 }}><TextSnippetTwoTone /></InputAdornment>, sx: { alignItems: "flex-start" } } }}
            />
          </form>}
          {loan.id && <Box sx={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: ".75rem", mt: ".5rem" }}>
            <Typography variant="body2" color="text.secondary">
              Collected {numberFormat(loan.total_paid ?? 0, 2, "$")} · {numberFormat(loan.total_pending ?? 0, 2, "$")} left
              {loan.forgiven != null && ` · forgiven ${numberFormat(loan.forgiven, 2, "$")} on ${formatDate(loan.forgiven_on)}`}
            </Typography>
            {loan.forgiven == null
              ? loan.total_pending >= 0.005 && <Button size="small" variant="outlined" color="warning" onClick={forgive}>Forgive</Button>
              : <Button size="small" variant="outlined" color="warning" onClick={() => send("delete", `/lent/${loan.id}/forgive`)}>Undo forgive</Button>}
          </Box>}
        </CardContent>
        <CardActions sx={{ p: "1rem" }}>
          {!share && <Button color="success" type="button" variant="contained" onClick={save}>{loan.id ? "update" : "save"}</Button>}
          <Button color="error" type="button" variant="contained" onClick={close}>Close</Button>
        </CardActions>
      </Card>
    </div>
  )
}
