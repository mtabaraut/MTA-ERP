import { dayOffset } from "../../../src/shared/utils/dates.js";

export function createMockExaminations({
  sessionId,
  teacherId,
  classes,
  teacherAssignments,
  date,
}) {
  const gradingSchemes = [
    {
      id: "scheme-cbse-8",
      name: "CBSE 8-Point Grading Scale",
      passPercentage: 33,
      bands: [
        { grade: "A1", min: 91, max: 100, label: "Outstanding" },
        { grade: "A2", min: 81, max: 90, label: "Excellent" },
        { grade: "B1", min: 71, max: 80, label: "Very Good" },
        { grade: "B2", min: 61, max: 70, label: "Good" },
        { grade: "C1", min: 51, max: 60, label: "Above Average" },
        { grade: "C2", min: 41, max: 50, label: "Average" },
        { grade: "D", min: 33, max: 40, label: "Pass" },
        { grade: "E", min: 0, max: 32, label: "May benefit from additional support" },
      ],
    },
    {
      id: "scheme-mastery-5",
      name: "Internal Mastery Scale",
      passPercentage: 35,
      bands: [
        { grade: "A+", min: 85, max: 100, label: "Exemplary" },
        { grade: "A", min: 70, max: 84, label: "Proficient" },
        { grade: "B", min: 55, max: 69, label: "Developing" },
        { grade: "C", min: 35, max: 54, label: "Foundational" },
        { grade: "S", min: 0, max: 34, label: "May benefit from additional support" },
      ],
    },
  ];

  const examSpecs = [
    {
      id: "exam-ut1-c0",
      name: "Unit Test 1 — Mathematics",
      type: "Unit Test",
      classIdx: 0,
      dateOffset: -28,
      deadlineOffset: -22,
      status: "Completed",
      schemeId: "scheme-cbse-8",
      allowExempt: false,
      components: [
        { id: "c-written", name: "Written Test", maxMarks: 20, required: true },
        { id: "c-notebook", name: "Notebook", maxMarks: 5, required: true },
      ],
    },
    {
      id: "exam-pa1-c1",
      name: "Periodic Assessment 1 — Mathematics",
      type: "Periodic Assessment",
      classIdx: 1,
      dateOffset: -22,
      deadlineOffset: -16,
      status: "Completed",
      schemeId: "scheme-cbse-8",
      allowExempt: false,
      components: [
        { id: "c-penpaper", name: "Pen-Paper Test", maxMarks: 20, required: true },
        { id: "c-activity", name: "Subject Enrichment", maxMarks: 5, required: true },
        { id: "c-portfolio", name: "Portfolio", maxMarks: 5, required: true },
      ],
    },
    {
      id: "exam-hy-c0",
      name: "Half-Yearly Examination — Mathematics",
      type: "Half-Yearly Examination",
      classIdx: 0,
      dateOffset: -6,
      deadlineOffset: 2,
      status: "Completed",
      schemeId: "scheme-cbse-8",
      allowExempt: true,
      components: [
        { id: "c-theory", name: "Theory", maxMarks: 80, required: true },
        { id: "c-internal", name: "Internal Assessment", maxMarks: 20, required: true },
      ],
    },
    {
      id: "exam-hy-c2",
      name: "Half-Yearly Examination — Physics",
      type: "Half-Yearly Examination",
      classIdx: 2,
      dateOffset: -4,
      deadlineOffset: 3,
      status: "Ongoing",
      schemeId: "scheme-cbse-8",
      allowExempt: true,
      components: [
        { id: "c-theory", name: "Theory", maxMarks: 70, required: true },
        { id: "c-practical", name: "Practical", maxMarks: 30, required: true },
      ],
    },
    {
      id: "exam-prac-c4",
      name: "Practical Examination — Physics Lab",
      type: "Practical Examination",
      classIdx: 4,
      dateOffset: -2,
      deadlineOffset: 4,
      status: "Ongoing",
      schemeId: "scheme-mastery-5",
      allowExempt: false,
      components: [
        { id: "c-exp", name: "Lab Experiment", maxMarks: 20, required: true },
        { id: "c-viva", name: "Viva Voce", maxMarks: 10, required: true },
      ],
    },
    {
      id: "exam-ia-c3",
      name: "Internal Assessment — General Science",
      type: "Internal Assessment",
      classIdx: 3,
      dateOffset: -3,
      deadlineOffset: 1,
      status: "Completed",
      schemeId: "scheme-mastery-5",
      allowExempt: false,
      components: [
        { id: "c-project", name: "Lab Activity & Project", maxMarks: 15, required: true },
        { id: "c-quiz", name: "Oral Quiz", maxMarks: 5, required: true },
      ],
    },
    {
      id: "exam-pb-c5",
      name: "Pre-Board Examination — Mathematics",
      type: "Pre-Board Examination",
      classIdx: 5,
      dateOffset: 8,
      deadlineOffset: 15,
      status: "Upcoming",
      schemeId: "scheme-cbse-8",
      allowExempt: false,
      components: [
        { id: "c-theory", name: "Theory", maxMarks: 80, required: true },
        { id: "c-internal", name: "Internal Assessment", maxMarks: 20, required: true },
      ],
    },
    {
      id: "exam-ann-c1",
      name: "Annual Examination — Mathematics",
      type: "Annual Examination",
      classIdx: 1,
      dateOffset: 24,
      deadlineOffset: 30,
      status: "Upcoming",
      schemeId: "scheme-cbse-8",
      allowExempt: false,
      components: [
        { id: "c-theory", name: "Theory", maxMarks: 80, required: true },
        { id: "c-internal", name: "Internal Assessment", maxMarks: 20, required: true },
      ],
    },
  ];

  const examinations = [];
  const assessmentComponents = [];

  examSpecs.forEach((spec) => {
    const cls = classes[spec.classIdx];
    const assignment = teacherAssignments.find((a) => a.classId === cls.id);
    const maxMarks = spec.components.reduce((sum, c) => sum + c.maxMarks, 0);

    examinations.push({
      id: spec.id,
      academicSessionId: sessionId,
      sessionId,
      name: spec.name,
      examType: spec.type,
      classId: cls.id,
      sectionId: cls.sectionId,
      subjectId: assignment.subjectId,
      teacherId,
      gradingSchemeId: spec.schemeId,
      allowExempt: spec.allowExempt,
      examDate: dayOffset(spec.dateOffset, date),
      marksEntryDeadline: dayOffset(spec.deadlineOffset, date),
      maxMarks,
      status: spec.status,
      createdAt: dayOffset(spec.dateOffset - 10, date) + "T09:00:00.000Z",
      updatedAt: dayOffset(Math.min(0, spec.dateOffset), date) + "T12:00:00.000Z",
    });

    spec.components.forEach((comp, idx) => {
      assessmentComponents.push({
        id: `${spec.id}_${comp.id}`,
        examId: spec.id,
        academicSessionId: sessionId,
        sessionId,
        name: comp.name,
        maxMarks: comp.maxMarks,
        required: comp.required,
        order: idx + 1,
      });
    });
  });

  return {
    gradingSchemes,
    assessmentComponents,
    examinations,
  };
}
