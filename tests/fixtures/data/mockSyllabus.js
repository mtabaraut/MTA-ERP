import { dayOffset } from "../../../src/shared/utils/dates.js";

const SYLLABUS_TEMPLATES = {
  math: [
    {
      title: "Number Systems & Rational Algebra",
      startOffset: -60,
      dueOffset: -30,
      topics: [
        ["Properties of Rational Numbers", -58, -48, "Completed", -49],
        ["Representation on Number Line", -47, -38, "Completed", -39],
        ["Linear Identities & Applications", -37, -30, "Completed", -31],
      ],
    },
    {
      title: "Linear Equations & Coordinate Graphs",
      startOffset: -28,
      dueOffset: -3,
      topics: [
        ["Equations with Variables on Both Sides", -28, -18, "Completed", -19],
        ["Word Problems on Ratios & Ages", -17, -8, "Completed", -7],
        ["Plotting Linear Solutions on Cartesian Plane", -7, -3, "In Progress", null],
      ],
    },
    {
      title: "Quadrilaterals & Geometric Proofs",
      startOffset: -2,
      dueOffset: 10,
      topics: [
        ["Angle Sum Property of Polygons", -2, 2, "In Progress", null],
        ["Parallelogram Theorems", 3, 6, "Not Started", null],
        ["Special Quadrilaterals Construction", 7, 10, "Not Started", null],
      ],
    },
    {
      title: "Mensuration & Surface Area",
      startOffset: 12,
      dueOffset: 28,
      topics: [
        ["Area of Trapezium & Polygons", 12, 18, "Not Started", null],
        ["Surface Area of Cuboid & Cylinder", 19, 24, "Not Started", null],
        ["Volume Problem Solving", 25, 28, "Not Started", null],
      ],
    },
  ],
  physics: [
    {
      title: "Motion, Speed & Graphical Analysis",
      startOffset: -55,
      dueOffset: -25,
      topics: [
        ["Distance, Displacement & Velocity", -55, -45, "Completed", -46],
        ["Distance-Time & Velocity-Time Graphs", -44, -34, "Completed", -34],
        ["Equations of Uniformly Accelerated Motion", -33, -25, "Completed", -26],
      ],
    },
    {
      title: "Force, Inertia & Laws of Motion",
      startOffset: -24,
      dueOffset: 4,
      topics: [
        ["Balanced & Unbalanced Forces", -24, -14, "Completed", -15],
        ["Newton's Second Law & Momentum", -13, -4, "Completed", -3],
        ["Conservation of Momentum Lab Demo", -3, 4, "In Progress", null],
      ],
    },
    {
      title: "Light, Reflection & Spherical Mirrors",
      startOffset: 5,
      dueOffset: 20,
      topics: [
        ["Laws of Reflection & Plane Mirrors", 5, 10, "Not Started", null],
        ["Ray Diagrams for Concave Mirrors", 11, 15, "Not Started", null],
        ["Mirror Formula & Magnification", 16, 20, "Not Started", null],
      ],
    },
  ],
  science: [
    {
      title: "Crop Production & Microorganisms",
      startOffset: -52,
      dueOffset: -22,
      topics: [
        ["Agricultural Practices & Irrigation", -52, -40, "Completed", -40],
        ["Useful & Harmful Microorganisms", -39, -30, "Completed", -31],
        ["Nitrogen Cycle & Preservation", -29, -22, "Completed", -23],
      ],
    },
    {
      title: "Materials: Metals, Non-Metals & Combustion",
      startOffset: -21,
      dueOffset: -1,
      topics: [
        ["Physical Properties of Metals", -21, -12, "Completed", -13],
        ["Chemical Reactions with Acids & Bases", -11, -4, "In Progress", null],
        ["Flame Zones & Fuel Efficiency", -3, -1, "Not Started", null],
      ],
    },
    {
      title: "Force, Pressure & Sound Waves",
      startOffset: 1,
      dueOffset: 18,
      topics: [
        ["Contact & Non-Contact Forces", 1, 6, "Not Started", null],
        ["Atmospheric & Liquid Pressure", 7, 12, "Not Started", null],
        ["Amplitude, Frequency & Pitch", 13, 18, "Not Started", null],
      ],
    },
  ],
};

export function createMockSyllabus({
  sessionId,
  teacherId,
  classes,
  teacherAssignments,
  date,
}) {
  const syllabi = [];
  const syllabusChapters = [];
  const syllabusTopics = [];
  const syllabusProgress = [];

  classes.forEach((cls, classIdx) => {
    const assignment = teacherAssignments.find((a) => a.classId === cls.id);
    const subjectId = assignment.subjectId;
    const templates = SYLLABUS_TEMPLATES[subjectId] || SYLLABUS_TEMPLATES.math;
    const syllabusId = "syl-" + cls.id + "-" + subjectId;
    const lastChapter = templates[templates.length - 1];

    syllabi.push({
      id: syllabusId,
      academicSessionId: sessionId,
      sessionId,
      teacherId,
      classId: cls.id,
      sectionId: cls.sectionId,
      subjectId,
      title: `${cls.name} · ${subjectId.charAt(0).toUpperCase() + subjectId.slice(1)} Syllabus`,
      plannedCompletionDate: dayOffset(lastChapter.dueOffset, date),
      createdAt: dayOffset(-65, date) + "T09:00:00.000Z",
      updatedAt: dayOffset(-2, date) + "T14:00:00.000Z",
      status: "Active",
    });

    templates.forEach((ch, chIdx) => {
      const chapterId = `${syllabusId}-ch-${chIdx + 1}`;
      const chPlannedStart = dayOffset(ch.startOffset, date);
      const chPlannedDue = dayOffset(ch.dueOffset, date);

      const topicIds = [];
      ch.topics.forEach(([topicTitle, sOff, dOff, status, taughtOff], tIdx) => {
        const topicId = `${chapterId}-t-${tIdx + 1}`;
        topicIds.push(topicId);
        // Slightly vary status across classes so charts & analytics are rich
        let effectiveStatus = status;
        let effectiveTaught = taughtOff != null ? dayOffset(taughtOff, date) : null;
        if (classIdx % 2 === 1 && chIdx === 1 && tIdx === 2 && status === "Not Started") {
          effectiveStatus = "In Progress";
        }
        if (classIdx === 5 && chIdx === 1 && tIdx === 2) {
          effectiveStatus = "Completed";
          effectiveTaught = dayOffset(-2, date);
        }

        const isDelayed =
          effectiveStatus !== "Completed" && dayOffset(dOff, date) < date;

        syllabusTopics.push({
          id: topicId,
          syllabusId,
          chapterId,
          academicSessionId: sessionId,
          sessionId,
          classId: cls.id,
          subjectId,
          teacherId,
          order: tIdx + 1,
          title: topicTitle,
          plannedStartDate: dayOffset(sOff, date),
          plannedCompletionDate: dayOffset(dOff, date),
          taughtDate: effectiveTaught,
          status: effectiveStatus,
          remarks:
            effectiveStatus === "Completed"
              ? "Covered with class practice exercises."
              : effectiveStatus === "In Progress"
                ? "Concept introduced; problem solving underway."
                : "",
          delayReason: isDelayed
            ? "Extra revision session conducted on prerequisite concepts."
            : "",
          resources: [],
          updatedAt:
            (effectiveTaught || dayOffset(-1, date)) + "T11:30:00.000Z",
        });

        if (effectiveStatus === "Completed") {
          syllabusProgress.push({
            id: `sp-${topicId}`,
            syllabusId,
            chapterId,
            topicId,
            academicSessionId: sessionId,
            sessionId,
            teacherId,
            previousStatus: "In Progress",
            newStatus: "Completed",
            taughtDate: effectiveTaught,
            remarks: "Covered with class practice exercises.",
            delayReason: "",
            updatedAt: effectiveTaught + "T15:00:00.000Z",
          });
        }
      });

      const chapterTopics = syllabusTopics.filter(
        (t) => t.chapterId === chapterId,
      );
      const completedCount = chapterTopics.filter(
        (t) => t.status === "Completed",
      ).length;
      const chapterStatus =
        completedCount === chapterTopics.length
          ? "Completed"
          : chapterTopics.some((t) => t.status !== "Not Started")
            ? "In Progress"
            : "Not Started";

      syllabusChapters.push({
        id: chapterId,
        syllabusId,
        academicSessionId: sessionId,
        sessionId,
        classId: cls.id,
        subjectId,
        teacherId,
        chapterNumber: chIdx + 1,
        title: ch.title,
        plannedStartDate: chPlannedStart,
        plannedCompletionDate: chPlannedDue,
        actualCompletionDate:
          chapterStatus === "Completed"
            ? chapterTopics
                .map((t) => t.taughtDate)
                .filter(Boolean)
                .sort()
                .at(-1) || chPlannedDue
            : null,
        status: chapterStatus,
        remarks:
          chapterStatus === "Completed"
            ? "All topics completed and recap quiz conducted."
            : "",
        resources: [],
        topicCount: topicIds.length,
      });
    });
  });

  return {
    syllabi,
    syllabusChapters,
    syllabusTopics,
    syllabusProgress,
  };
}
