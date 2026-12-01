import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  buildMonthlyBusinessMetrics,
  buildQuarterlyBusinessMetrics,
  calculateScheduledRent,
  calculateUnitRentRanking,
  getCurrentReportingMonth,
  getReportingYear,
} from './businessIntelligenceMetrics.js';

const money = (value) => new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  maximumFractionDigits: 0,
}).format(Number(value || 0));

const monthLabel = (value) => new Intl.DateTimeFormat('en', {
  month: 'short',
  timeZone: 'UTC',
}).format(new Date(`${value}-01T00:00:00Z`));

function MetricCard({ label, value, detail, tone = 'blue' }) {
  return (
    <article className="stat-card">
      <p>{label}</p>
      <h3 className={`bi-metric-value bi-tone-${tone}`}>{value}</h3>
      <span>{detail}</span>
    </article>
  );
}

export default function BusinessIntelligence({ requestJson, dashboard }) {
  const currentYear = getReportingYear();
  const currentMonth = getCurrentReportingMonth();
  const [year, setYear] = useState(currentYear);
  const [monthlySummaries, setMonthlySummaries] = useState([]);
  const [currentMonthSummary, setCurrentMonthSummary] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [refreshKey, setRefreshKey] = useState(0);
  const requestId = useRef(0);

  useEffect(() => {
    let active = true;
    const id = ++requestId.current;
    setLoading(true);
    setError('');

    const months = Array.from({ length: 12 }, (_, index) =>
      `${year}-${String(index + 1).padStart(2, '0')}`
    );
    const requests = months.map((month) =>
      requestJson(`/api/financial/summary?month=${encodeURIComponent(month)}`)
    );
    if (year !== currentYear) {
      requests.push(
        requestJson(`/api/financial/summary?month=${encodeURIComponent(currentMonth)}`)
      );
    }

    Promise.all(requests)
      .then((results) => {
        if (!active || id !== requestId.current) return;
        setMonthlySummaries(results.slice(0, 12).map((summary, index) => ({
          month: months[index],
          ...summary,
        })));
        setCurrentMonthSummary(
          year === currentYear ? results[Number(currentMonth.slice(5, 7)) - 1] : results[12]
        );
      })
      .catch((requestError) => {
        if (!active || id !== requestId.current) return;
        setError(requestError.message || 'Unable to load business analytics.');
        setMonthlySummaries([]);
        setCurrentMonthSummary(null);
      })
      .finally(() => {
        if (active && id === requestId.current) setLoading(false);
      });

    return () => { active = false; };
  }, [year, refreshKey]);

  const monthsToDate = year === currentYear
    ? Number(currentMonth.slice(5, 7))
    : 12;
  const yearToDateSummaries = monthlySummaries.slice(0, monthsToDate);
  const yearMetrics = useMemo(
    () => buildMonthlyBusinessMetrics(yearToDateSummaries),
    [yearToDateSummaries]
  );
  const quarterlyMetrics = useMemo(
    () => buildQuarterlyBusinessMetrics(yearToDateSummaries),
    [yearToDateSummaries]
  );

  const units = Array.isArray(dashboard?.units) ? dashboard.units : [];
  const leases = Array.isArray(dashboard?.leases) ? dashboard.leases : [];
  const payments = Array.isArray(dashboard?.payments) ? dashboard.payments : [];
  const stats = dashboard?.stats || {};
  const activeLeaseCount = leases.filter((lease) =>
    String(lease.status || '').toLowerCase() === 'active'
  ).length;
  const scheduledMonthlyRent = calculateScheduledRent(leases, currentMonth);
  const currentCashCollected = Number(currentMonthSummary?.cashCollected || 0);
  const collectionRate = scheduledMonthlyRent > 0
    ? (currentCashCollected / scheduledMonthlyRent) * 100
    : null;
  const unitRanking = calculateUnitRentRanking(units, leases).slice(0, 6);
  const forecast = Array.from({ length: 6 }, (_, index) => {
    const date = new Date(Date.UTC(currentYear, Number(currentMonth.slice(5, 7)) - 1 + index + 1, 1));
    const month = date.getUTCFullYear() + '-' + String(date.getUTCMonth() + 1).padStart(2, '0');
    const monthStart = month + '-01';
    const monthEnd = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0)).toISOString().slice(0, 10);
    const activeLeases = leases.filter((lease) => {
      if (String(lease.status || '').toLowerCase() !== 'active') return false;
      const startDate = String(lease.startDate ?? lease.start_date ?? '0001-01-01').slice(0, 10);
      const endDate = String(lease.endDate ?? lease.end_date ?? '9999-12-31').slice(0, 10);
      return startDate <= monthEnd && endDate >= monthStart;
    });
    const expiringLeases = activeLeases.filter((lease) => String(lease.endDate ?? lease.end_date ?? '').slice(0, 7) === month).length;
    return { month, amount: calculateScheduledRent(leases, month), activeLeaseCount: activeLeases.length, expiringLeaseCount: expiringLeases };
  });
  const recentCollectionHistory = monthlySummaries.slice(0, monthsToDate)
    .filter((item) => item.month < currentMonth).slice(-6)
    .map((item) => ({ month: item.month, amount: Number(item.cashCollected || 0) }));
  const averageHistoricalCollection = recentCollectionHistory.length
    ? recentCollectionHistory.reduce((sum, item) => sum + item.amount, 0) / recentCollectionHistory.length
    : null;
  const forecastTotal = forecast.reduce((sum, item) => sum + item.amount, 0);
  const historyStart = new Date(Date.UTC(currentYear, Number(currentMonth.slice(5, 7)) - 1 - 6, 1)).toISOString().slice(0, 7);
  const historicalDuePayments = payments.filter((payment) => {
    const dueMonth = String(payment.dueDate ?? payment.due_date ?? '').slice(0, 7);
    return dueMonth >= historyStart && dueMonth < currentMonth;
  });
  const historicalDueAmount = historicalDuePayments.reduce((sum, payment) => sum + Math.max(0, Number(payment.amount || 0)), 0);
  const historicalPaidAmount = historicalDuePayments.reduce((sum, payment) => sum + Math.max(0, Number(payment.paidAmount ?? payment.paid_amount ?? 0)), 0);
  const historicalCollectionRate = historicalDueAmount > 0
    ? Math.min(1, historicalPaidAmount / historicalDueAmount)
    : null;
  const forecastExpectedCollectionTotal = historicalCollectionRate === null
    ? null
    : forecast.reduce((sum, item) => sum + item.amount * historicalCollectionRate, 0);
  const maxTrendValue = Math.max(
    1,
    ...monthlySummaries.slice(0, monthsToDate).flatMap((item) => [
      Number(item.rentIncomeRecognized || 0),
      Number(item.paidExpenses || 0),
    ])
  );
  const incompleteMonths = monthlySummaries
    .slice(0, monthsToDate)
    .filter((item) => item.isComplete === false);
  const warningMessages = [...new Set(incompleteMonths.flatMap((item) =>
    Array.isArray(item.completenessWarnings) ? item.completenessWarnings : []
  ))];

  return (
    <div className="bi-page">
      <section className="panel bi-heading-panel">
        <div>
          <p className="eyebrow">Owner overview</p>
          <h2>Smart Business Intelligence</h2>
          <p>Business performance using recorded financial transactions and current property records.</p>
        </div>
        <div className="bi-toolbar">
          <label className="bi-year-filter">
            Reporting year
            <select value={year} onChange={(event) => setYear(Number(event.target.value))}>
              {Array.from({ length: 7 }, (_, index) => currentYear - index).map((optionYear) => (
                <option key={optionYear} value={optionYear}>{optionYear}</option>
              ))}
            </select>
          </label>
          <button type="button" className="secondary-btn" onClick={() => window.print()} disabled={loading}>
            Print / Save PDF
          </button>
          <button type="button" className="secondary-btn" onClick={() => setRefreshKey((value) => value + 1)} disabled={loading}>
            {loading ? 'Refreshing…' : 'Refresh'}
          </button>
        </div>
      </section>

      {error ? <div className="notice error" role="alert">{error}</div> : null}
      {loading ? <div className="panel"><p>Loading verified financial performance…</p></div> : null}

      {!loading && !error ? (
        <>
          <section className="stats-grid bi-stats-grid">
            <MetricCard label={year === currentYear ? 'Rent income · year to date' : 'Rent income · full year'} value={money(yearMetrics.rentIncome)} detail="Recognized rent income" tone="green" />
            <MetricCard label="Paid expenses" value={money(yearMetrics.paidExpenses)} detail="Expenses actually paid" tone="amber" />
            <MetricCard label="Net profit" value={money(yearMetrics.netProfit)} detail="Recognized rent less paid expenses" tone={yearMetrics.netProfit >= 0 ? 'green' : 'red'} />
            <MetricCard label="Outstanding rent" value={money(stats.overduePayments || 0)} detail="Due or overdue balances in the rent ledger" tone="amber" />
            <MetricCard label="Current occupancy" value={`${Number(stats.occupancyRate || 0)}%`} detail={`${Number(stats.occupiedUnits || 0)} occupied of ${Number(stats.totalUnits || units.length)} units`} tone="blue" />
            <MetricCard label="Cash collected this month" value={money(currentCashCollected)} detail={`Scheduled rent: ${money(scheduledMonthlyRent)}`} tone="blue" />
            <MetricCard label="Collection vs scheduled rent" value={collectionRate === null ? '—' : `${collectionRate.toFixed(1)}%`} detail="Current month; may exceed 100% with arrears or advance payments" tone="blue" />
          </section>

          <section className="panel-grid two-col bi-main-grid">
            <article className="panel">
              <div className="panel-header">
                <div>
                  <h3>Rent income vs paid expenses</h3>
                  <p className="muted">Monthly actuals · USD · {year}</p>
                </div>
              </div>
              <div className="bi-legend">
                <span><i className="bi-legend-income" /> Recognized rent</span>
                <span><i className="bi-legend-expense" /> Paid expenses</span>
              </div>
              <div className="bi-month-chart">
                {monthlySummaries.slice(0, monthsToDate).map((item) => {
                  const income = Number(item.rentIncomeRecognized || 0);
                  const expenses = Number(item.paidExpenses || 0);
                  return (
                    <div className="bi-month-column" key={item.month} title={`${item.month}: rent ${money(income)}, expenses ${money(expenses)}`}>
                      <div className="bi-bars">
                        <span className="bi-bar bi-bar-income" style={{ height: `${Math.max(income > 0 ? 3 : 0, (income / maxTrendValue) * 100)}%` }} />
                        <span className="bi-bar bi-bar-expense" style={{ height: `${Math.max(expenses > 0 ? 3 : 0, (expenses / maxTrendValue) * 100)}%` }} />
                      </div>
                      <small>{monthLabel(item.month)}</small>
                      <strong className={Number(item.netProfit || 0) < 0 ? 'bi-negative' : ''}>{money(item.netProfit)}</strong>
                    </div>
                  );
                })}
              </div>
              <p className="bi-chart-note">The amount below each month is net profit. Future months in the current year are not included.</p>
            </article>

            <article className="panel">
              <div className="panel-header">
                <div>
                  <h3>Rent collection forecast</h3>
                  <p className="muted">Next six months · active lease terms and expiry dates</p>
                </div>
                <span className="tag">6-month scheduled: {money(forecastTotal)}</span>
              </div>
              <div className="table-wrap">
                <table>
                  <thead><tr><th>Month</th><th>Active leases</th><th>Scheduled rent</th><th>Expected collection</th><th>Leases ending</th></tr></thead>
                  <tbody>
                    {forecast.map((item) => (
                      <tr key={item.month}>
                        <td><strong>{monthLabel(item.month)} {item.month.slice(0, 4)}</strong></td>
                        <td>{item.activeLeaseCount}</td>
                        <td>{money(item.amount)}</td>
                        <td>{historicalCollectionRate === null ? '—' : money(item.amount * historicalCollectionRate)}</td>
                        <td>{item.expiringLeaseCount > 0 ? <strong>{item.expiringLeaseCount}</strong> : '—'}</td>
                      </tr>
                    ))}
                    <tr><td><strong>Six-month total</strong></td><td>—</td><td><strong>{money(forecastTotal)}</strong></td><td><strong>{forecastExpectedCollectionTotal === null ? 'Insufficient history' : money(forecastExpectedCollectionTotal)}</strong></td><td>—</td></tr>
                  </tbody>
                </table>
              </div>
              <p className="bi-chart-note">Scheduled rent is prorated for lease start and end dates. Expected collection applies the actual paid-to-due ratio from the previous six completed months of payment records. Lease expiries do not assume renewal.</p>
              <div className="bi-forecast-history">
                <h4>Recent payment history</h4>
                {historicalCollectionRate === null ? <p className="muted">A collection estimate will appear when completed payment records are available.</p> : <p className="bi-chart-note">Historical collection rate: {(historicalCollectionRate * 100).toFixed(1)}% of rent due was paid in the previous six completed months. Expected collections are estimates, not guarantees.</p>}
                {recentCollectionHistory.length ? (
                  <>
                    <div className="bi-forecast-list">
                      {recentCollectionHistory.map((item) => (
                        <div className="bi-forecast-row" key={item.month}>
                          <span>{monthLabel(item.month)} {item.month.slice(0, 4)}</span>
                          <strong>{money(item.amount)}</strong>
                        </div>
                      ))}
                    </div>
                    <p className="bi-chart-note">Average cash collected across these {recentCollectionHistory.length} completed month(s): {money(averageHistoricalCollection)}. This historical figure is context, not guaranteed future income.</p>
                  </>
                ) : <p className="muted">No completed monthly collection history is available for this reporting year yet.</p>}
              </div>
            </article>
          </section>

          <section className="panel">
            <div className="panel-header">
              <div>
                <h3>Quarterly performance</h3>
                <p className="muted">Year-to-date actuals grouped by calendar quarter · USD</p>
              </div>
            </div>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr><th>Quarter</th><th>Months included</th><th>Rent income</th><th>Paid expenses</th><th>Net profit</th></tr>
                </thead>
                <tbody>
                  {quarterlyMetrics.filter((item) => item.months > 0).map((item) => (
                    <tr key={item.quarter}>
                      <td><strong>{item.quarter}</strong></td>
                      <td>{item.months}</td>
                      <td>{money(item.rentIncome)}</td>
                      <td>{money(item.paidExpenses)}</td>
                      <td className={item.netProfit < 0 ? 'bi-negative' : ''}><strong>{money(item.netProfit)}</strong></td>
                    </tr>
                  ))}
                  <tr>
                    <td><strong>{year === currentYear ? 'Year to date' : 'Annual total'}</strong></td>
                    <td>{monthsToDate}</td>
                    <td><strong>{money(yearMetrics.rentIncome)}</strong></td>
                    <td><strong>{money(yearMetrics.paidExpenses)}</strong></td>
                    <td className={yearMetrics.netProfit < 0 ? 'bi-negative' : ''}><strong>{money(yearMetrics.netProfit)}</strong></td>
                  </tr>
                </tbody>
              </table>
            </div>
          </section>

          <section className="panel">
            <div className="panel-header">
              <div>
                <h3>Apartment rent performance</h3>
                <p className="muted">Current contracted monthly rent by apartment · not actual collections</p>
              </div>
              <span className="tag">{activeLeaseCount} active leases</span>
            </div>
            {unitRanking.length ? (
              <div className="bi-unit-list">
                {unitRanking.map((item) => (
                  <div className="bi-unit-row" key={item.key}>
                    <span className="bi-unit-label">Unit {item.unitNumber}</span>
                    <div className="bi-unit-track"><span style={{ width: `${item.share}%` }} /></div>
                    <strong>{money(item.monthlyRent)}</strong>
                  </div>
                ))}
              </div>
            ) : <p className="muted">No apartment rent records are available yet.</p>}
          </section>

          {incompleteMonths.length > 0 ? (
            <section className="panel bi-data-warning" role="status">
              <h3>Some financial periods need reconciliation</h3>
              <p>{incompleteMonths.length} month(s) in this reporting period are marked incomplete. Review the Financial Management reconciliation warnings before relying on year totals.</p>
              {warningMessages.length ? <ul>{warningMessages.map((warning) => <li key={warning}>{warning}</li>)}</ul> : null}
            </section>
          ) : null}

          <p className="bi-footnote">Financial figures use the existing cash-basis financial ledger in USD and the Africa/Mogadishu reporting timezone. Occupancy reflects current unit records. No payments, leases, or financial records are changed by this dashboard.</p>
        </>
      ) : null}
    </div>
  );
}
