# Review Packet: ARTHA Signal Engine Changes

Date: 2026-04-13
Scope: Backend-only signal detection and emission integration for ARTHA -> SETU pipeline (no decisioning, no workflow trigger logic).

## 1. Change Summary

Implemented a deterministic financial signal engine and attached non-blocking signal emission hooks to create/event API paths.

- Added pure signal generation + detector module.
- Added middleware hook that appends exactly one signal to successful create/event responses.
- Added route-level integration for expense, invoice, and payroll entry APIs.
- Added non-versioned route aliases for requested endpoint paths.

## 2. Files Changed

### New

- backend/src/services/signalEngine.js
- backend/src/middleware/signalHook.js
- review-packets/REVIEW_PACKET.md

### Updated

- backend/src/routes/expense.routes.js
- backend/src/routes/invoice.routes.js
- backend/src/routes/tds.routes.js
- backend/src/server.js

## 3. Functional Details

### Signal Engine

File: backend/src/services/signalEngine.js

Exports implemented:
- generateSignal(type, severity, context)
- detectCostSpike(financialData)
- detectBudgetMismatch(financialData)
- detectInefficiency(financialData)
- detectCashFlowRisk(financialData)
- runAllDetectors(financialData)

Conformance highlights:
- signal_id and trace_id generated via crypto.randomUUID().
- Output follows strict schema with only required fields.
- Detector thresholds match requested rules for COST_SPIKE, BUDGET_MISMATCH, INEFFICIENCY, CASH_FLOW_RISK.
- No DB writes, no external API calls.

### Response Hook

File: backend/src/middleware/signalHook.js

Behavior:
- Intercepts successful JSON responses.
- Builds normalized financialData from request payload + persisted entity.
- Calls runAllDetectors(financialData).
- Emits highest-severity detected signal.
- If none detected, emits LOW COST_SPIKE baseline with recommendation "within normal range".
- Logs emitted signal via console.log.
- On hook error, attempts fallback baseline signal and still does not block response.

## 4. API Integration Coverage

### Route Hooks Added

- POST /api/expenses/create
  - backend/src/routes/expense.routes.js
  - attachSignalHook('expense')

- POST /api/invoices/create
  - backend/src/routes/invoice.routes.js
  - attachSignalHook('invoice')

- POST /api/payroll/entry
  - backend/src/routes/tds.routes.js (payroll alias to TDS routes)
  - attachSignalHook('payroll')

### Alias Mounts Added

In backend/src/server.js:
- app.use('/api/expenses', expenseRoutes)
- app.use('/api/invoices', invoiceRoutes)
- app.use('/api/payroll', tdsRoutes)

## 5. Validation and Proof

### Static validation

Diagnostics run on all touched files:
- Result: No errors found.

### Runtime smoke test

Command:

Set-Location "c:\Users\A\Desktop\Artha\Artha-Final-Handover\backend"; node -e "import('./src/services/signalEngine.js').then((m)=>{const input={department:'Engineering',project:'Platform',planned_budget:100000,actual_spend:110000,period_days:10,total_period_days:30,inflow:50000,outflow:80000,output_units:100,current_balance:5000}; console.log('exports', Object.keys(m).sort().join(',')); console.log('signals', m.runAllDetectors(input).length);}).catch((e)=>{console.error(e); process.exit(1);});"

Observed output:
- exports detectBudgetMismatch,detectCashFlowRisk,detectCostSpike,detectInefficiency,generateSignal,runAllDetectors
- signals 3

## 6. Risk and Notes

- Hook middleware mutates outgoing success payload to include signal key; consumers expecting strict old payload shape should be verified.
- Financial mapping in hook uses safe defaults when request payload omits metrics; this preserves non-blocking behavior but may reduce signal precision unless callers provide richer financialData.
- Payroll endpoint is routed through existing TDS route group as requested alias path; business semantics should be reviewed if payroll domain evolves separately.

## 7. Recommendation

Proceed to add integration tests asserting:
- signal exists on all three target success responses,
- fallback baseline signal behavior when no detector triggers,
- response still succeeds when hook internals throw.
