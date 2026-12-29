/* eslint-disable react/prop-types -- the project has no PropTypes; `state` is the one big object of MainView */
import { api_url } from "@/env"
import { AmountField, CategoryField, DateField, DescriptionField, PartsField, PersonField, SourceSelect } from "@/components/FormFields/FormFields"
import { FormModal } from "@/components/FormModal/FormModal"
import { RecordPreview } from "@/components/RecordPreview/RecordPreview"
import { activeCategories, activeSources, formatDate, lentError, lentPayload, numberFormat, rememberPeriod } from "@/utils/functions"
import { Box, Chip, MenuItem, Typography } from "@mui/material"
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

  const title = share ? `${loan.person}'s part` : loan.id ? "Edit Loan" : "Add Loan"

  // What was collected, with `Forgive`: a row of chips, like the others of the forms.
  const collected = loan.id && <Box className="chip-row" sx={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: ".5rem .75rem", mb: ".75rem" }}>
    <Typography color="text.secondary" sx={{ fontSize: "13px" }}>
      Collected {numberFormat(loan.total_paid ?? 0, 2, "$")} · {numberFormat(loan.total_pending ?? 0, 2, "$")} left
      {loan.forgiven != null && ` · forgiven ${numberFormat(loan.forgiven, 2, "$")} on ${formatDate(loan.forgiven_on)}`}
    </Typography>
    {loan.forgiven == null
      ? loan.total_pending >= 0.005 && <Chip label="Forgive" size="small" variant="outlined" color="warning" onClick={forgive} />
      : <Chip label="Undo forgive" size="small" variant="outlined" color="warning" onClick={() => send("delete", `/lent/${loan.id}/forgive`)} />}
  </Box>

  return (
    <FormModal
      title={title}
      subheader={share ? "A part of an expense: its amount is changed in the expense." : "What someone owes you."}
      save={share ? null : loan.id ? "update" : "save"}
      onSave={save}
      onClose={close}
    >
      {share ? <Box>
        <Typography>{loan.description ?? "-"} · {formatDate(loan.date)}</Typography>
        <Typography sx={{ mb: ".75rem" }}>{numberFormat(loan.amount, 2, "$")}</Typography>
        {collected}
      </Box> : <form onSubmit={() => null}>
        <SourceSelect
          labelId="select-lent-source"
          label="From"
          value={loan.source_id ?? ALREADY}
          sources={sources}
          onChange={value => edit("source_id", value === ALREADY ? null : +value)}
        >
          <MenuItem value={ALREADY}>Already lent</MenuItem>
        </SourceSelect>
        <PersonField label="Lent to" placeholder="Who owes you" people={people} value={loan.person} onChange={name => edit("person", name)} />
        <DateField id="lent-date" value={loan.date} onChange={value => edit("date", value)} />
        <AmountField value={loan.amount} onChange={value => edit("amount", value)} min={0} />
        {loan.source_id && <CategoryField categories={categories} value={loan.category_id} onChange={category => edit("category_id", category?.id ?? null)} />}
        <PartsField value={loan.parts} onChange={value => edit("parts", value)} />
        {collected}
        <RecordPreview state={state} kind="loan" />
        <DescriptionField placeholder="Describe your loan..." value={loan.description} onChange={value => edit("description", value)} />
      </form>}
    </FormModal>
  )
}
