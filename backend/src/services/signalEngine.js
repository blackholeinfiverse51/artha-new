import { randomUUID } from 'crypto';

const SIGNAL_TYPES = new Set([
  'COST_SPIKE',
  'BUDGET_MISMATCH',
  'INEFFICIENCY',
  'CASH_FLOW_RISK',
]);

const SEVERITIES = new Set(['LOW', 'MEDIUM', 'HIGH']);

const toNumber = (value, fallback = 0) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
};

const safeDivision = (numerator, denominator) => {
  if (!Number.isFinite(numerator) || !Number.isFinite(denominator) || denominator === 0) {
    return 0;
  }

  return numerator / denominator;
};

const normalizeContext = (context = {}) => {
  const metrics = context.metrics || {};

  return {
    department: String(context.department || 'UNKNOWN'),
    project: String(context.project || 'UNKNOWN'),
    metrics: {
      planned_budget: toNumber(metrics.planned_budget),
      actual_spend: toNumber(metrics.actual_spend),
      variance: toNumber(metrics.variance),
      burn_rate: toNumber(metrics.burn_rate),
    },
  };
};

const getRecommendation = (type, severity) => {
  const recommendationMatrix = {
    COST_SPIKE: {
      LOW: 'Review current expense line items and cap discretionary spend for the remainder of the period.',
      MEDIUM: 'Reforecast the budget this week and require approval for all non-essential expenses.',
      HIGH: 'Freeze non-critical spending immediately and execute an emergency cost containment plan.',
    },
    BUDGET_MISMATCH: {
      LOW: 'Realign spend pacing with the period plan and monitor weekly variance against expected spend.',
      MEDIUM: 'Adjust allocation milestones now and run twice-weekly variance reconciliation until on track.',
      HIGH: 'Reset the operating plan immediately and escalate for budget re-baselining approval.',
    },
    INEFFICIENCY: {
      LOW: 'Investigate operational bottlenecks and optimize resource utilization for the next cycle.',
      MEDIUM: 'Implement a cost-per-unit remediation plan and track productivity metrics daily.',
      HIGH: 'Perform a full process redesign and pause low-yield activities until efficiency normalizes.',
    },
    CASH_FLOW_RISK: {
      LOW: 'Tighten outflow controls and accelerate receivable collection over the next 7 days.',
      MEDIUM: 'Prioritize critical payments and establish an immediate short-term liquidity buffer.',
      HIGH: 'Activate urgent cash preservation measures and secure bridge liquidity immediately.',
    },
  };

  const fallback = 'Monitor financial performance closely and continue standard controls.';
  return recommendationMatrix[type]?.[severity] || fallback;
};

export const generateSignal = (type, severity, context) => {
  const normalizedType = SIGNAL_TYPES.has(type) ? type : 'COST_SPIKE';
  const normalizedSeverity = SEVERITIES.has(severity) ? severity : 'LOW';
  const normalizedContext = normalizeContext(context);

  return {
    signal_id: `SIG-${randomUUID()}`,
    trace_id: randomUUID(),
    source: 'ARTHA',
    type: normalizedType,
    severity: normalizedSeverity,
    context: normalizedContext,
    recommendation: getRecommendation(normalizedType, normalizedSeverity),
  };
};

export const detectCostSpike = financialData => {
  const plannedBudget = toNumber(financialData?.planned_budget);
  const actualSpend = toNumber(financialData?.actual_spend);
  const periodDays = toNumber(financialData?.period_days, 1);

  if (actualSpend <= plannedBudget) {
    return null;
  }

  const variance = actualSpend - plannedBudget;
  const burnRate = periodDays > 0 ? actualSpend / periodDays : 0;
  const overrunPercent = plannedBudget > 0 ? (variance / plannedBudget) * 100 : Infinity;

  let severity = 'HIGH';
  if (overrunPercent < 10) {
    severity = 'LOW';
  } else if (overrunPercent <= 25) {
    severity = 'MEDIUM';
  }

  return generateSignal('COST_SPIKE', severity, {
    department: financialData?.department,
    project: financialData?.project,
    metrics: {
      planned_budget: plannedBudget,
      actual_spend: actualSpend,
      variance,
      burn_rate: burnRate,
    },
  });
};

export const detectBudgetMismatch = financialData => {
  const plannedBudget = toNumber(financialData?.planned_budget);
  const actualSpend = toNumber(financialData?.actual_spend);
  const periodDays = toNumber(financialData?.period_days);
  const totalPeriodDays = toNumber(financialData?.total_period_days);

  if (totalPeriodDays <= 0 || periodDays < 0) {
    return null;
  }

  const expectedSpend = safeDivision(plannedBudget, totalPeriodDays) * periodDays;
  const mismatch = actualSpend - expectedSpend;
  const mismatchPercent = expectedSpend === 0
    ? (Math.abs(mismatch) > 0 ? Infinity : 0)
    : (Math.abs(mismatch) / Math.abs(expectedSpend)) * 100;

  if (mismatchPercent <= 15) {
    return null;
  }

  let severity = 'HIGH';
  if (mismatchPercent <= 25) {
    severity = 'LOW';
  } else if (mismatchPercent <= 40) {
    severity = 'MEDIUM';
  }

  const burnRate = periodDays > 0 ? actualSpend / periodDays : 0;

  return generateSignal('BUDGET_MISMATCH', severity, {
    department: financialData?.department,
    project: financialData?.project,
    metrics: {
      planned_budget: plannedBudget,
      actual_spend: actualSpend,
      variance: mismatch,
      burn_rate: burnRate,
    },
  });
};

export const detectInefficiency = financialData => {
  const plannedBudget = toNumber(financialData?.planned_budget);
  const actualSpend = toNumber(financialData?.actual_spend);
  const periodDays = toNumber(financialData?.period_days, 1);
  const outputUnits = toNumber(financialData?.output_units);

  if (outputUnits <= 0) {
    return null;
  }

  const costPerUnit = actualSpend / outputUnits;
  const baselineCostPerUnit = plannedBudget / outputUnits;

  const inefficiencyRatio = baselineCostPerUnit <= 0
    ? (costPerUnit > 0 ? Infinity : 0)
    : costPerUnit / baselineCostPerUnit;

  if (inefficiencyRatio <= 1.3) {
    return null;
  }

  let severity = 'HIGH';
  if (inefficiencyRatio <= 1.5) {
    severity = 'LOW';
  } else if (inefficiencyRatio <= 2) {
    severity = 'MEDIUM';
  }

  return generateSignal('INEFFICIENCY', severity, {
    department: financialData?.department,
    project: financialData?.project,
    metrics: {
      planned_budget: plannedBudget,
      actual_spend: actualSpend,
      variance: actualSpend - plannedBudget,
      burn_rate: periodDays > 0 ? actualSpend / periodDays : 0,
    },
  });
};

export const detectCashFlowRisk = financialData => {
  const plannedBudget = toNumber(financialData?.planned_budget);
  const actualSpend = toNumber(financialData?.actual_spend);
  const periodDays = toNumber(financialData?.period_days, 1);
  const inflow = toNumber(financialData?.inflow);
  const outflow = toNumber(financialData?.outflow);
  const currentBalance = toNumber(financialData?.current_balance);

  const netFlow = inflow - outflow;
  const lowBalance20 = currentBalance < (outflow * 0.2);
  const lowBalance10 = currentBalance < (outflow * 0.1);

  if (!(netFlow < 0 || lowBalance20)) {
    return null;
  }

  let severity = 'LOW';
  if (lowBalance10 && netFlow < 0) {
    severity = 'HIGH';
  } else if (lowBalance20) {
    severity = 'MEDIUM';
  }

  return generateSignal('CASH_FLOW_RISK', severity, {
    department: financialData?.department,
    project: financialData?.project,
    metrics: {
      planned_budget: plannedBudget,
      actual_spend: actualSpend,
      variance: netFlow,
      burn_rate: periodDays > 0 ? actualSpend / periodDays : 0,
    },
  });
};

export const runAllDetectors = financialData => {
  const detectors = [
    detectCostSpike,
    detectBudgetMismatch,
    detectInefficiency,
    detectCashFlowRisk,
  ];

  return detectors
    .map(detector => detector(financialData))
    .filter(signal => signal !== null);
};
