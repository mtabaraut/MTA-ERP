import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { Download, LockKeyhole, Printer } from "lucide-react";
import {
  Brand,
  Button,
  DataTable,
  EmptyState,
  PageHeader,
  Panel,
  StatusBadge,
} from "../../../shared/components/ui/index.jsx";
import { displayDate, formatMonthYear } from "../../../shared/utils/dates.js";
import { useTeacherPortal } from "../../hooks/useTeacherPortal.js";
import { payrollService } from "../../services/payrollService.js";
import { downloadSamplePayslipPdf } from "./SalaryOverview.jsx";

function inr(amount) {
  return "₹" + Number(amount || 0).toLocaleString("en-IN");
}

export default function PayslipDetails() {
  const { db, notify } = useTeacherPortal();
  const { payslipId } = useParams();
  const [payslip, setPayslip] = useState(null);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let active = true;
    payrollService.getPayslip(db, payslipId).then((item) => {
      if (active) {
        setPayslip(item);
        setLoaded(true);
      }
    });
    return () => {
      active = false;
    };
  }, [db, payslipId]);

  if (!loaded) return null;

  if (!payslip) {
    return (
      <>
        <Link className="text-btn" to="/teacher/salary">
          Back to salary history
        </Link>
        <EmptyState
          title="Payslip unavailable"
          detail="Choose a salary month from Salary & payslips."
        />
      </>
    );
  }

  return (
    <>
      <Link className="text-btn" to="/teacher/salary">
        All payslips
      </Link>

      <PageHeader
        title={`Payslip · ${formatMonthYear(payslip.monthKey)}`}
        subtitle={`Reference ${payslip.referenceNo} · ${payslip.employeeId}`}
      >
        <Button icon={Printer} onClick={() => window.print()}>
          Print payslip
        </Button>
        <Button
          kind="primary"
          icon={Download}
          onClick={() => {
            downloadSamplePayslipPdf(payslip);
            notify("Sample PDF payslip downloaded");
          }}
        >
          Download PDF
        </Button>
      </PageHeader>

      <Panel className="payslip-sheet">
        <div className="payslip-watermark" aria-hidden="true">
          SAMPLE DEMONSTRATION PAYSLIP
        </div>
        <div className="padded payslip-header">
          <Brand />
          <div className="payslip-meta-right">
            <StatusBadge tone="amber">Sample Document</StatusBadge>
            <strong>{formatMonthYear(payslip.monthKey)}</strong>
            <small>{payslip.referenceNo}</small>
          </div>
        </div>

        <div className="padded payslip-employee-grid">
          <dl className="details">
            <div>
              <dt>Employee name</dt>
              <dd>{payslip.employeeName}</dd>
            </div>
            <div>
              <dt>Employee ID</dt>
              <dd>{payslip.employeeId}</dd>
            </div>
            <div>
              <dt>Designation</dt>
              <dd>{payslip.designation}</dd>
            </div>
            <div>
              <dt>Department</dt>
              <dd>{payslip.department}</dd>
            </div>
          </dl>
          <dl className="details">
            <div>
              <dt>Working / paid days</dt>
              <dd>
                {payslip.workingDays} / {payslip.paidDays} days
              </dd>
            </div>
            <div>
              <dt>Payment status</dt>
              <dd>
                <StatusBadge>{payslip.paymentStatus}</StatusBadge>
              </dd>
            </div>
            <div>
              <dt>Payment date</dt>
              <dd>{displayDate(payslip.paymentDate)}</dd>
            </div>
            <div>
              <dt>Payment mode</dt>
              <dd>{payslip.paymentMode}</dd>
            </div>
          </dl>
        </div>

        <div className="dashboard-grid padded">
          <div>
            <h3 style={{ marginBottom: "8px" }}>Earnings</h3>
            <DataTable headings={["Component", "Amount"]}>
              {payslip.earnings.map((e) => (
                <tr key={e.label}>
                  <td>{e.label}</td>
                  <td data-label="Amount">{inr(e.amount)}</td>
                </tr>
              ))}
              <tr>
                <td>
                  <b>Gross salary</b>
                </td>
                <td data-label="Gross salary">
                  <b>{inr(payslip.grossSalary)}</b>
                </td>
              </tr>
            </DataTable>
          </div>

          <div>
            <h3 style={{ marginBottom: "8px" }}>Deductions</h3>
            <DataTable headings={["Component", "Amount"]}>
              {payslip.deductions.map((d) => (
                <tr key={d.label}>
                  <td>{d.label}</td>
                  <td data-label="Amount">{inr(d.amount)}</td>
                </tr>
              ))}
              <tr>
                <td>
                  <b>Total deductions</b>
                </td>
                <td data-label="Total deductions">
                  <b>{inr(payslip.totalDeductions)}</b>
                </td>
              </tr>
            </DataTable>
          </div>
        </div>

        <div className="padded payslip-net-bar">
          <div>
            <small className="muted">Net salary payable</small>
            <h2>{inr(payslip.netSalary)}</h2>
          </div>
          <div className="payslip-signoff">
            <small>
              <LockKeyhole size={12} style={{ display: "inline" }} /> Authorised
              signatory (Administration)
            </small>
          </div>
        </div>
      </Panel>
    </>
  );
}
