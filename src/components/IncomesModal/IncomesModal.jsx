import { api_url } from "@/env"
import { AmountField, DateField, DescriptionField, SourceSelect } from "@/components/FormFields/FormFields"
import { FormModal } from "@/components/FormModal/FormModal"
import { RecordPreview } from "@/components/RecordPreview/RecordPreview"
import { incomeSources, rememberPeriod } from "@/utils/functions"
import { Checkbox, FormControlLabel, Typography } from "@mui/material"
import axios from "axios"
import { useNavigate } from "react-router-dom"

export function IncomesModal({ state, setState }) {
  const navigate = useNavigate()

  function selectSource(value) {
    localStorage.setItem("lastIncomeSource", value)

    setState(prev => ({
      ...prev,
      income: {
        ...prev.income,
        source_id: value,
      },
      lastIncomeSource: value,
    }))
  }

  function save() {
    const income = { ...state.income }

    if (income.amount === null || isNaN(income.amount) || +income.amount === 0) {
      alert("Incorrect 'Amount' format.")
      return
    }

    if (!income.source_id) {
      alert("Select a source.")
      return
    }

    income.amount = +income.amount

    setState(prev => ({
      ...prev,
      loading: true,
    }))

    const request = income.id
      ? axios.put(`${api_url}/incomes/${income.id}`, income, { headers: { Authorization: `Bearer ${localStorage.getItem("token")}` } })
      : axios.post(`${api_url}/incomes`, income, { headers: { Authorization: `Bearer ${localStorage.getItem("token")}` } })

    request
    .then(res => {
      rememberPeriod(res?.data?.period)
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

  function closeModal() {
    setState(prev => ({
      ...prev,
      incomeModal: false,
      income: null,
    }))
  }

  function editIncome(field, value) {
    setState(prev => ({
      ...prev,
      income: {
        ...prev.income,
        [field]: value !== "" ? value : null,
      },
    }))
  }

  return (
    state.incomeModal && <FormModal
      title={state.income?.id ? "Edit Income" : "Add Income"}
      save={state.income?.id ? "update" : "save"}
      onSave={save}
      onClose={closeModal}
    >
          <form onSubmit={e => e.preventDefault()}>
            <SourceSelect
              labelId="select-income-source"
              value={state.income?.source_id}
              sources={incomeSources(state.sources, state.income?.source_id)}
              onChange={value => selectSource(+value)}
            />
            <DateField id="income-modal-date" value={state.income?.date} onChange={value => editIncome("date", value)} />
            <AmountField value={state.income?.amount} onChange={value => editIncome("amount", value)} />
            <RecordPreview state={state} kind="income" />
            <FormControlLabel
              control={<Checkbox
                onChange={e => editIncome("skip_budget", e.target.checked)}
                checked={state.income?.skip_budget ?? false}
                color="default"
                sx={{ p: 0, m: "2px 12px 0 8px", "& .MuiSvgIcon-root": { fontSize: "1.5rem" }}}
              />}
              label={<>
                <Typography>Skip budget</Typography>
                <Typography variant="caption" sx={{ display: "block", lineHeight: 1.3, color: "text.secondary" }}>Salary, opening balance, loan repayment, etc.</Typography>
              </>}
              sx={{ width: "100%", mr: 0, mb: "1rem", alignItems: "flex-start" }} />
            <DescriptionField placeholder="Describe your income..." value={state.income?.description} onChange={value => editIncome("description", value)} />
          </form>
    </FormModal>
  )
}
