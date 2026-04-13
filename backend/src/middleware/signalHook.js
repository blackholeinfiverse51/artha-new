import { generateSignal, runAllDetectors } from '../services/signalEngine.js';

const toNumber = (value, fallback = 0) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
};

const firstDefined = (...values) => values.find(value => value !== undefined && value !== null);

const severityScore = {
  LOW: 1,
  MEDIUM: 2,
  HIGH: 3,
};

const buildBaseContext = financialData => {
  const plannedBudget = toNumber(financialData?.planned_budget);
  const actualSpend = toNumber(financialData?.actual_spend);
  const periodDays = toNumber(financialData?.period_days, 1);

  return {
    department: String(financialData?.department || 'UNKNOWN'),
    project: String(financialData?.project || 'UNKNOWN'),
    metrics: {
      planned_budget: plannedBudget,
      actual_spend: actualSpend,
      variance: actualSpend - plannedBudget,
      burn_rate: periodDays > 0 ? actualSpend / periodDays : 0,
    },
  };
};

const pickPrimarySignal = signals => {
  if (signals.length <= 1) {
    return signals[0] || null;
  }

  return [...signals].sort((a, b) => {
    return (severityScore[b.severity] || 0) - (severityScore[a.severity] || 0);
  })[0];
};

const buildFinancialData = (eventType, req, entity) => {
  const payload = req.body || {};

  const periodDays = Math.max(1, toNumber(firstDefined(payload.period_days, payload.periodDays), 30));
  const totalPeriodDays = Math.max(
    periodDays,
    toNumber(firstDefined(payload.total_period_days, payload.totalPeriodDays), 30)
  );

  const defaultDepartment = eventType === 'payroll' ? 'Payroll' : 'Finance';
  const defaultProject = eventType === 'expense' ? 'Operations' : eventType === 'invoice' ? 'Revenue' : 'Compensation';

  const department = String(
    firstDefined(payload.department, req.user?.department, entity?.department, defaultDepartment)
  );

  const project = String(
    firstDefined(
      payload.project,
      payload.category,
      payload.customerName,
      payload.nature,
      entity?.project,
      entity?.category,
      entity?.customerName,
      entity?.nature,
      defaultProject
    )
  );

  let actualSpend;
  let inflow;
  let outflow;

  if (eventType === 'expense') {
    actualSpend = toNumber(firstDefined(entity?.totalAmount, entity?.amount, payload.actual_spend, payload.amount));
    inflow = toNumber(firstDefined(payload.inflow), 0);
    outflow = toNumber(firstDefined(payload.outflow), actualSpend);
  } else if (eventType === 'invoice') {
    actualSpend = toNumber(firstDefined(entity?.totalAmount, payload.actual_spend, payload.totalAmount));
    inflow = toNumber(firstDefined(payload.inflow), actualSpend);
    outflow = toNumber(firstDefined(payload.outflow), 0);
  } else {
    actualSpend = toNumber(firstDefined(entity?.paymentAmount, payload.actual_spend, payload.paymentAmount));
    inflow = toNumber(firstDefined(payload.inflow), 0);
    outflow = toNumber(firstDefined(payload.outflow), actualSpend);
  }

  const plannedBudget = toNumber(
    firstDefined(payload.planned_budget, payload.budget, entity?.planned_budget),
    actualSpend
  );

  const outputUnits = Math.max(
    1,
    toNumber(
      firstDefined(payload.output_units, payload.outputUnits, entity?.items?.length),
      1
    )
  );

  const currentBalance = toNumber(firstDefined(payload.current_balance, payload.currentBalance), 0);

  return {
    department,
    project,
    planned_budget: plannedBudget,
    actual_spend: actualSpend,
    period_days: periodDays,
    total_period_days: totalPeriodDays,
    inflow,
    outflow,
    output_units: outputUnits,
    current_balance: currentBalance,
  };
};

export const attachSignalHook = eventType => (req, res, next) => {
  const originalJson = res.json.bind(res);

  res.json = body => {
    if (!body || typeof body !== 'object') {
      return originalJson(body);
    }

    try {
      const isSuccess = res.statusCode >= 200 && res.statusCode < 300 && body.success !== false;

      if (!isSuccess) {
        return originalJson(body);
      }

      const financialData = buildFinancialData(eventType, req, body.data || {});
      const detectedSignals = runAllDetectors(financialData);

      let signal = pickPrimarySignal(detectedSignals);
      if (!signal) {
        signal = generateSignal('COST_SPIKE', 'LOW', buildBaseContext(financialData));
        signal.recommendation = 'within normal range';
      }

      console.log(`[ARTHA][SIGNAL][${eventType}]`, JSON.stringify(signal));
      return originalJson({ ...body, signal });
    } catch (error) {
      console.error(`[ARTHA][SIGNAL][${eventType}] hook error:`, error?.message || error);
      try {
        const fallbackFinancialData = buildFinancialData(eventType, req, body.data || {});
        const fallbackSignal = generateSignal('COST_SPIKE', 'LOW', buildBaseContext(fallbackFinancialData));
        fallbackSignal.recommendation = 'within normal range';
        console.log(`[ARTHA][SIGNAL][${eventType}][fallback]`, JSON.stringify(fallbackSignal));
        return originalJson({ ...body, signal: fallbackSignal });
      } catch {
        return originalJson(body);
      }
    }
  };

  next();
};
