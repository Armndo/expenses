## 0.16.1 (2026-12-30)

### Fix

- **overview**: follow the card cutoffs in the chip of the month
- **overview**: mark the current month and the one on screen in the evolution

## 0.16.0 (2026-12-30)

### Feat

- **overview**: nothing changes until every request arrives
- **overview**: both source lists on a phone and a projected chip
- **overview**: bar behind each row on every width
- **overview**: chips in the header and the same top as the main view
- **overview**: redraw the evolution as agreed for the new screen
- **overview**: give the overview its own screen with the month compared
- **forms**: say what a collection leaves owed, and tidy the record forms
- **forms**: show balances and what is owed before saving
- **forms**: show the income balance early and title the payments
- **forms**: show transfer balances early and shrink Skip budget
- **forms**: standardize the record forms
- **table**: colour transfers by direction and mark collected loans

### Fix

- **loading**: show Loading... only when the load takes over half a second
- **overview**: half of the width for the list and the pie, and even columns
- **overview**: fit big amounts and grey out an unchanged figure
- **overview**: ask each month once and open From with its arrow
- **overview**: finish the month view after testing it

## 0.15.0 (2026-12-28)

### Feat

- **lent**: mark paid debts and loans and say why a button is off
- **lent**: convert an expense into a loan and tidy the expense form
- **lent**: lend, collect and share what others owe

### Fix

- **lent**: no preview for a collection with nothing to pay
- **lent**: remember the last account of a loan on its own
- **lent**: follow the collection date rule and the review findings

## 0.14.0 (2026-12-27)

### Feat

- **table**: group or ungroup the rows and read the new /data

## 0.13.0 (2026-12-14)

### Feat

- **debts**: show the debts in the table and create, convert and pay them
- **debts**: load the debts of the month and all of them

### Fix

- **debts**: hide the category when converting an expense into a debt

### Refactor

- **groups**: keep the groups of the table in one list

## 0.12.0 (2026-11-16)

### Feat

- **recurring**: cut a recurring expense from one of its charges

## 0.11.0 (2026-11-16)

### Feat

- **chips**: order the chips like the table and rename Debt, Owed and Last month owed
- **recurring**: add the recurring chip to the summary and a type to the overview
- **recurring**: add recurring expenses to the form, the table, the filters and the search

## 0.10.0 (2026-11-16)

### Feat

- **search**: search all the months from a global button
- **filters**: drop the date filter and colour the type chips
- **filters**: search and filter the records of the month from a view bar
- **preview**: preview the balance of a record and go to its month after saving
- **navigation**: go to today, sort the rows, search a category and see what a card owes

### Fix

- **filters**: keep the header of each source whole and dim the chips that lose rows

## 0.9.1 (2026-11-09)

### Fix

- **deps**: update the npm dependencies with security advisories

## 0.9.0 (2026-11-09)

### Feat

- **manage**: manage sources and categories and overview by source

### Fix

- keep the page from scrolling behind a modal
- **manage**: give the Manage modal a fixed height so it does not jump between tabs
- **manage**: fit the Manage modal and the Overview toggles on a phone

## 0.8.0 (2026-10-13)

### Feat

- **overview**: mark the month under the cursor in the three Evolution charts
- **overview**: draw Spent as bars and the lines straight
- **overview**: show the projection dotted and add the linear and log scales to Evolution
- **months**: stop the month picker and the arrows at the range and add the Evolution range toggle
- **overview**: end the evolution at the month on the screen and colour the budget by its sign
- **overview**: draw the evolution lines with the colours of the chips
- **incomes**: add the Skip budget checkbox to the income form

### Fix

- **overview**: colour a negative month the same on the linear and the log scale
- **overview**: remember the tab the Overview was left on
- **expenses**: go back to the login when the token expired while saving or deleting

## 0.7.0 (2026-10-11)

### Feat

- **overview**: put Spent across both columns and the other two charts below
- **overview**: add the pie and negatives, and the evolution charts
- **env**: mark everything that is not production in red

### Fix

- **overview**: keep the modal size per tab and fit many categories
- **overview**: lay out the evolution charts in a grid and use toggle buttons

## 0.6.0 (2026-10-11)

### Feat

- **settings**: add the budget start and a chip for the budget carry
- **settings**: add a settings modal and the monthly budget chip
- **deploy**: choose the environment instead of editing .env

### Fix

- **layout**: fit the card to the screen and scroll only the table
- **settings**: show the budget chip as just the amount

## 0.5.0 (2026-10-10)

### Feat

- **summary**: show the pending instalments chip before the balance
- **sources**: show Credit or Debit, list debit accounts for incomes, remember the transfer origin
- **expensestable**: show whether a card carries debt from earlier periods next to its name
- **expenseitem**: list transfers after the instalments and before the incomes
- **mainview**: blue Balance chip, debit-only origin in transfers and a 3-decimal rate chip
- **currency**: show other currencies, edit the exchange rate and convert between them
- **mainview**: show the month summary as chips and move Logout next to the arrows
- **monthpicker**: pick the month and year from a card between the previous and next arrows
- **mainview**: drop Income from the summary and let the action buttons wrap
- **expenseitem**: transfers first and incomes last, in amber, with an arrow and the description
- **expensestable**: hide chips at zero, add a Paid chip and keep the chips on one line
- **mainview**: call the debit accounts total Debit in the subtitle
- **transfersmodal**: add the Transfer button and modal, and cash and debt in the subtitle
- **expensestable**: show transfers in the grid and an owed or balance chip per source
- **expenseitem**: span the income description over the category column
- **expensestable**: translate the chip tooltips and call the cash chip In full
- **expensestable**: use a dot between all the source chips
- **mainview**: rename Total money to Balance and use a dot between the source chips
- **mainview**: show spent, income and total money from the API summary
- **mainview**: add Total money and rename the Add button to Expense
- **expensestable**: show incomes above expenses with a green background
- **incomesmodal**: add, edit and delete incomes from the main view
- implemented new number format function, and replaced current one accross all files
- **overviewmodal**: improved filtering of data, now accepting negatives
- **expensemodal**: added billed next period checkbox

### Fix

- **mainview**: drop the currency from the rate chip and tighten the summary chips on a phone
- **expensestable**: round the instalment share on whole cents like the API
- **expensestable**: round each instalment share to cents like the API
- **mainview**: let the expenses card use the full dynamic viewport height on mobile

## 0.4.0 (2025-11-17)

### Feat

- **overviewmodal**: implemented charts by amount or expenses, fixed barchart tooltip
- refactor readability of ExpenseItem, added unique keys to all mapped components
- wIP implementing OverviewModal
- **loginview**: added media queries to change width of login inputs
- **expensemodal**: added more validation and icons to make it look less empty
- fixed styles to match cellphone landscape and portrait
- **package.json**: changed deploy script
- **mainview**: changed "index" request to make it work with refactor
- **expensestable**: added alias (emoji) instead of name of category
- added categories to expensestable, to expenseitem, and send to backend
- **expensemodal**: adding category dropwdown for adding expenses
- **expensemodal**: media query for cellphone size for modal
- **expensesmodal**: added label in order to show the selected item
- **expensestable**: responsive table now working in both desktop and phone
- **expensestable**: reworked cell size for minimum width, added SimpleItem component for simple

### Fix

- changed empty endpoint to avoid CORS error
- **expensestable**: corrected overflow so it doesnt show up double, nor when it's not needed (auto)

## 0.3.0 (2025-07-06)

### Feat

- **mainview**: added variable to store date of last update/create
- **loader**: revamoed login loader and mainview loader
- **expensemodal**: revamped modal and form, improved colors
- **expresstable**: removed footer, added footer fields as chips
- **expensetable**: implemented MUI for ExpenseTable and ExpenseItem
- **mainview**: added card style for expenses table
- **loginview**: implemented mui login
- **loginview**: implementing better UI (WIP)

### Fix

- **expenseitem**: source_id wasn't being used when editing expense

## 0.2.0 (2025-03-19)

### Feat

- implemented incomes WIP, refactor expenses
- implemented app.yaml and .gcloudignore to serve in google app engine
- **expenseitem**: added confirm message before destroying expense (to prevent deletions in mobile)
- **mainview**: implemented change of date for expenses
- implemented ExpensesItem component, reduced ExpensesTable component
- **mainview**: componentization of expenses table and modal
- **mainview**: implementing fields for instalment expenses

## 0.1.0 (2025-02-24)

### Feat

- implemented commitizen versioning
- **functions**: minor corrections to autoRange and formatNumber params and code
- reworked MainView table, added simple mode, added new functions for number formatting
- changed token from session to local storage, implemented logout
- **mainview**: removed add expense button from table footer
- **mainview**: implemented modal for storing expenses
- **mainview**: implemented store, update and destroy expense requests
- **mainview**: implemented husk functionality to store, update and destroy expenses
- **mainview**: implemented tabulation and fetch of expenses per source
- **mainview**: implemented fetching of sources on loading view
- implemented login flow with redirection to MainView
- implemented router, implemented login views and first login and isLogged requests
- implemented relative paths/alias to project
- implemented deploy script
- implemented conventional commits

### Fix

- **mainview**: accidental removal of total amount of each source
