/* eslint-disable react/prop-types -- the project has no PropTypes; `state` is the one big object of MainView */
import { api_url } from "@/env"
import { AmountField, DateField, DescriptionField, SourceSelect } from "@/components/FormFields/FormFields"
import { FormModal } from "@/components/FormModal/FormModal"
import { RecordPreview } from "@/components/RecordPreview/RecordPreview"
import { activeSources, collectionError, collectionLines, collectionPayload, collectionPreview, formatDate, numberFormat, rememberPeriod, suggestedAmount } from "@/utils/functions"
import { Checkbox, FormControlLabel, Typography, Box } from "@mui/material"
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
  const lines = collectionLines(state.lent, state.debts, collection, left)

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
    <FormModal
      title={`${collection.id ? "Edit the payment of" : "Collect from"} ${collection.person}`}
      save={collection.id ? "update" : "collect"}
      onSave={save}
      onClose={close}
    >
      <form onSubmit={() => null}>
        <SourceSelect labelId="select-collect-source" label="Arrives in" value={collection.source_id} sources={sources} onChange={value => edit("source_id", +value)} />
        <DateField id="collect-date" value={collection.date} onChange={editDate} />
        <AmountField label="Amount received" value={collection.amount} onChange={value => edit("amount", value)} min={0} sx={over ? { mb: 0 } : undefined} />
        {/* Small and to the right, right under the amount, like the one of an income. */}
        {over && <Box className="skip-budget" sx={{ display: "flex", justifyContent: "flex-end", mb: ".25rem" }}>
          <FormControlLabel
            control={<Checkbox
              onChange={e => edit("skip_budget", e.target.checked)}
              checked={collection.skip_budget ?? false}
              color="default"
              sx={{ p: 0, m: "9px", mr: 0, ml: "4px", "& .MuiSvgIcon-root": { fontSize: "1rem" } }}
            />}
            label="Skip budget?"
            labelPlacement="start"
            sx={{ mr: 0, "& .MuiFormControlLabel-label": { fontSize: ".75rem" } }}
          />
        </Box>}
        {!left?.nothing && <RecordPreview state={state} kind="collection" />}
        {/* What happens to the loan closes the numbers of the preview, under the balance and the budget. */}
        {left && <Box className="loan-line" sx={{ mb: left.nothing ? "1rem" : ".75rem" }}>
          {left.nothing ? <Typography variant="body2" sx={{ color: "#c62828" }}>
            {left.person} owed nothing by {by}: a collection only pays what is dated up to it.
          </Typography> : <>
            {lines.map(line => <Typography key={line.key} variant="body2" sx={{ fontSize: ".8125rem", color: line.key !== "owe" && !left.partial && line.after <= 0.005 ? "#2e7d32" : "text.secondary" }}>
              {line.key === "owe" ? <>You owe {left.person} <strong>{numberFormat(line.before, 2, "$")}</strong></> : <>
                {line.key === "loan" ? "This loan" : line.key === "by" ? `By ${by}` : `${left.person} owes you`} {numberFormat(line.before, 2, "$")} → <strong>{numberFormat(line.after, 2, "$")}</strong>
              </>}
            </Typography>)}
            {(left.over >= 0.005 || left.partial) && <Typography variant="body2" sx={{ fontSize: ".8125rem", color: left.over >= 0.005 ? "#2e7d32" : "text.secondary" }}>
              {left.over >= 0.005 && <>Overpaid <strong>{numberFormat(left.over, 2, "$")}</strong> to income</>}
              {left.partial && <>There may be more loans up to {by} than the month on screen shows.</>}
            </Typography>}
          </>}
        </Box>}
        <DescriptionField placeholder="Describe your payment..." value={collection.description} onChange={value => edit("description", value)} />
      </form>
    </FormModal>
  )
}
