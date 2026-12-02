import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  BadgeIndianRupee,
  CalendarDays,
  CheckCircle2,
  Download,
  FileText,
  LockKeyhole,
  Wallet,
} from "lucide-react";
import {
  Button,
  DataTable,
  EmptyState,
  FilterDropdown,
  PageHeader,
  Panel,
  SearchBar,
  StatCard,
  StatusBadge,
} from "../../../shared/components/ui/index.jsx";
import { displayDate, formatMonthYear } from "../../../shared/utils/dates.js";
import { downloadPdfDocument } from "../../../shared/utils/exportUtils.js";
import { useTeacherPortal } from "../../hooks/useTeacherPortal.js";
import { payrollService } from "../../services/payrollService.js";

function inr(amount) {
  return "₹" + Number(amount || 0).toLocaleString("en-IN");
}

export function downloadSamplePayslipPdf(payslip) {
  downloadPdfDocument(`Sample_Payslip_${payslip.monthKey}.pdf`, {
    watermark: "SAMPLE DEMONSTRATION PAYSLIP — SYNTHETIC DATA",
    title: "Mother Teresa Academy · Monthly Payslip",
    subtitle: `${formatMonthYear(payslip.monthKey)} | Reference ${payslip.referenceNo}`,
    lines: [
      `Employee Name : ${payslip.employeeName} (${payslip.employeeId})`,
      `Designation   : ${payslip.designation}`,
      `Department    : ${payslip.department}`,
      `Working Days  : ${payslip.workingDays}   Paid Days: ${payslip.paidDays}`,
      `Payment Date  : ${payslip.paymentDate} (${payslip.paymentMode})`,
      "",
      "EARNINGS",
      ...payslip.earnings.map((e) => `  - ${e.label}: INR ${e.amount}`),
      `Gross Salary  : INR ${payslip.grossSalary}`,
      "",
      "DEDUCTIONS",
      ...payslip.deductions.map((d) => `  - ${d.label}: INR ${d.amount}`),
      `Total Deductions: INR ${payslip.totalDeductions}`,
      "",
      `NET PAYABLE   : INR ${payslip.netSalary} (${payslip.paymentStatus})`,
      "",
      "Note: Sample demonstration document. Authoritative payroll is processed by Administration.",
    ],
  });
}

export default function SalaryOverview() {
  const { db, notify } = useTeacherPortal();
  const [payslips, setPayslips] = useState([]);
  const [year, setYear] = useState("");
  const [month, setMonth] = useState("");
  const [q, setQ] = useState("");

  useEffect(() => {
    let active = true;
    payrollService.listPayslips(db).then((data) => {
      if (active) setPayslips(data);
    });
    return () => {
      active = false;
    };
  }, [db]);

  const latest = payslips[0];
  const years = [...new Set(payslips.map((p) => p.year))];

  const filtered = payslips.filter(
    (p) =>
      (!year || p.year === year) &&
      (!month || p.month === month) &&
      (!q ||
        [formatMonthYear(p.monthKey), p.referenceNo, p.paymentStatus]
          .join(" ")
          .toLowerCase()
          .includes(q.toLowerCase())),
  );

  return (
    <>
      <PageHeader
        title="Salary & payslips"
        subtitle="Read-only personal salary statements and downloadable sample payslips."
      >
        <StatusBadge tone="neutral">
          <LockKeyhole size={12} /> Read-only
        </StatusBadge>
      </PageHeader>

      <div className="callout actions between">
        <span>
          <LockKeyhole size={16} /> <strong>Restricted & Synthetic:</strong>{" "}
          Payroll calculations belong to Administration. Sample records shown
          here are not stored in browser localStorage.
        </span>
        {latest && (
          <Link className="text-btn" to={`/teacher/salary/${latest.id}`}>
            Latest payslip
          </Link>
        )}
      </div>

      {latest && (
        <div className="stats-grid phase2-stats-4">
          <StatCard
            icon={Wallet}
            label={`Gross (${formatMonthYear(latest.monthKey)})`}
            value={inr(latest.grossSalary)}
            tone="blue"
          />
          <StatCard
            icon={BadgeIndianRupee}
            label="Total deductions"
            value={inr(latest.totalDeductions)}
            tone="amber"
          />
          <StatCard
            icon={CheckCircle2}
            label="Net salary"
            value={inr(latest.netSalary)}
            tone="green"
          />
          <StatCard
            icon={CalendarDays}
            label={`Status · ${displayDate(latest.paymentDate)}`}
            value={latest.paymentStatus}
            to={`/teacher/salary/${latest.id}`}
            tone="teal"
          />
        </div>
      )}

      <div className="filters">
        <SearchBar
          placeholder="Search month or payslip reference"
          value={q}
          onChange={setQ}
        />
        <FilterDropdown
          label="Filter year"
          value={year}
          onChange={setYear}
          options={[["", "All years"], ...years]}
        />
        <FilterDropdown
          label="Filter month"
          value={month}
          onChange={setMonth}
          options={[
            ["", "All months"],
            ["01", "January"],
            ["02", "February"],
            ["03", "March"],
            ["04", "April"],
            ["05", "May"],
            ["06", "June"],
            ["07", "July"],
            ["08", "August"],
            ["09", "September"],
            ["10", "October"],
            ["11", "November"],
            ["12", "December"],
          ]}
        />
      </div>

      <Panel title="Salary history" icon={FileText}>
        {filtered.length ? (
          <DataTable
            headings={[
              "Month",
              "Gross salary",
              "Allowances",
              "Deductions",
              "Net salary",
              "Status",
              "Payment date",
              "Payslip",
            ]}
          >
            {filtered.map((p) => (
              <tr key={p.id}>
                <td>
                  <b>{formatMonthYear(p.monthKey)}</b>
                </td>
                <td data-label="Gross salary">{inr(p.grossSalary)}</td>
                <td data-label="Allowances">{inr(p.totalAllowances)}</td>
                <td data-label="Deductions">{inr(p.totalDeductions)}</td>
                <td data-label="Net salary">
                  <b>{inr(p.netSalary)}</b>
                </td>
                <td data-label="Status">
                  <StatusBadge>{p.paymentStatus}</StatusBadge>
                </td>
                <td data-label="Payment date">{displayDate(p.paymentDate)}</td>
                <td>
                  <div className="actions">
                    <Link
                      className="text-btn"
                      to={`/teacher/salary/${p.id}`}
                    >
                      View payslip
                    </Link>
                    <Button
                      icon={Download}
                      onClick={() => {
                        downloadSamplePayslipPdf(p);
                        notify("Sample PDF payslip downloaded");
                      }}
                    >
                      PDF
                    </Button>
                  </div>
                </td>
              </tr>
            ))}
          </DataTable>
        ) : (
          <EmptyState
            title="No salary records match"
            detail="Adjust month or year filters."
          />
        )}
      </Panel>
    </>
  );
}
