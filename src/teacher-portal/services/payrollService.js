import { getMockPayrollRecords } from "../data/mockPayroll.js";

export const payrollService = {
  async listPayslips(db) {
    const teacher = db?.teachers?.[0];
    if (!teacher) return [];
    const sessionName = db?.academicSessions?.[0]?.name || "";
    return getMockPayrollRecords(teacher, sessionName);
  },

  async getPayslip(db, payslipId) {
    const list = await this.listPayslips(db);
    return list.find((p) => p.id === payslipId) || null;
  },

  updateSalary() {
    throw Error("Salary and payroll records are read-only for teachers.");
  },
};
