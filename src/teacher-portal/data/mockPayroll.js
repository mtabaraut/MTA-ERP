import { addMonths, monthKey, today } from "../../shared/utils/dates.js";

/**
 * Generates read-only synthetic payroll & payslip records on demand.
 * Intentionally NOT stored in localStorage to uphold payroll privacy rules.
 */
export function getMockPayrollRecords(teacher, sessionName) {
  const baseMonth = monthKey(today());
  const months = Array.from({ length: 6 }, (_, i) => addMonths(baseMonth, -i));

  return months.map((ym, idx) => {
    const basic = 42000;
    const da = 8400;
    const hra = 6300;
    const responsibilityAllowance = 2500;
    const grossSalary = basic + da + hra + responsibilityAllowance;

    const pf = 3600;
    const profTax = 200;
    const tds = idx === 0 ? 1400 : 1200;
    const totalDeductions = pf + profTax + tds;
    const netSalary = grossSalary - totalDeductions;

    const workingDays = 26;
    const paidDays = idx === 1 ? 26 : 26;
    const paymentDate = addMonths(ym, 1) + "-03";

    return {
      id: `pay-${ym}`,
      teacherId: teacher.id,
      employeeId: teacher.employeeId,
      employeeName: teacher.name,
      designation: teacher.designation,
      department: teacher.department,
      academicSession: sessionName,
      monthKey: ym,
      year: ym.slice(0, 4),
      month: ym.slice(5, 7),
      workingDays,
      paidDays,
      earnings: [
        { label: "Basic Salary", amount: basic },
        { label: "Dearness Allowance (DA)", amount: da },
        { label: "House Rent Allowance (HRA)", amount: hra },
        { label: "Academic Responsibility Allowance", amount: responsibilityAllowance },
      ],
      deductions: [
        { label: "Provident Fund (EPF)", amount: pf },
        { label: "Professional Tax", amount: profTax },
        { label: "Income Tax (TDS)", amount: tds },
      ],
      grossSalary,
      totalAllowances: da + hra + responsibilityAllowance,
      totalDeductions,
      netSalary,
      paymentStatus: "Paid",
      paymentDate,
      paymentMode: "Bank Transfer (NEFT · ****4821)",
      referenceNo: `MTA-PAY-${ym.replace("-", "")}-014`,
      isSample: true,
    };
  });
}
