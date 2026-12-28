/* eslint-disable react/prop-types -- the project has no PropTypes; `state` is the one big object of MainView */
import { api_url } from "@/env"
import { RecordPreview } from "@/components/RecordPreview/RecordPreview"
import { selectHint } from "@/components/selectHint"
import { activeSources, collectionError, collectionPayload, collectionPreview, formatDate, numberFormat, rememberPeriod, sourceOptionLabel, suggestedAmount } from "@/utils/functions"
import { AttachMoneyTwoTone, CalendarMonthTwoTone, CreditCardTwoTone, TextSnippetTwoTone } from "@mui/icons-material"
import { Button, Card, CardActions, CardContent, CardHeader, Checkbox, FormControl, FormControlLabel, InputAdornment, InputLabel, MenuItem, Select, TextField, Typography } from "@mui/material"
import axios from "axios"
import { useNavigate } from "react-router-dom"

/** The form of a collection: what arrives from someone who owes, into an account or a card. One deposit, applied oldest first. */
export function CollectModal({ state, setState }) {
  const navigate = useNavigate()
  const collection = state.collection

  if (!state.collectModal || !collection) {
    return null
  }

  const sources = activeSources(state.sources, collection.source_id).filter(source => (source.currency ?? "MXN") === "MXN")

  const now = new Date()
  const shown = state.date ? state.date.slice(0, 7) : `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`
  const left = collectionPreview(state.lent, collection, { shown, original: state.collectionOriginal })
  // Without the records of the month to tell, an edit goes by what was over.
  const over = left ? !left.nothing && left.mayBeOver : collection.excess > 0
  const by = formatDate(collection.date)
  const owedSubheader = collection.id || !left ? undefined
    : `Owes you ${numberFormat(left.before, 2, "$")}${collection.owed - left.before >= 0.005 ? ` by ${by}, ${numberFormat(collection.owed, 2, "$")} in all` : ""}`

  /** A new collection keeps suggesting what is owed by its date, until another amount is written. */
  function editDate(value) {
    setState(prev => {
      const current = prev.collection
      const next = { ...current, date: value !== "" ? value : null }
      const suggested = !current.id && (current.amount == null || +current.amount === suggestedAmount(prev.lent, current))

      return { ...prev, collection: suggested ? { ...next, amount: suggestedAmount(prev.lent, next) } : next }
    })
  }

  function edit(field, value) {
    setState(prev => ({ ...prev, collection: { ...prev.collection, [field]: value !== "" ? value : null } }))
  }

  function close() {
    setState(prev => ({ ...prev, collectModal: false, collection: null }))
  }

  function save() {
    const error = collectionError(collection) ?? (left?.nothing ? `${collection.person} owed nothing by ${by}: a collection only pays what is dated up to it.` : null)

    if (error) {
      alert(error)
      return
    }

    const body = collectionPayload(collection)
    const headers = { Authorization: `Bearer ${localStorage.getItem("token")}` }

    setState(prev => ({ ...prev, loading: true }))

    const request = collection.id
      ? axios.put(`${api_url}/collections/${collection.id}`, body, { headers })
      : axios.post(`${api_url}/collections`, body, { headers })

    request
    .then(() => {
      rememberPeriod(body.date.slice(0, 7))
      window.location.reload()
    })
    .catch(err => {
      setState(prev => ({ ...prev, loading: false }))

      if (err?.status === 401) {
        localStorage.removeItem("token")
        navigate("/login")
        return
      }

      alert(`It could not be saved. A collection only pays what is dated up to it: check that ${collection.person} still owed something by ${by}.`)
    })
  }

  return (
    <div className="expenses-modal show" onClick={close}>
      <Card elevation={5} sx={{ borderRadius: "1rem" }} onClick={e => e.stopPropagation()}>
        <CardHeader
          title={`${collection.id ? "Edit the payment of" : "Collect from"} ${collection.person}`}
          subheader={owedSubheader}
        />
        <CardContent>
          <form onSubmit={() => null}>
            <TextField
              required
              sx={{ width: "100%", mb: "1rem" }}
              label="Amount received"
              placeholder={"0.01"}
              type="number"
              value={collection.amount ?? ""}
              onChange={e => edit("amount", e.target.value)}
              slotProps={{ input: { startAdornment: <InputAdornment sx={{ mr: 1 }}><AttachMoneyTwoTone /></InputAdornment> }, htmlInput: { step: 0.01, min: 0 } }}
            />
            {left?.nothing && <Typography variant="body2" sx={{ mt: "-.5rem", mb: "1rem", color: "#c62828" }}>
              {left.person} owed nothing by {by}: a collection only pays what is dated up to it.
            </Typography>}
            {left && !left.nothing && <Typography variant="body2" sx={{ mt: "-.5rem", mb: "1rem", color: !left.partial && left.after <= 0.005 ? "#2e7d32" : "text.secondary" }}>
              Loan {left.person} {numberFormat(left.before, 2, "$")} → <strong>{numberFormat(left.after, 2, "$")}</strong>
              {left.over >= 0.005 && <><br />Overpaid <strong>{numberFormat(left.over, 2, "$")}</strong> to income</>}
              {left.partial && <><br />There may be more loans up to {by} than the month on screen shows.</>}
            </Typography>}
            {over && <FormControlLabel
              control={<Checkbox
                onChange={e => edit("skip_budget", e.target.checked)}
                checked={collection.skip_budget ?? false}
                color="default"
                sx={{ p: 0, m: "2px 12px 0 8px", "& .MuiSvgIcon-root": { fontSize: "1.5rem" } }}
              />}
              label={<>
                <Typography>Skip budget</Typography>
                <Typography variant="caption" sx={{ display: "block", lineHeight: 1.3, color: "text.secondary" }}>The overpaid amount does not add to the budget.</Typography>
              </>}
              sx={{ width: "100%", mr: 0, mb: "1rem", alignItems: "flex-start" }} />}
            {!left?.nothing && <RecordPreview state={state} kind="collection" />}
            <FormControl fullWidth required sx={{ mb: "1rem" }}>
              <InputLabel id="select-collect-source" shrink>Arrives in</InputLabel>
              <Select
                labelId="select-collect-source"
                label="Arrives in"
                value={collection.source_id ?? ""}
                {...selectHint(collection.source_id, "Choose a source")}
                onChange={e => edit("source_id", +e.target.value)}
                startAdornment={<InputAdornment sx={{ mr: 1 }}><CreditCardTwoTone /></InputAdornment>}
              >
                {sources.map(source => <MenuItem key={source.id} value={source.id}>{sourceOptionLabel(source)}</MenuItem>)}
              </Select>
            </FormControl>
            <TextField
              required
              sx={{ width: "100%", mb: "1rem" }}
              type="date"
              label="Date"
              id="collect-date"
              value={collection.date?.slice(0, 10) ?? ""}
              onChange={e => editDate(e.target.value)}
              slotProps={{ input: { endAdornment: <InputAdornment sx={{ ml: 1, cursor: "pointer" }} onClick={() => document.querySelector("#collect-date").showPicker()}><CalendarMonthTwoTone /></InputAdornment> } }}
            />
            <TextField
              sx={{ width: "100%", mb: "1rem" }}
              label="Description"
              placeholder="Describe your payment..."
              multiline
              rows={2}
              value={collection.description ?? ""}
              onChange={e => edit("description", e.target.value)}
              slotProps={{ input: { startAdornment: <InputAdornment sx={{ mr: 1 }}><TextSnippetTwoTone /></InputAdornment>, sx: { alignItems: "flex-start" } } }}
            />
          </form>
        </CardContent>
        <CardActions sx={{ p: "1rem" }}>
          <Button color="success" type="button" variant="contained" onClick={save}>{collection.id ? "update" : "collect"}</Button>
          <Button color="error" type="button" variant="contained" onClick={close}>Close</Button>
        </CardActions>
      </Card>
    </div>
  )
}
