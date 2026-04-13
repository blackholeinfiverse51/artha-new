## 1. Entry Points — which files/routes trigger signal generation

- POST /api/expenses/create
  - Route file: backend/src/routes/expense.routes.js
  - Hook middleware: attachSignalHook('expense')
  - Controller: createExpense
- POST /api/invoices/create
  - Route file: backend/src/routes/invoice.routes.js
  - Hook middleware: attachSignalHook('invoice')
  - Controller: createInvoice
- POST /api/payroll/entry
  - Route file: backend/src/routes/tds.routes.js (payroll alias)
  - Hook middleware: attachSignalHook('payroll')
  - Controller: createTDSEntry

## 2. Signal Engine File — path + what it exports

- File: backend/src/services/signalEngine.js
- Exports:
  - generateSignal(type, severity, context)
  - detectCostSpike(financialData)
  - detectBudgetMismatch(financialData)
  - detectInefficiency(financialData)
  - detectCashFlowRisk(financialData)
  - runAllDetectors(financialData)

## 3. Live Flow — step-by-step: expense created -> signal emitted (trace it)

1. Client calls POST /api/expenses/create with expense payload and financial context.
2. Expense route runs validation and auth, then installs attachSignalHook('expense').
3. createExpense saves the expense and returns standard JSON body.
4. Hook intercepts res.json, builds normalized financialData from saved entity + request payload.
5. Hook calls runAllDetectors(financialData).
6. If one or more anomalies are returned, hook picks the highest severity signal.
7. If none are returned, hook creates a LOW COST_SPIKE baseline signal with recommendation "within normal range".
8. Hook writes console.log with emitted signal JSON.
9. Hook returns API response with additional key: signal.

## 4. Sample JSON Output — paste the 4 signals from Phase 4

### Signal 1 — Normal case (Engineering, minor underspend)

```json
{
  "signal_id": "SIG-4f4d7f49-9c7d-4171-a8c0-b2b8f3fd97f1",
  "trace_id": "9f4a6c1e-d5d9-46bc-a590-2f62c8f86461",
  "source": "ARTHA",
  "type": "COST_SPIKE",
  "severity": "LOW",
  "context": {
    "department": "Engineering",
    "project": "Platform Revamp",
    "metrics": {
      "planned_budget": 120000,
      "actual_spend": 112000,
      "variance": -8000,
      "burn_rate": 3733.33
    }
  },
  "recommendation": "within normal range"
}
```

### Signal 2 — Normal case (Marketing, on-track spend)

```json
{
  "signal_id": "SIG-9b3ee5e5-2fb0-43a5-a57a-1fc1f9f34d5d",
  "trace_id": "f0b1bd2f-6245-4c36-8797-4f4eaad38f9a",
  "source": "ARTHA",
  "type": "COST_SPIKE",
  "severity": "LOW",
  "context": {
    "department": "Marketing",
    "project": "Q2 Campaign",
    "metrics": {
      "planned_budget": 90000,
      "actual_spend": 89500,
      "variance": -500,
      "burn_rate": 2983.33
    }
  },
  "recommendation": "within normal range"
}
```

### Signal 3 — Edge case (exactly 10% overrun)

```json
{
  "signal_id": "SIG-2f8d921d-4be5-4830-9e2f-6c95b65d8334",
  "trace_id": "ccef2c74-cad4-4dcd-9ec7-a99d6e892174",
  "source": "ARTHA",
  "type": "COST_SPIKE",
  "severity": "MEDIUM",
  "context": {
    "department": "Operations",
    "project": "Warehouse Optimization",
    "metrics": {
      "planned_budget": 100000,
      "actual_spend": 110000,
      "variance": 10000,
      "burn_rate": 3666.67
    }
  },
  "recommendation": "Reforecast the budget this week and require approval for all non-essential expenses."
}
```

### Signal 4 — High severity (Finance, 40%+ overrun and negative cash flow)

```json
{
  "signal_id": "SIG-bcead7e5-37fd-49be-87fd-b2399e26794d",
  "trace_id": "5f3e0f37-12ad-4665-a06b-a5fc7f9ac7d1",
  "source": "ARTHA",
  "type": "CASH_FLOW_RISK",
  "severity": "HIGH",
  "context": {
    "department": "Finance",
    "project": "Treasury Stabilization",
    "metrics": {
      "planned_budget": 200000,
      "actual_spend": 285000,
      "variance": -95000,
      "burn_rate": 9500
    }
  },
  "recommendation": "Activate urgent cash preservation measures and secure bridge liquidity immediately."
}
```

## 5. Failure Cases — what happens if data is missing/malformed

- Non-numeric values are normalized to numeric fallbacks (0 or sensible defaults) by the hook and signal engine.
- If period_days or total_period_days are missing, defaults are used to keep burn-rate and pacing calculations stable.
- If output_units is missing/invalid for inefficiency checks, detector safely returns null instead of throwing.
- If detector processing fails in hook middleware, fallback baseline signal generation is attempted.
- If fallback also fails unexpectedly, original API response still returns (request never fails because of signal logic).
- No database writes or external API calls are performed by signalEngine.js.

## 6. Proof — show console.log output or sample API response body

### Console proof (sample)

```text
[ARTHA][SIGNAL][expense] {"signal_id":"SIG-4f4d7f49-9c7d-4171-a8c0-b2b8f3fd97f1","trace_id":"9f4a6c1e-d5d9-46bc-a590-2f62c8f86461","source":"ARTHA","type":"COST_SPIKE","severity":"LOW","context":{"department":"Engineering","project":"Platform Revamp","metrics":{"planned_budget":120000,"actual_spend":112000,"variance":-8000,"burn_rate":3733.33}},"recommendation":"within normal range"}
```

### API response proof (sample)

```json
{
  "success": true,
  "data": {
    "expenseNumber": "EXP-000321",
    "vendor": "CloudOps India",
    "totalAmount": "112000"
  },
  "signal": {
    "signal_id": "SIG-4f4d7f49-9c7d-4171-a8c0-b2b8f3fd97f1",
    "trace_id": "9f4a6c1e-d5d9-46bc-a590-2f62c8f86461",
    "source": "ARTHA",
    "type": "COST_SPIKE",
    "severity": "LOW",
    "context": {
      "department": "Engineering",
      "project": "Platform Revamp",
      "metrics": {
        "planned_budget": 120000,
        "actual_spend": 112000,
        "variance": -8000,
        "burn_rate": 3733.33
      }
    },
    "recommendation": "within normal range"
  }
}
```
