const REPORTING_TIME_ZONE = 'Africa/Mogadishu';

export const getCurrentReportingMonth = (now = new Date()) => {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: REPORTING_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
  }).formatToParts(now);
  const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  return `${values.year}-${values.month}`;
};

export const getReportingYear = (now = new Date()) =>
  Number(getCurrentReportingMonth(now).slice(0, 4));

const monthBounds = (month) => {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(String(month || ''))) {
    throw new Error('Month must use YYYY-MM format.');
  }
  const [year, monthNumber] = month.split('-').map(Number);
  const start = new Date(Date.UTC(year, monthNumber - 1, 1));
  const end = new Date(Date.UTC(year, monthNumber, 0));
  return { start, end, days: end.getUTCDate() };
};

const validDateOr = (value, fallback) => {
  if (!value) return fallback;
  const date = new Date(`${String(value).slice(0, 10)}T00:00:00Z`);
  return Number.isNaN(date.getTime()) ? fallback : date;
};

export const calculateScheduledRent = (leases = [], month) => {
  const { start, end, days } = monthBounds(month);
  const totalCents = (Array.isArray(leases) ? leases : []).reduce((total, lease) => {
    if (String(lease?.status || '').toLowerCase() !== 'active') return total;
    const monthlyRent = Number(lease.monthlyRent ?? lease.monthly_rent ?? 0);
    if (!Number.isFinite(monthlyRent) || monthlyRent <= 0) return total;
    const leaseStart = validDateOr(lease.startDate ?? lease.start_date, start);
    const leaseEnd = validDateOr(lease.endDate ?? lease.end_date, end);
    const overlapStart = leaseStart > start ? leaseStart : start;
    const overlapEnd = leaseEnd < end ? leaseEnd : end;
    if (overlapStart > overlapEnd) return total;
    const activeDays = Math.floor((overlapEnd - overlapStart) / 86400000) + 1;
    return total + Math.round((monthlyRent * 100 * activeDays) / days);
  }, 0);
  return Number((totalCents / 100).toFixed(2));
};

export const buildMonthlyBusinessMetrics = (summaries = []) => {
  const values = (Array.isArray(summaries) ? summaries : []).reduce((total, item) => {
    total.rentIncomeCents += Math.round(Number(item?.rentIncomeRecognized || 0) * 100);
    total.paidExpensesCents += Math.round(Number(item?.paidExpenses || 0) * 100);
    total.netProfitCents += Math.round(Number(item?.netProfit || 0) * 100);
    total.cashCollectedCents += Math.round(Number(item?.cashCollected || 0) * 100);
    return total;
  }, {
    rentIncomeCents: 0,
    paidExpensesCents: 0,
    netProfitCents: 0,
    cashCollectedCents: 0,
  });
  return {
    rentIncome: Number((values.rentIncomeCents / 100).toFixed(2)),
    paidExpenses: Number((values.paidExpensesCents / 100).toFixed(2)),
    netProfit: Number((values.netProfitCents / 100).toFixed(2)),
    cashCollected: Number((values.cashCollectedCents / 100).toFixed(2)),
  };
};

export const buildQuarterlyBusinessMetrics = (summaries = []) => {
  const quarters = Array.from({ length: 4 }, (_, index) => ({
    quarter: `Q${index + 1}`,
    months: 0,
    rentIncomeCents: 0,
    paidExpensesCents: 0,
    netProfitCents: 0,
  }));
  (Array.isArray(summaries) ? summaries : []).forEach((item) => {
    const match = /^(\\d{4})-(0[1-9]|1[0-2])$/.exec(String(item?.month || ''));
    if (!match) return;
    const quarter = quarters[Math.floor((Number(match[2]) - 1) / 3)];
    quarter.months += 1;
    quarter.rentIncomeCents += Math.round(Number(item?.rentIncomeRecognized || 0) * 100);
    quarter.paidExpensesCents += Math.round(Number(item?.paidExpenses || 0) * 100);
    quarter.netProfitCents += Math.round(Number(item?.netProfit || 0) * 100);
  });
  return quarters.map((quarter) => ({
    quarter: quarter.quarter,
    months: quarter.months,
    rentIncome: Number((quarter.rentIncomeCents / 100).toFixed(2)),
    paidExpenses: Number((quarter.paidExpensesCents / 100).toFixed(2)),
    netProfit: Number((quarter.netProfitCents / 100).toFixed(2)),
  }));
};

export const calculateUnitRentRanking = (units = [], leases = []) => {
  const activeLeases = (Array.isArray(leases) ? leases : []).filter((lease) =>
    String(lease?.status || '').toLowerCase() === 'active'
  );
  const rows = (Array.isArray(units) ? units : []).map((unit) => {
    const lease = activeLeases.find((item) =>
      (unit.id && item.unitId && String(item.unitId) === String(unit.id)) ||
      Number(item.unitNumber) === Number(unit.unitNumber)
    );
    if (!lease) return null;
    const monthlyRent = Number(lease.monthlyRent ?? lease.monthly_rent ?? 0);
    return {
      key: String(unit.id ?? unit.unitNumber),
      unitNumber: unit.unitNumber ?? '—',
      monthlyRent: Number.isFinite(monthlyRent) && monthlyRent > 0 ? monthlyRent : 0,
    };
  }).filter((item) => item && item.monthlyRent > 0).sort((a, b) =>
    b.monthlyRent - a.monthlyRent || String(a.unitNumber).localeCompare(String(b.unitNumber))
  );
  const total = rows.reduce((sum, item) => sum + item.monthlyRent, 0);
  return rows.map((item) => ({
    ...item,
    share: total > 0 ? Math.max(0, Math.min(100, (item.monthlyRent / rows[0].monthlyRent) * 100)) : 0,
  }));
};
