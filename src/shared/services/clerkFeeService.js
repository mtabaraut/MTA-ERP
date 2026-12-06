import { audit, transaction, uid } from "../database/database.js";
import { requireClerk } from "./authService.js";
import { ensurePositivePaise } from "../utils/moneyUtils.js";
import { dayOffset, isDate, today } from "../utils/dates.js";

const stamp = () => new Date().toISOString();

function check(ok, message) {
  if (!ok) throw Error(message);
}

function nextSerialReceiptNumber(db, dateStr = today()) {
  const year = String(dateStr || today()).slice(0, 4);
  const prefix = `MTA/REC/${year}/`;
  const max = (db.feeReceipts || []).reduce((acc, r) => {
    if (!String(r.receiptNumber || "").startsWith(prefix)) return acc;
    const seq = Number(String(r.receiptNumber).slice(prefix.length));
    return Number.isFinite(seq) ? Math.max(acc, seq) : acc;
  }, 0);
  return `${prefix}${String(max + 1).padStart(4, "0")}`;
}

export function computeStudentFeeAccount(
  db,
  studentId,
  { sessionId = null, refDate = today() } = {},
) {
  const student = (db.students || []).find((s) => s.id === studentId);
  if (!student) return null;

  const targetSession = sessionId || student.sessionId || db.sessionId;
  const assessments = (db.studentFeeAssessments || []).filter(
    (a) =>
      a.studentId === studentId &&
      a.status !== "Cancelled" &&
      a.status !== "Archived" &&
      (!sessionId || a.sessionId === targetSession),
  );
  const instalments = (db.feeInstalments || [])
    .filter(
      (inst) =>
        inst.studentId === studentId &&
        (!sessionId || inst.sessionId === targetSession),
    )
    .sort((a, b) => String(a.dueDate).localeCompare(String(b.dueDate)));

  const activePayments = (db.feePayments || []).filter(
    (p) =>
      p.studentId === studentId &&
      p.status === "Completed" &&
      (!sessionId || p.sessionId === targetSession),
  );
  const allPayments = (db.feePayments || [])
    .filter(
      (p) =>
        p.studentId === studentId &&
        (!sessionId || p.sessionId === targetSession),
    )
    .sort((a, b) =>
      String(b.paymentDate || b.createdAt).localeCompare(
        String(a.paymentDate || a.createdAt),
      ),
    );

  const activeAllocations = (db.paymentAllocations || []).filter(
    (a) => a.studentId === studentId && a.status !== "Cancelled",
  );
  const concessions = (db.feeConcessions || []).filter(
    (c) =>
      c.studentId === studentId &&
      c.status === "Approved" &&
      (!sessionId || c.sessionId === targetSession),
  );
  const pendingConcessionRequests = (db.feeConcessionRequests || []).filter(
    (c) =>
      c.studentId === studentId &&
      c.status === "Pending" &&
      (!sessionId || c.sessionId === targetSession),
  );
  const adjustments = (db.feeAdjustments || []).filter(
    (adj) =>
      adj.studentId === studentId &&
      adj.status === "Approved" &&
      (!sessionId || adj.sessionId === targetSession),
  );
  const receipts = (db.feeReceipts || [])
    .filter(
      (r) =>
        r.studentId === studentId &&
        (!sessionId || r.sessionId === targetSession),
    )
    .sort((a, b) =>
      String(b.issuedAt || "").localeCompare(String(a.issuedAt || "")),
    );

  const assessedBasePaise = assessments.reduce(
    (sum, a) => sum + Math.round(Number(a.amountPaise || 0)),
    0,
  );
  const lateFeePaise = instalments.reduce(
    (sum, inst) => sum + Math.round(Number(inst.lateFeePaise || 0)),
    0,
  );
  const additionalChargesPaise = adjustments
    .filter((a) => a.kind === "Charge")
    .reduce((sum, a) => sum + Math.round(Number(a.amountPaise || 0)), 0);
  const totalAssessedPaise =
    assessedBasePaise + lateFeePaise + additionalChargesPaise;

  const approvedConcessionPaise = concessions.reduce(
    (sum, c) => sum + Math.round(Number(c.amountPaise || 0)),
    0,
  );
  const netCollectedPaise = activePayments.reduce(
    (sum, p) => sum + Math.round(Number(p.amountPaise || 0)),
    0,
  );
  const approvedRefundPaise = adjustments
    .filter((a) => a.kind === "Refund")
    .reduce((sum, a) => sum + Math.round(Number(a.amountPaise || 0)), 0);

  const balancePaise =
    totalAssessedPaise -
    approvedConcessionPaise -
    netCollectedPaise +
    approvedRefundPaise;

  // Apply allocations first; any unallocated collected + concession reduces earliest pending instalments
  const paidByInstalment = new Map();
  let allocatedTotalPaise = 0;
  for (const alloc of activeAllocations) {
    if (!alloc.instalmentId) continue;
    const amt = Math.round(Number(alloc.amountPaise || 0));
    paidByInstalment.set(
      alloc.instalmentId,
      (paidByInstalment.get(alloc.instalmentId) || 0) + amt,
    );
    allocatedTotalPaise += amt;
  }

  let unallocatedCreditPaise =
    netCollectedPaise + approvedConcessionPaise - approvedRefundPaise - allocatedTotalPaise;
  if (unallocatedCreditPaise < 0) unallocatedCreditPaise = 0;

  let overduePaise = 0;
  let dueThisMonthPaise = 0;
  const monthCutoff = dayOffset(30, refDate);

  const enrichedInstalments = instalments.map((inst) => {
    const totalInstPaise =
      Math.round(Number(inst.amountPaise || 0)) +
      Math.round(Number(inst.lateFeePaise || 0));
    let paid = paidByInstalment.get(inst.id) || 0;
    if (paid < totalInstPaise && unallocatedCreditPaise > 0) {
      const topUp = Math.min(totalInstPaise - paid, unallocatedCreditPaise);
      paid += topUp;
      unallocatedCreditPaise -= topUp;
    }
    const remaining = Math.max(0, totalInstPaise - paid);
    const isOverdue = remaining > 0 && String(inst.dueDate || "") < refDate;
    const isDueSoon =
      remaining > 0 && !isOverdue && String(inst.dueDate || "") <= monthCutoff;
    if (isOverdue) overduePaise += remaining;
    if (isDueSoon) dueThisMonthPaise += remaining;
    const status =
      remaining === 0
        ? "Paid"
        : isOverdue
          ? "Overdue"
          : paid > 0
            ? "Partial"
            : "Pending";
    return {
      ...inst,
      totalWithLatePaise: totalInstPaise,
      paidPaise: paid,
      remainingPaise: remaining,
      status,
      isOverdue,
      isDueSoon,
    };
  });

  let accountStatus = "Paid";
  if (balancePaise <= 0) accountStatus = balancePaise < 0 ? "Advance" : "Paid";
  else if (overduePaise > 0) accountStatus = "Overdue";
  else if (netCollectedPaise > 0 || approvedConcessionPaise > 0)
    accountStatus = "Partial";
  else accountStatus = "Due";

  return {
    student,
    sessionId: targetSession,
    assessments,
    instalments: enrichedInstalments,
    payments: allPayments,
    activePayments,
    receipts,
    concessions,
    pendingConcessionRequests,
    adjustments,
    assessedBasePaise,
    lateFeePaise,
    totalAssessedPaise,
    approvedConcessionPaise,
    netCollectedPaise,
    approvedRefundPaise,
    balancePaise,
    overduePaise,
    dueThisMonthPaise,
    accountStatus,
  };
}

export function computeOutstandingSummary(
  db,
  { sessionId = null, classId = "" } = {},
) {
  const students = (db.students || []).filter(
    (s) =>
      s.status !== "Archived" &&
      s.status !== "Withdrawn" &&
      (!classId || s.classId === classId),
  );
  const rows = [];
  let totalBilledPaise = 0;
  let totalCollectedPaise = 0;
  let totalConcessionsPaise = 0;
  let totalOutstandingPaise = 0;
  let totalOverduePaise = 0;

  for (const stu of students) {
    const acc = computeStudentFeeAccount(db, stu.id, { sessionId });
    if (!acc) continue;
    totalBilledPaise += acc.totalAssessedPaise;
    totalCollectedPaise += acc.netCollectedPaise - acc.approvedRefundPaise;
    totalConcessionsPaise += acc.approvedConcessionPaise;
    if (acc.balancePaise > 0) {
      totalOutstandingPaise += acc.balancePaise;
      totalOverduePaise += acc.overduePaise;
    }
    rows.push(acc);
  }

  return {
    rows,
    totalBilledPaise,
    totalCollectedPaise,
    totalConcessionsPaise,
    totalOutstandingPaise,
    totalOverduePaise,
    defaulterCount: rows.filter((r) => r.overduePaise > 0).length,
    pendingCount: rows.filter((r) => r.balancePaise > 0).length,
    paidCount: rows.filter((r) => r.balancePaise <= 0).length,
  };
}

export function computeDailyFeeSummary(db, targetDate = today()) {
  const dayPayments = (db.feePayments || []).filter(
    (p) => p.status === "Completed" && p.paymentDate === targetDate,
  );
  const byMode = new Map();
  let totalPaise = 0;
  for (const p of dayPayments) {
    const amt = Math.round(Number(p.amountPaise || 0));
    totalPaise += amt;
    byMode.set(p.mode || "Cash", (byMode.get(p.mode || "Cash") || 0) + amt);
  }
  return {
    date: targetDate,
    transactionCount: dayPayments.length,
    totalPaise,
    modeBreakdown: [...byMode.entries()].map(([mode, amountPaise]) => ({
      mode,
      amountPaise,
    })),
    payments: dayPayments,
  };
}

export async function collectStudentFee(studentId, input) {
  return transaction((db) => {
    const actor = requireClerk(db, "fees.collect");
    const stu = db.students.find(
      (s) => s.id === studentId && s.status !== "Archived",
    );
    check(stu, "Choose an active student.");
    const amountPaise = ensurePositivePaise(input.amountPaise, "fee payment");
    const mode = String(input.mode || "").trim();
    check(
      ["Cash", "UPI", "Card", "Bank Transfer", "Cheque"].includes(mode),
      "Choose a valid payment mode.",
    );
    const paymentDate = input.paymentDate || today();
    check(isDate(paymentDate), "Choose a valid payment date.");
    const referenceNumber = String(input.referenceNumber || "").trim();
    if (input.idempotencyKey) {
      const existingByKey = (db.feePayments || []).find(
        (p) => p.idempotencyKey === input.idempotencyKey,
      );
      if (existingByKey) {
        check(existingByKey.studentId === studentId && existingByKey.amountPaise === amountPaise && existingByKey.mode === mode,"Payment details changed. Start a new payment.");
        return {
          payment: existingByKey,
          receipt: db.feeReceipts.find((r) => r.paymentId === existingByKey.id),
        };
      }
    }

    if (mode !== "Cash") {
      check(referenceNumber, `Enter a reference / transaction number for ${mode}.`);
      const duplicateRef = (db.feePayments || []).some(
        (p) =>
          p.status === "Completed" &&
          p.studentId === studentId &&
          p.mode === mode &&
          p.referenceNumber.toLowerCase() === referenceNumber.toLowerCase() &&
          Math.round(Number(p.amountPaise)) === amountPaise,
      );
      check(
        !duplicateRef,
        "A matching payment with this transaction reference has already been recorded.",
      );
    }
    const account = computeStudentFeeAccount(db, studentId, {
      sessionId: input.sessionId || stu.sessionId || db.sessionId,
    });
    if (!input.allowAdvance && account.balancePaise >= 0) {
      check(
        amountPaise <= account.balancePaise,
        `Payment exceeds pending balance (${account.balancePaise} paise). Enable advance credit if intended.`,
      );
    }

    const paymentId = `fpay-${input.idempotencyKey || uid()}`;
    const receiptId = `frec-${input.idempotencyKey || uid()}`;
    const receiptNumber = nextSerialReceiptNumber(db, paymentDate);
    const clerkProfile = db.clerks.find((c) => c.id === actor.clerkProfileId);
    const collectorName =
      actor.role === "admin"
        ? `${clerkProfile?.name || "Clerk"} (via Super Admin)`
        : clerkProfile?.name || "Office Clerk";

    const payment = {
      id: paymentId,
      studentId: stu.id,
      classId: stu.classId,
      sessionId: account.sessionId,
      amountPaise,
      mode,
      paymentDate,
      referenceNumber: referenceNumber || `CSH-${Date.now().toString().slice(-6)}`,
      remarks: String(input.remarks || "").trim(),
      receiptId,
      receiptNumber,
      collectedById: actor.clerkProfileId,
      collectedByName: collectorName,
      idempotencyKey: input.idempotencyKey || "",
      status: "Completed",
      createdAt: stamp(),
    };

    // Allocate across selected instalment IDs or oldest remaining instalments
    let remainingToAllocate = amountPaise;
    const selectedIds = Array.isArray(input.instalmentIds)
      ? input.instalmentIds
      : [];
    const targetInstalments = [
      ...account.instalments.filter(
        (i) => i.remainingPaise > 0 && selectedIds.includes(i.id),
      ),
      ...account.instalments.filter(
        (i) => i.remainingPaise > 0 && !selectedIds.includes(i.id),
      ),
    ];

    const newAllocations = [];
    for (const inst of targetInstalments) {
      if (remainingToAllocate <= 0) break;
      const chunk = Math.min(remainingToAllocate, inst.remainingPaise);
      if (chunk > 0) {
        newAllocations.push({
          id: `falloc-${uid().slice(0, 10)}`,
          paymentId,
          studentId: stu.id,
          assessmentId: inst.assessmentId,
          instalmentId: inst.id,
          amountPaise: chunk,
          status: "Active",
          createdAt: stamp(),
        });
        remainingToAllocate -= chunk;
      }
    }

    const receipt = {
      id: receiptId,
      receiptNumber,
      paymentId,
      studentId: stu.id,
      classId: stu.classId,
      sessionId: account.sessionId,
      amountPaise,
      mode,
      issuedAt: paymentDate,
      issuedBy: collectorName,
      reprintCount: 0,
      status: "Active",
      isSample: true,
    };

    db.feePayments.unshift(payment);
    db.paymentAllocations.push(...newAllocations);
    db.feeReceipts.unshift(receipt);

    audit(
      db,
      actor,
      "Collected fee payment",
      "feePayments",
      payment.id,
      null,
      payment,
      `${receiptNumber} · ${mode}`,
    );

    return { payment, receipt };
  });
}

export async function logReceiptReprint(receiptId) {
  return transaction((db) => {
    const actor = requireClerk(db, "fees.receipt.generate", { allowPreview: true });
    const receipt = db.feeReceipts.find((r) => r.id === receiptId);
    check(receipt, "Receipt not found.");
    if (actor.mode !== "Preview") {
      receipt.reprintCount = (receipt.reprintCount || 0) + 1;
      receipt.lastPrintedAt = stamp();
      audit(
        db,
        actor,
        "Reprinted fee receipt",
        "feeReceipts",
        receipt.id,
        null,
        { receiptNumber: receipt.receiptNumber, reprintCount: receipt.reprintCount },
        "Duplicate copy generated",
      );
    }
    return receipt;
  });
}

export async function requestReceiptCancellation(receiptId, reason) {
  return transaction((db) => {
    const actor = requireClerk(db, "fees.receipt.cancel.request");
    check(reason?.trim(), "Enter a reason for requesting receipt cancellation.");
    const receipt = db.feeReceipts.find((r) => r.id === receiptId);
    check(receipt, "Fee receipt not found.");
    check(
      receipt.status === "Active",
      "Only active receipts can be requested for cancellation.",
    );
    const alreadyPending = (db.feeReceiptCancellationRequests || []).some(
      (r) => r.receiptId === receiptId && r.status === "Pending",
    );
    check(
      !alreadyPending,
      "A cancellation request for this receipt is already pending Admin review.",
    );
    const stu = db.students.find((s) => s.id === receipt.studentId);
    const clerk = db.clerks.find((c) => c.id === actor.clerkProfileId);
    const req = {
      id: `rcan-${uid().slice(0, 8)}`,
      name: `Cancel receipt ${receipt.receiptNumber} (${stu?.name || "Student"})`,
      receiptId: receipt.id,
      receiptNumber: receipt.receiptNumber,
      paymentId: receipt.paymentId,
      studentId: receipt.studentId,
      classId: receipt.classId,
      amountPaise: receipt.amountPaise,
      reason: reason.trim(),
      requestedById: actor.clerkProfileId,
      requestedByName: clerk?.name || "Office Clerk",
      submittedAt: today(),
      status: "Pending",
    };
    db.feeReceiptCancellationRequests.unshift(req);
    audit(
      db,
      actor,
      "Requested receipt cancellation",
      "feeReceiptCancellationRequests",
      req.id,
      null,
      req,
      reason.trim(),
    );
    return req;
  });
}

export async function saveFeeCategory(input, categoryId = null) {
  return transaction((db) => {
    const actor = requireClerk(db, "fees.configure");
    const name = String(input.name || "").trim();
    const code = String(input.code || "").trim().toUpperCase();
    check(name, "Enter a fee category name.");
    check(code, "Enter a short fee category code.");
    const existing = categoryId
      ? db.feeCategories.find((c) => c.id === categoryId)
      : null;
    check(!categoryId || existing, "Fee category not found.");
    const dup = db.feeCategories.some(
      (c) =>
        c.id !== categoryId &&
        (c.name.toLowerCase() === name.toLowerCase() || c.code === code),
    );
    check(!dup, "A fee category with this name or code already exists.");

    if (existing) {
      const before = structuredClone(existing);
      Object.assign(existing, {
        name,
        code,
        optional: Boolean(input.optional),
        recurring: Boolean(input.recurring),
        description: String(input.description || "").trim(),
        status: input.status || "Active",
      });
      audit(db, actor, "Updated fee category", "feeCategories", existing.id, before, existing);
      return existing;
    }

    const row = {
      id: `fcat-${uid().slice(0, 8)}`,
      name,
      code,
      optional: Boolean(input.optional),
      recurring: Boolean(input.recurring),
      description: String(input.description || "").trim(),
      status: "Active",
    };
    db.feeCategories.push(row);
    audit(db, actor, "Created fee category", "feeCategories", row.id, null, row);
    return row;
  });
}

export async function saveFeeStructure(input, structureId = null) {
  return transaction((db) => {
    const actor = requireClerk(db, "fees.configure");
    const name = String(input.name || "").trim();
    check(name, "Enter a fee structure title.");
    check(input.classId, "Select the class for this fee structure.");
    const sessionId = input.sessionId || db.sessionId;
    const cleanItems = (input.items || [])
      .map((item) => ({
        categoryId: item.categoryId,
        name:
          String(item.name || "").trim() ||
          db.feeCategories.find((c) => c.id === item.categoryId)?.name ||
          "Fee Head",
        amountPaise: ensurePositivePaise(item.amountPaise, "fee head amount"),
      }));
    check(cleanItems.length > 0, "Add at least one fee head.");
    const totalPaise = cleanItems.reduce((s, x) => s + x.amountPaise, 0);

    const existing = structureId
      ? db.feeStructures.find((s) => s.id === structureId)
      : null;
    check(!structureId || existing, "Fee structure not found.");

    const version = existing ? (existing.version || 1) + 1 : 1;
    const clerk = db.clerks.find((c) => c.id === actor.clerkProfileId);
    const id = existing?.id || `fstr-${input.classId}-${uid().slice(0, 6)}`;
    const record = {
      id,
      name,
      sessionId,
      classId: input.classId,
      tier: input.tier || existing?.tier || "Standard",
      version,
      effectiveFrom: input.effectiveFrom || today(),
      status: input.status || "Active",
      totalPaise,
      items: cleanItems,
      lateFeeRule: input.lateFeeRule || existing?.lateFeeRule || {
        graceDays: 10,
        fixedPenaltyPaise: 15000,
        description: "INR 150 after 10 grace days",
      },
      instalmentSchedule: input.instalmentSchedule || existing?.instalmentSchedule || [
        { code: "Q1", label: "Term 1 · Apr–Jun", dueOffsetDays: -30, sharePct: 35 },
        { code: "Q2", label: "Term 2 · Jul–Sep", dueOffsetDays: 0, sharePct: 25 },
        { code: "Q3", label: "Term 3 · Oct–Dec", dueOffsetDays: 35, sharePct: 20 },
        { code: "Q4", label: "Term 4 · Jan–Mar", dueOffsetDays: 75, sharePct: 20 },
      ],
      createdAt: existing?.createdAt || stamp(),
      updatedAt: stamp(),
    };

    const before = existing ? structuredClone(existing) : null;
    if (existing) {
      Object.assign(existing, record);
    } else {
      db.feeStructures.push(record);
    }

    db.feeStructureVersions.unshift({
      id: `fver-${id}-v${version}`,
      structureId: id,
      version,
      sessionId,
      classId: input.classId,
      totalPaise,
      items: structuredClone(cleanItems),
      effectiveFrom: record.effectiveFrom,
      recordedBy: clerk?.name || "Office Clerk",
      recordedAt: stamp(),
    });

    audit(
      db,
      actor,
      existing ? "Updated versioned fee structure" : "Created fee structure",
      "feeStructures",
      id,
      before,
      record,
      `Version ${version}`,
    );
    return record;
  });
}

export async function assignStructureToClass(structureId) {
  return transaction((db) => {
    const actor = requireClerk(db, "fees.configure");
    const structure = db.feeStructures.find((s) => s.id === structureId);
    check(structure, "Fee structure not found.");
    const classStudents = db.students.filter(
      (s) =>
        s.classId === structure.classId &&
        s.status !== "Archived" &&
        s.status !== "Withdrawn",
    );
    const refDate = today();
    let createdCount = 0;

    for (const stu of classStudents) {
      const alreadyHas = db.studentFeeAssessments.some(
        (a) =>
          a.studentId === stu.id &&
          a.sessionId === structure.sessionId &&
          a.structureId === structure.id &&
          a.status !== "Cancelled",
      );
      if (alreadyHas) continue;

      const assessId = `fasm-${stu.id}-${uid().slice(0, 6)}`;
      db.studentFeeAssessments.push({
        id: assessId,
        studentId: stu.id,
        classId: stu.classId,
        sessionId: structure.sessionId,
        structureId: structure.id,
        structureVersion: structure.version || 1,
        title: structure.name,
        categoryId: "fcat-tuition",
        amountPaise: structure.totalPaise,
        items: structuredClone(structure.items),
        status: "Active",
        createdAt: stamp(),
      });

      const sched = structure.instalmentSchedule || [
        { code: "T1", label: "Term 1", dueOffsetDays: 0, sharePct: 50 },
        { code: "T2", label: "Term 2", dueOffsetDays: 60, sharePct: 50 },
      ];
      let allocated = 0;
      sched.forEach((part, idx) => {
        const isLast = idx === sched.length - 1;
        const partPaise = isLast
          ? structure.totalPaise - allocated
          : Math.round((structure.totalPaise * Number(part.sharePct || 0)) / 100);
        allocated += partPaise;
        db.feeInstalments.push({
          id: `finst-${stu.id}-${uid().slice(0, 6)}`,
          assessmentId: assessId,
          studentId: stu.id,
          classId: stu.classId,
          sessionId: structure.sessionId,
          code: part.code,
          label: part.label,
          dueDate: dayOffset(Number(part.dueOffsetDays || 0), refDate),
          amountPaise: partPaise,
          lateFeePaise: 0,
          status: "Pending",
        });
      });
      createdCount += 1;
    }

    audit(
      db,
      actor,
      "Applied fee structure to class",
      "feeStructures",
      structureId,
      null,
      { classId: structure.classId, assessmentsCreated: createdCount },
    );
    return createdCount;
  });
}

export async function applyLateFeeToInstalment(instalmentId, amountPaise, reason) {
  return transaction((db) => {
    const actor = requireClerk(db, "fees.configure");
    const inst = db.feeInstalments.find((i) => i.id === instalmentId);
    check(inst, "Fee instalment not found.");
    const penalty = ensurePositivePaise(amountPaise, "late fee");
    check(reason?.trim(), "Enter a reason for applying late fee.");
    const before = structuredClone(inst);
    inst.lateFeePaise = Math.round(Number(inst.lateFeePaise || 0)) + penalty;
    inst.lateFeeReason = reason.trim();
    audit(db, actor, "Applied late fee penalty", "feeInstalments", inst.id, before, inst, reason.trim());
    return inst;
  });
}

export async function requestConcession(studentId, input) {
  return transaction((db) => {
    const actor = requireClerk(db, "fees.concession.request");
    const stu = db.students.find((s) => s.id === studentId);
    check(stu, "Student not found.");
    const amountPaise = ensurePositivePaise(input.amountPaise, "concession amount");
    const reason = String(input.reason || "").trim();
    check(reason, "Enter justification remarks for this concession request.");
    const account = computeStudentFeeAccount(db, studentId, {
      sessionId: input.sessionId || stu.sessionId || db.sessionId,
    });
    check(
      amountPaise <= account.totalAssessedPaise,
      "Concession request cannot exceed total assessed fees.",
    );
    const clerk = db.clerks.find((c) => c.id === actor.clerkProfileId);
    const req = {
      id: `fcreq-${uid().slice(0, 8)}`,
      studentId: stu.id,
      classId: stu.classId,
      sessionId: account.sessionId,
      name: `${input.category || "Concession"} · ${stu.name}`,
      category: input.category || "Fee Concession",
      amountPaise,
      reason,
      requestedById: actor.clerkProfileId,
      requestedByName: clerk?.name || "Office Clerk",
      submittedAt: today(),
      status: "Pending",
    };
    db.feeConcessionRequests.unshift(req);
    audit(db, actor, "Requested fee concession", "feeConcessionRequests", req.id, null, req, reason);
    return req;
  });
}

export async function requestFeeRefund(studentId, input) {
  return transaction((db) => {
    const actor = requireClerk(db, "fees.refund.request");
    const stu = db.students.find((s) => s.id === studentId);
    check(stu, "Student not found.");
    const amountPaise = ensurePositivePaise(input.amountPaise, "refund amount");
    const reason = String(input.reason || "").trim();
    check(reason, "Enter a reason for the refund request.");
    const account = computeStudentFeeAccount(db, studentId, {
      sessionId: input.sessionId || stu.sessionId || db.sessionId,
    });
    check(
      amountPaise <= account.netCollectedPaise - account.approvedRefundPaise,
      "Refund amount cannot exceed net collected payments.",
    );
    const clerk = db.clerks.find((c) => c.id === actor.clerkProfileId);
    const req = {
      id: `fref-${uid().slice(0, 8)}`,
      studentId: stu.id,
      classId: stu.classId,
      sessionId: account.sessionId,
      name: `Refund request · ${stu.name}`,
      amountPaise,
      mode: input.mode || "Bank Transfer",
      reason,
      requestedById: actor.clerkProfileId,
      requestedByName: clerk?.name || "Office Clerk",
      submittedAt: today(),
      status: "Pending",
    };
    db.feeRefundRequests.unshift(req);
    audit(db, actor, "Requested fee refund", "feeRefundRequests", req.id, null, req, reason);
    return req;
  });
}
