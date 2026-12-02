import { today } from "../../shared/utils/dates.js";

export function topicIsDelayed(topic, refDate = today()) {
  return (
    topic.status !== "Completed" &&
    Boolean(topic.plannedCompletionDate) &&
    topic.plannedCompletionDate < refDate
  );
}

export function computeChapterStats(topics, chapter, refDate = today()) {
  const totalTopics = topics.length;
  const completedTopics = topics.filter((t) => t.status === "Completed").length;
  const inProgressTopics = topics.filter(
    (t) => t.status === "In Progress",
  ).length;
  const notStartedTopics = totalTopics - completedTopics - inProgressTopics;
  const progress = totalTopics
    ? Math.round((completedTopics * 100) / totalTopics)
    : 0;
  const delayedTopics = topics.filter((t) =>
    topicIsDelayed(t, refDate),
  ).length;
  const status =
    totalTopics > 0 && completedTopics === totalTopics
      ? "Completed"
      : completedTopics > 0 || inProgressTopics > 0
        ? "In Progress"
        : "Not Started";
  const isDelayed =
    delayedTopics > 0 ||
    (status !== "Completed" &&
      Boolean(chapter?.plannedCompletionDate) &&
      chapter.plannedCompletionDate < refDate);
  const actualCompletionDate =
    status === "Completed"
      ? topics
          .map((t) => t.taughtDate)
          .filter(Boolean)
          .sort()
          .at(-1) || chapter?.actualCompletionDate || null
      : null;

  return {
    totalTopics,
    completedTopics,
    inProgressTopics,
    notStartedTopics,
    progress,
    delayedTopics,
    status,
    isDelayed,
    actualCompletionDate,
  };
}

export function computeSyllabusStats(db, syllabus, refDate = today()) {
  const chapters = db.syllabusChapters.filter(
    (ch) => ch.syllabusId === syllabus.id,
  );
  const allTopics = db.syllabusTopics.filter(
    (t) => t.syllabusId === syllabus.id,
  );

  const chapterStatsList = chapters.map((ch) => {
    const chTopics = allTopics.filter((t) => t.chapterId === ch.id);
    return {
      chapter: ch,
      topics: chTopics,
      ...computeChapterStats(chTopics, ch, refDate),
    };
  });

  const totalChapters = chapters.length;
  const completedChapters = chapterStatsList.filter(
    (c) => c.status === "Completed",
  ).length;
  const pendingChapters = totalChapters - completedChapters;

  const totalTopics = allTopics.length;
  const completedTopics = allTopics.filter(
    (t) => t.status === "Completed",
  ).length;
  const pendingTopics = totalTopics - completedTopics;
  const progress = totalTopics
    ? Math.round((completedTopics * 100) / totalTopics)
    : 0;

  const delayedTopics = allTopics.filter((t) =>
    topicIsDelayed(t, refDate),
  ).length;
  const delayedChapters = chapterStatsList.filter((c) => c.isDelayed).length;
  const isDelayed = delayedTopics > 0 || delayedChapters > 0;

  const upcomingDeadlines = allTopics.filter(
    (t) =>
      t.status !== "Completed" &&
      t.plannedCompletionDate >= refDate &&
      t.plannedCompletionDate <= addDaysSimple(refDate, 10),
  ).length;

  return {
    totalChapters,
    completedChapters,
    pendingChapters,
    totalTopics,
    completedTopics,
    pendingTopics,
    progress,
    delayedTopics,
    delayedChapters,
    isDelayed,
    upcomingDeadlines,
    chapters: chapterStatsList,
  };
}

export function computeOverallSyllabusStats(db, refDate = today()) {
  const list = (db.syllabi || []).map((s) => ({
    syllabus: s,
    stats: computeSyllabusStats(db, s, refDate),
  }));
  const totalChapters = list.reduce((n, x) => n + x.stats.totalChapters, 0);
  const completedChapters = list.reduce(
    (n, x) => n + x.stats.completedChapters,
    0,
  );
  const totalTopics = list.reduce((n, x) => n + x.stats.totalTopics, 0);
  const completedTopics = list.reduce(
    (n, x) => n + x.stats.completedTopics,
    0,
  );
  const delayedTopics = list.reduce((n, x) => n + x.stats.delayedTopics, 0);
  const upcomingDeadlines = list.reduce(
    (n, x) => n + x.stats.upcomingDeadlines,
    0,
  );
  const overallProgress = totalTopics
    ? Math.round((completedTopics * 100) / totalTopics)
    : 0;

  return {
    assignedSubjects: list.length,
    totalChapters,
    completedChapters,
    pendingChapters: totalChapters - completedChapters,
    totalTopics,
    completedTopics,
    pendingTopics: totalTopics - completedTopics,
    overallProgress,
    delayedTopics,
    upcomingDeadlines,
    items: list,
  };
}

function addDaysSimple(dateStr, days) {
  const d = new Date(dateStr + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}
