/* eslint-disable react/prop-types -- the project has no PropTypes; `state` is the one big object of MainView */
import { api_url } from "@/env"
import { debtError, debtPayload, rememberPeriod } from "@/utils/functions"
import { AttachMoneyTwoTone, CalendarMonthTwoTone, EventRepeatTwoTone, PersonTwoTone, TextSnippetTwoTone } from "@mui/icons-material"
import { Autocomplete, Button, Card, CardActions, CardContent, CardHeader, InputAdornment, TextField } from "@mui/material"
import axios from "axios"
import { useNavigate } from "react-router-dom"

/**
 * The form of a debt (phase 3.10b): whom it is owed to, how much, when and a description. A debt is in pesos
 * and has no source: it is not an expense, it is paid with the expenses that are linked to it.
 */
export function DebtModal({ state, setState }) {
  const navigate = useNavigate()
  const debt = state.debt
  // The people already in a debt, to write the same name the same way.
  const people = state.people.length > 0 ? state.people.map(person => person.name) : [...new Set((state.allDebts ?? []).map(other => other.person))]

  function edit(field, value) {
    setState(prev => ({ ...prev, debt: { ...prev.debt, [field]: value !== "" ? value : null } }))
  }

  function close() {
    setState(prev => ({ ...prev, debtModal: false, debt: null }))
  }

  function save() {
    const error = debtError(debt)

    if (error) {
      alert(error)
      return
    }

    setState(prev => ({ ...prev, loading: true }))

    const headers = { Authorization: `Bearer ${localStorage.getItem("token")}` }
    const body = debtPayload(debt)
    const request = debt.id
      ? axios.put(`${api_url}/debts/${debt.id}`, body, { headers })
      : axios.post(`${api_url}/debts`, body, { headers })

    request
    .then(res => {
      // The debt is in the column of the month of its date.
      rememberPeriod(`${res?.data?.date ?? body.date}`.slice(0, 7))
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
    state.debtModal && <div className={`expenses-modal show`} onClick={close}>
      <Card elevation={5} sx={{ borderRadius: "1rem" }} onClick={e => e.stopPropagation()}>
        <CardHeader title={debt?.id ? "Edit Debt" : "Add Debt"} subheader="What you owe to someone for something they paid for you." />
        <CardContent>
          <form onSubmit={() => null}>
            <Autocomplete
              freeSolo
              forcePopupIcon
              fullWidth
              sx={{ mb: "1rem" }}
              options={people}
              inputValue={debt?.person ?? ""}
              onInputChange={(_, value) => edit("person", value)}
              renderInput={params => <TextField
                {...params}
                required
                label="Person"
                placeholder="Whom you owe"
                slotProps={{
                  input: {
                    ...params.InputProps,
                    startAdornment: <>
                      <InputAdornment sx={{ mr: 1 }}>
                        <PersonTwoTone />
                      </InputAdornment>
                      {params.InputProps.startAdornment}
                    </>
                  },
                }}
              />}
            />
            <TextField
              required
              sx={{ width: "100%", mb: "1rem" }}
              label="Amount"
              type="number"
              placeholder={"0.01"}
              value={debt?.amount ?? ""}
              onChange={e => edit("amount", e.target.value)}
              slotProps={{
                input: { startAdornment: <InputAdornment sx={{ mr: 1 }}><AttachMoneyTwoTone /></InputAdornment> },
                htmlInput: { step: 0.01, min: 0 },
              }}
            />
            <TextField
              sx={{ width: "100%", mb: "1rem" }}
              required
              type="date"
              label="Date"
              id="debt-date"
              value={debt?.date ?? ""}
              onChange={e => edit("date", e.target.value)}
              slotProps={{
                input: {
                  endAdornment: <InputAdornment sx={{ ml: 1, cursor: "pointer" }} onClick={() => document.querySelector("#debt-date").showPicker()}>
                    <CalendarMonthTwoTone />
                  </InputAdornment>
                }
              }}
            />
            <TextField
              sx={{ width: "100%", mb: "1rem" }}
              label="Parts"
              type="number"
              placeholder={"2"}
              value={debt?.parts ?? ""}
              onChange={e => edit("parts", e.target.value)}
              slotProps={{ input: { startAdornment: <InputAdornment sx={{ mr: 1 }}><EventRepeatTwoTone /></InputAdornment> }, htmlInput: { step: 1, min: 1, max: 600 } }}
            />
            <TextField
              sx={{ width: "100%", mb: "1rem" }}
              label="Description"
              multiline
              rows={3}
              value={debt?.description ?? ""}
              onChange={e => edit("description", e.target.value)}
              placeholder="Describe your debt..."
              slotProps={{
                input: {
                  startAdornment: <InputAdornment sx={{ mr: 1 }}><TextSnippetTwoTone /></InputAdornment>,
                  sx: { alignItems: "flex-start" },
                },
              }}
            />
          </form>
        </CardContent>
        <CardActions sx={{ p: "1rem" }}>
          <Button color="success" type="button" variant="contained" onClick={save}>{debt?.id ? "update" : "save"}</Button>
          <Button color="error" type="button" variant="contained" onClick={close}>Close</Button>
        </CardActions>
      </Card>
    </div>
  )
}
