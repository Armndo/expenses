/* eslint-disable react/prop-types -- the project has no PropTypes; `state` is the one big object of MainView */
import { api_url } from "@/env"
import { AmountField, DateField, DescriptionField, PartsField, PersonField } from "@/components/FormFields/FormFields"
import { FormModal } from "@/components/FormModal/FormModal"
import { RecordPreview } from "@/components/RecordPreview/RecordPreview"
import { debtError, debtPayload, debtPeople, rememberPeriod } from "@/utils/functions"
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
  const people = debtPeople(state.people, state.allDebts)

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
    state.debtModal && <FormModal
      title={debt?.id ? "Edit Debt" : "Add Debt"}
      subheader="What you owe to someone for something they paid for you."
      save={debt?.id ? "update" : "save"}
      onSave={save}
      onClose={close}
    >
      <form onSubmit={() => null}>
        <PersonField label="Owed to" placeholder="Whom you owe" people={people} value={debt?.person} onChange={name => edit("person", name)} />
        <DateField id="debt-date" value={debt?.date} onChange={value => edit("date", value)} />
        <AmountField value={debt?.amount} onChange={value => edit("amount", value)} min={0} />
        <PartsField value={debt?.parts} onChange={value => edit("parts", value)} />
        <RecordPreview state={state} kind="debt" />
        <DescriptionField placeholder="Describe your debt..." value={debt?.description} onChange={value => edit("description", value)} />
      </form>
    </FormModal>
  )
}
