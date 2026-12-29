import { api_url } from "@/env"
import { selectHint } from "@/components/selectHint"
import { AttachMoneyTwoTone } from "@mui/icons-material"
import { isCard, kindLabel, numberFormat, SPLIT_COLORS } from "@/utils/functions"
import { Box, Button, Card, CardActions, CardContent, CardHeader, Chip, FormControl, InputAdornment, InputLabel, MenuItem, Select, TextField, Tooltip, Typography } from "@mui/material"
import axios from "axios"
import { useEffect, useState } from "react"
import { useNavigate } from "react-router-dom"

// Light indigo, the colour of the exchange rate chip of the main view.
const RATE_BG = "#9fa8da"

const CURRENCIES = ["MXN", "USD"]
const NAME_MAX = 50

/** A button that is on (contained) or off (outlined), like the toggles of the Overview. */
function Toggle({ label, selected, onClick, disabled = false }) {
  return <Button size="small" variant={selected ? "contained" : "outlined"} onClick={onClick} disabled={disabled}>{label}</Button>
}

/** Whether `name` is taken by another of `items` (a trimmed, case-insensitive match, ignoring the one being edited). */
function nameTaken(items, name, currentId) {
  return items.some(item => item.id !== currentId && item.name.trim().toLowerCase() === name.trim().toLowerCase())
}

/** An integer written in a text field, or `null` when it is empty or not a whole number. */
function whole(value) {
  return /^\d+$/.test(`${value ?? ""}`.trim()) ? +value : null
}

/**
 * Creates, edits, disables and enables sources and categories. Nothing is ever deleted: a disabled one is hidden from the
 * pickers and takes no new movements, but it keeps showing in the months where it has movements and its money still counts.
 * `state.sources` and `state.categories` come from `GET /data`; after a change `reload` fetches them again and the modal
 * stays open so several can be changed in a row.
 *
 * The `Budget` tab edits the settings (`GET|PUT /settings`): an empty budget means none and an empty budget start means the same month
 * as the balance start. They change every month, so saving them reloads the page.
 */
export function ManageModal({ state, setState, reload }) {
  const navigate = useNavigate()
  const [tab, setTab] = useState("sources")
  const [form, setForm] = useState(null)
  const [saving, setSaving] = useState(false)
  // `{ balance_start: "YYYY-MM", budget_start: "YYYY-MM" or null, monthly_budget }`, `null` until they arrive.
  const [settings, setSettings] = useState(null)
  const budgetShown = !!state.manageModal && tab === "budget"

  // Asked every time the tab is shown, so it never holds what was typed and not saved.
  useEffect(() => {
    if (!budgetShown) {
      setSettings(null)
      return
    }

    let current = true

    axios.get(`${api_url}/settings`, { headers: { Authorization: `Bearer ${localStorage.getItem("token")}` } })
    .then(res => current && setSettings({
      balance_start: res.data.balance_start.slice(0, 7),
      budget_start: res.data.budget_start?.slice(0, 7) ?? null,
      monthly_budget: res.data.monthly_budget,
    }))
    .catch(err => {
      if (err?.status === 401) {
        localStorage.removeItem("token")
        navigate("/login")
      }
    })

    return () => {
      current = false
    }
  }, [budgetShown]) // eslint-disable-line react-hooks/exhaustive-deps -- `navigate` changes nothing that is asked

  function closeModal() {
    setForm(null)
    setState(prev => ({ ...prev, manageModal: false }))
  }

  /** Sends a request, reloads the data on success and handles the expired session like the rest of the app. */
  function send(request, refused = "The change could not be saved. Check the name is not repeated and the values are valid.") {
    setSaving(true)

    request
    .then(() => {
      setForm(null)
      reload()
    })
    .catch(err => {
      if (err?.status === 401) {
        localStorage.removeItem("token")
        navigate("/login")
        return
      }

      alert(refused)
    })
    .finally(() => setSaving(false))
  }

  const config = () => ({ headers: { Authorization: `Bearer ${localStorage.getItem("token")}` } })

  // ---- sources
  function newSource() {
    setForm({ type: "source", name: "", credit: false, cutoff: "", currency: "MXN" })
  }

  function editSource(source) {
    setForm({ type: "source", id: source.id, name: source.name, credit: isCard(source), cutoff: source.cutoff ?? "", currency: source.currency, hasMovements: source.has_movements, original: source })
  }

  function saveSource() {
    const name = form.name.trim()
    const cutoff = form.credit ? whole(form.cutoff) : null

    if (name === "" || name.length > NAME_MAX) {
      alert(`The name is required and has up to ${NAME_MAX} characters.`)
      return
    }

    if (nameTaken(state.sources, name, form.id)) {
      alert("There is already a source with that name (the disabled ones count: enable it instead).")
      return
    }

    if (form.credit && (cutoff === null || cutoff > 27)) {
      alert("The cutoff is a whole number from 0 to 27 (0 bills by calendar month).")
      return
    }

    if (!form.id) {
      send(axios.post(`${api_url}/sources`, { name, cutoff, currency: form.currency }, config()))
      return
    }

    const original = form.original
    const body = {}

    if (name !== original.name) body.name = name
    if (cutoff !== original.cutoff) body.cutoff = cutoff
    if (form.currency !== original.currency) body.currency = form.currency

    if (Object.keys(body).length === 0) {
      setForm(null)
      return
    }

    // Changing the cutoff of a card, or the currency, rewrites how its past months are counted.
    if (form.hasMovements && "cutoff" in body && body.cutoff !== null && original.cutoff !== null
      && !confirm(`Changing the cutoff of ${original.name} from ${original.cutoff} to ${body.cutoff} moves every past and future expense of this card to other periods: the balances, the debt and the budget carry of the past months will change. Continue?`)) {
      return
    }

    if (form.hasMovements && "currency" in body
      && !confirm(`Changing the currency of ${original.name} to ${body.currency} changes how all its history is converted to pesos. Continue?`)) {
      return
    }

    send(axios.put(`${api_url}/sources/${form.id}`, body, config()), "currency" in body
      ? `The change could not be saved. The currency of ${original.name} cannot change if it has loans, collections or shared expenses, which are in pesos.`
      : undefined)
  }

  function toggleSource(source) {
    if (!source.disabled) {
      const enabled = state.sources.filter(item => !item.disabled)
      const accounts = enabled.filter(item => !isCard(item))

      if (enabled.length <= 1) {
        alert("At least one source has to stay enabled.")
        return
      }

      if (!isCard(source) && accounts.length <= 1) {
        alert("At least one debit account has to stay enabled: the incomes need one.")
        return
      }

      const owes = isCard(source) && source.balance < 0 ? ` It still owes ${numberFormat(-source.balance, 2, "$")}: enable it again to record its payments.` : ""

      if (!confirm(`Disable ${source.name}? It will be hidden from the pickers and will not take new movements. It keeps showing in the months where it has movements, and its money still counts in the balance and the budget.${owes}`)) {
        return
      }
    }

    send(axios.put(`${api_url}/sources/${source.id}`, { disabled: !source.disabled }, config()))
  }

  // ---- categories
  function newCategory() {
    setForm({ type: "category", name: "", alias: "", color: "#9e9e9e", order: "" })
  }

  function editCategory(category) {
    setForm({ type: "category", id: category.id, name: category.name, alias: category.alias ?? "", color: category.color ?? "#9e9e9e", order: category.order ?? "", original: category })
  }

  function saveCategory() {
    const name = form.name.trim()
    const order = `${form.order}`.trim() === "" ? null : whole(form.order)

    if (name === "" || name.length > NAME_MAX) {
      alert(`The name is required and has up to ${NAME_MAX} characters.`)
      return
    }

    if (nameTaken(state.categories, name, form.id)) {
      alert("There is already a category with that name (the disabled ones count: enable it instead).")
      return
    }

    if ([...form.alias].length > 8) {
      alert("The alias is an emoji or a few characters, up to 8.")
      return
    }

    if (`${form.order}`.trim() !== "" && (order === null || order > 255)) {
      alert("The order is a whole number from 0 to 255.")
      return
    }

    const body = { name, alias: form.alias.trim() === "" ? null : form.alias.trim(), color: form.color, order }

    if (!form.id) {
      send(axios.post(`${api_url}/categories`, body, config()))
      return
    }

    send(axios.put(`${api_url}/categories/${form.id}`, body, config()))
  }

  function toggleCategory(category) {
    if (!category.disabled && !confirm(`Disable ${category.name}? It will be hidden from the pickers and no new expense can use it. Its old expenses keep it and still add up.`)) {
      return
    }

    send(axios.put(`${api_url}/categories/${category.id}`, { disabled: !category.disabled }, config()))
  }

  // ---- people (of the debts, both ways)
  function editPerson(person) {
    setForm({ type: "person", id: person.id, name: person.name, into: "" })
  }

  function savePerson() {
    const name = form.name.trim()

    if (name === "") {
      alert("The name is required.")
      return
    }

    if (nameTaken(state.people, name, form.id)) {
      alert("There is already a person with that name: merge them instead.")
      return
    }

    send(axios.put(`${api_url}/people/${form.id}`, { name }, config()))
  }

  function mergePerson() {
    const into = state.people.find(person => person.id === form.into)

    if (!into || !confirm(`Move everything of ${form.name} to ${into.name} and delete ${form.name}? It cannot be undone.`)) {
      return
    }

    send(axios.post(`${api_url}/people/${form.id}/merge`, { into: into.id }, config()))
  }

  /** The API keeps a person with history. */
  function deletePerson(person) {
    if (!confirm(`Delete ${person.name}?`)) {
      return
    }

    setSaving(true)

    axios.delete(`${api_url}/people/${person.id}`, config())
    .then(() => reload())
    .catch(err => {
      if (err?.status === 401) {
        localStorage.removeItem("token")
        navigate("/login")
        return
      }

      alert(`${person.name} has debts or payments, so it stays. Merge it into another person if it is a repeated one.`)
    })
    .finally(() => setSaving(false))
  }

  // ---- budget
  function editSettings(field, value) {
    setSettings(prev => ({ ...prev, [field]: value !== "" ? value : null }))
  }

  function saveSettings() {
    const { balance_start, budget_start, monthly_budget } = settings

    if (!/^\d{4}-\d{2}$/.test(balance_start ?? "")) {
      alert("Incorrect 'Balance start' format.")
      return
    }

    if (budget_start !== null && !/^\d{4}-\d{2}$/.test(budget_start)) {
      alert("Incorrect 'Budget start' format.")
      return
    }

    if (monthly_budget !== null && (isNaN(monthly_budget) || +monthly_budget < 0)) {
      alert("Incorrect 'Monthly budget' format.")
      return
    }

    setSaving(true)

    axios.put(`${api_url}/settings`, { balance_start, budget_start, monthly_budget: monthly_budget === null ? null : +monthly_budget }, config())
    .then(() => window.location.reload())
    .catch(err => {
      setSaving(false)

      if (err?.status === 401) {
        localStorage.removeItem("token")
        navigate("/login")
        return
      }

      alert("It could not be saved.")
    })
  }

  function budgetForm() {
    return settings && <form onSubmit={e => { e.preventDefault(); saveSettings() }}>
      <TextField
        required
        sx={{ width: "100%", mt: ".5rem", mb: "1rem" }}
        label="Balance start"
        type="month"
        value={settings.balance_start ?? ""}
        onChange={e => editSettings("balance_start", e.target.value)}
        slotProps={{ inputLabel: { shrink: true } }}
      />
      <TextField
        sx={{ width: "100%", mb: "1rem" }}
        label="Budget start"
        type="month"
        value={settings.budget_start ?? ""}
        onChange={e => editSettings("budget_start", e.target.value)}
        slotProps={{ inputLabel: { shrink: true } }}
      />
      <TextField
        sx={{ width: "100%" }}
        label="Monthly budget"
        type="number"
        placeholder="No budget"
        value={settings.monthly_budget ?? ""}
        onChange={e => editSettings("monthly_budget", e.target.value)}
        slotProps={{
          inputLabel: { shrink: true },
          input: { startAdornment: <InputAdornment sx={{ mr: 1 }}><AttachMoneyTwoTone /></InputAdornment> },
          htmlInput: { min: 0, step: 0.01 },
        }}
      />
    </form>
  }

  // Name and chips on the left (the chips go under the name when there is no room), the buttons on the right in one line.
  const row = { display: "flex", alignItems: "center", justifyContent: "space-between", gap: ".5rem", py: ".5rem", borderBottom: "1px solid #0000001f" }
  const info = { minWidth: 0, display: "flex", flexDirection: "column", alignItems: "flex-start", gap: ".25rem" }
  const chips = { display: "flex", flexWrap: "wrap", gap: ".25rem" }
  const actions = { flex: "none", display: "flex", gap: ".25rem" }

  function sourceList() {
    return <>
      {state.sources.map(source => <Box key={source.id} sx={row}>
        <Box sx={{ ...info, opacity: source.disabled ? 0.55 : 1 }}>
          <Typography sx={{ fontWeight: 500, overflowWrap: "anywhere" }}>{source.name}</Typography>
          <Box sx={chips}>
            <Chip size="small" sx={{ background: isCard(source) ? SPLIT_COLORS.credit : SPLIT_COLORS.debit }} label={kindLabel(source)} />
            {isCard(source) && <Chip size="small" variant="outlined" label={`Cutoff ${source.cutoff}`} />}
            {source.currency !== "MXN" && <Chip size="small" sx={{ background: RATE_BG }} label={source.currency} />}
            {source.disabled && <Chip size="small" color="warning" label="Disabled" />}
          </Box>
        </Box>
        <Box sx={actions}>
          <Button size="small" variant="outlined" onClick={() => editSource(source)} disabled={saving || source.disabled}>Edit</Button>
          <Button size="small" variant="outlined" color={source.disabled ? "success" : "warning"} onClick={() => toggleSource(source)} disabled={saving}>{source.disabled ? "Enable" : "Disable"}</Button>
        </Box>
      </Box>)}
      {state.sources.length === 0 && <Typography>No sources yet.</Typography>}
    </>
  }

  function categoryList() {
    return <>
      {state.categories.map(category => <Box key={category.id} sx={row}>
        <Box sx={{ ...info, flexDirection: "row", alignItems: "center", gap: ".5rem", flexWrap: "nowrap", opacity: category.disabled ? 0.55 : 1 }}>
          {category.order != null && <Typography sx={{ flex: "none", minWidth: "2ch", textAlign: "right", color: "text.secondary" }}>{category.order}.</Typography>}
          <span style={{ width: 14, height: 14, borderRadius: 3, background: category.color ?? "#9e9e9e", flex: "none" }} />
          <Typography sx={{ fontWeight: 500, overflowWrap: "anywhere", minWidth: 0 }}>{category.alias} {category.name}</Typography>
          {category.disabled && <Chip size="small" color="warning" label="Disabled" />}
        </Box>
        <Box sx={actions}>
          <Button size="small" variant="outlined" onClick={() => editCategory(category)} disabled={saving || category.disabled}>Edit</Button>
          <Button size="small" variant="outlined" color={category.disabled ? "success" : "warning"} onClick={() => toggleCategory(category)} disabled={saving}>{category.disabled ? "Enable" : "Disable"}</Button>
        </Box>
      </Box>)}
      {state.categories.length === 0 && <Typography>No categories yet.</Typography>}
    </>
  }

  function peopleList() {
    return <>
      {state.people.map(person => <Box key={person.id} sx={row}>
        <Box sx={info}>
          <Typography sx={{ fontWeight: 500, overflowWrap: "anywhere" }}>{person.name}</Typography>
        </Box>
        <Box sx={actions}>
          <Button size="small" variant="outlined" onClick={() => editPerson(person)} disabled={saving}>Edit</Button>
          {person.in_use
            ? <Tooltip title="Has debts, loans or payments: merge it into another person if it is a repeated one" enterTouchDelay={0}><span><Button size="small" variant="outlined" color="warning" disabled>Delete</Button></span></Tooltip>
            : <Button size="small" variant="outlined" color="warning" onClick={() => deletePerson(person)} disabled={saving}>Delete</Button>}
        </Box>
      </Box>)}
      {state.people.length === 0 && <Typography>Nobody yet: a person is added by saving a debt or a loan with their name.</Typography>}
    </>
  }

  function personForm() {
    const others = state.people.filter(person => person.id !== form.id)

    return <form onSubmit={e => { e.preventDefault(); savePerson() }}>
      <TextField
        required
        autoFocus
        sx={{ width: "100%", mb: "1.5rem" }}
        label="Name"
        placeholder="Name of the person"
        value={form.name}
        onChange={e => setForm(prev => ({ ...prev, name: e.target.value }))}
        slotProps={{ inputLabel: { shrink: true }, htmlInput: { maxLength: 255 } }}
      />
      {others.length > 0 && <>
        <Typography variant="body2" color="text.secondary" sx={{ mb: ".5rem" }}>Repeated? Merge it into another person, who keeps the debts, loans and payments.</Typography>
        <Box sx={{ display: "flex", gap: ".5rem" }}>
          <FormControl size="small" sx={{ flex: 1 }}>
            <InputLabel id="select-merge" shrink>Merge into</InputLabel>
            <Select labelId="select-merge" label="Merge into" value={form.into} {...selectHint(form.into, "Choose a person")} onChange={e => setForm(prev => ({ ...prev, into: e.target.value }))}>
              {others.map(person => <MenuItem key={person.id} value={person.id}>{person.name}</MenuItem>)}
            </Select>
          </FormControl>
          <Button variant="outlined" color="warning" onClick={mergePerson} disabled={saving || form.into === ""}>Merge</Button>
        </Box>
      </>}
    </form>
  }

  function sourceForm() {
    const kindLocked = Boolean(form.id) && form.hasMovements

    return <form onSubmit={e => { e.preventDefault(); saveSource() }}>
      <TextField
        required
        autoFocus
        sx={{ width: "100%", mb: "1rem" }}
        label="Name"
        placeholder="Name of the account or card"
        value={form.name}
        onChange={e => setForm(prev => ({ ...prev, name: e.target.value }))}
        slotProps={{ inputLabel: { shrink: true }, htmlInput: { maxLength: NAME_MAX } }}
      />
      <Box sx={{ mb: "1rem" }}>
        <Box sx={{ display: "flex", gap: ".5rem" }}>
          <Toggle label="Debit" selected={!form.credit} disabled={kindLocked} onClick={() => setForm(prev => ({ ...prev, credit: false }))} />
          <Toggle label="Credit" selected={form.credit} disabled={kindLocked} onClick={() => setForm(prev => ({ ...prev, credit: true, cutoff: prev.cutoff === "" ? 0 : prev.cutoff }))} />
        </Box>
        {kindLocked && <Typography variant="caption" color="text.secondary">The kind cannot change once the source has movements.</Typography>}
      </Box>
      {form.credit && <TextField
        required
        sx={{ width: "100%", mb: "1rem" }}
        label="Cutoff day"
        placeholder="0"
        type="number"
        helperText="The day the statement closes, from 0 to 27. 0 bills by calendar month."
        value={form.cutoff}
        onChange={e => setForm(prev => ({ ...prev, cutoff: e.target.value }))}
        slotProps={{ inputLabel: { shrink: true }, htmlInput: { min: 0, max: 27, step: 1 } }}
      />}
      <FormControl fullWidth>
        <InputLabel id="select-currency">Currency</InputLabel>
        <Select
          labelId="select-currency"
          label="Currency"
          value={form.currency}
          onChange={e => setForm(prev => ({ ...prev, currency: e.target.value }))}
        >
          {CURRENCIES.map(currency => <MenuItem key={currency} value={currency}>{currency}</MenuItem>)}
        </Select>
      </FormControl>
    </form>
  }

  function categoryForm() {
    return <form onSubmit={e => { e.preventDefault(); saveCategory() }}>
      <TextField
        required
        autoFocus
        sx={{ width: "100%", mb: "1rem" }}
        label="Name"
        placeholder="Name of the category"
        value={form.name}
        onChange={e => setForm(prev => ({ ...prev, name: e.target.value }))}
        slotProps={{ inputLabel: { shrink: true }, htmlInput: { maxLength: NAME_MAX } }}
      />
      <TextField
        sx={{ width: "100%", mb: "1rem" }}
        label="Alias"
        placeholder="🍔"
        helperText="An emoji or a few characters, shown before the name."
        value={form.alias}
        onChange={e => setForm(prev => ({ ...prev, alias: e.target.value }))}
       slotProps={{ inputLabel: { shrink: true } }}
      />
      <Box sx={{ display: "flex", alignItems: "center", gap: ".75rem", mb: "1rem" }}>
        <Typography>Colour</Typography>
        <input type="color" value={form.color} onChange={e => setForm(prev => ({ ...prev, color: e.target.value }))} style={{ width: 48, height: 32, border: 0, padding: 0, background: "none", cursor: "pointer" }} />
        <Typography variant="caption" color="text.secondary">{form.color}</Typography>
      </Box>
      <TextField
        sx={{ width: "100%" }}
        label="Order"
        placeholder="1"
        type="number"
        helperText="Where it goes in the lists (0 to 255); the lower ones come first."
        value={form.order}
        onChange={e => setForm(prev => ({ ...prev, order: e.target.value }))}
        slotProps={{ inputLabel: { shrink: true }, htmlInput: { min: 0, max: 255, step: 1 } }}
      />
    </form>
  }

  return (
    state.manageModal && <div className="expenses-modal show" onClick={closeModal}>
      <Card elevation={5} sx={{ borderRadius: "1rem", width: "min(92vw, 560px)", height: "min(540px, calc(100dvh - 2rem))", display: "flex", flexDirection: "column", overflow: "hidden" }} onClick={e => e.stopPropagation()}>
        <CardHeader title={form ? `${form.id ? "Edit" : "New"} ${form.type}` : "Manage"} sx={{ flex: "none" }} />
        {!form && <Box sx={{ px: "1rem", pb: ".5rem", display: "flex", gap: ".5rem", flex: "none" }}>
          <Toggle label="Sources" selected={tab === "sources"} onClick={() => setTab("sources")} />
          <Toggle label="Categories" selected={tab === "categories"} onClick={() => setTab("categories")} />
          {state.lent && <Toggle label="People" selected={tab === "people"} onClick={() => setTab("people")} />}
          <Toggle label="Budget" selected={tab === "budget"} onClick={() => setTab("budget")} />
        </Box>}
        <CardContent sx={{ overflowY: "auto", flex: 1, minHeight: 0 }}>
          {form
            ? { source: sourceForm, category: categoryForm, person: personForm }[form.type]()
            : { sources: sourceList, categories: categoryList, people: peopleList, budget: budgetForm }[tab]()}
        </CardContent>
        <CardActions sx={{ p: "1rem", flex: "none" }}>
          {form
            ? <>
              <Button color="success" type="button" variant="contained" onClick={{ source: saveSource, category: saveCategory, person: savePerson }[form.type]} disabled={saving}>{form.id ? "update" : "save"}</Button>
              <Button color="error" type="button" variant="contained" onClick={() => setForm(null)} disabled={saving}>Cancel</Button>
            </>
            : <>
              {tab === "budget" && <Button color="success" type="button" variant="contained" onClick={saveSettings} disabled={saving || !settings}>save</Button>}
              {(tab === "sources" || tab === "categories") && <Button color="success" type="button" variant="contained" onClick={tab === "sources" ? newSource : newCategory}>{tab === "sources" ? "New source" : "New category"}</Button>}
              <Button color="error" type="button" variant="contained" onClick={closeModal}>Close</Button>
            </>}
        </CardActions>
      </Card>
    </div>
  )
}
