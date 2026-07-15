const express = require("express");
const db = require("../db/database");
const { requireAuth } = require("../middleware/auth");

const router = express.Router();
router.use(requireAuth);

function toDateKey(iso) {
  return new Date(iso).toISOString().slice(0, 10);
}

function minutesBetween(start, end) {
  return Math.max(0, (new Date(end) - new Date(start)) / 60000);
}

function getFocusSessions(userId) {
  return db
    .prepare("SELECT * FROM sessions WHERE user_id = ? AND mode = 'focus' AND completed = 1")
    .all(userId);
}

router.get("/summary", (req, res) => {
  const focusSessions = getFocusSessions(req.userId);
  const totalFocusMinutes = focusSessions.reduce(
    (sum, s) => sum + minutesBetween(s.start_time, s.end_time),
    0
  );
  const todayKey = toDateKey(new Date().toISOString());
  const todaysSessions = focusSessions.filter((s) => toDateKey(s.start_time) === todayKey);
  const todaysFocusMinutes = todaysSessions.reduce(
    (sum, s) => sum + minutesBetween(s.start_time, s.end_time),
    0
  );

  const totalTasks = db.prepare("SELECT COUNT(*) c FROM tasks WHERE user_id = ?").get(req.userId).c;
  const completedTasks = db
    .prepare("SELECT COUNT(*) c FROM tasks WHERE user_id = ? AND status = 'completed'")
    .get(req.userId).c;

  res.json({
    totalSessions: focusSessions.length,
    totalFocusMinutes: Math.round(totalFocusMinutes),
    totalFocusHours: +(totalFocusMinutes / 60).toFixed(1),
    todaysSessions: todaysSessions.length,
    todaysFocusMinutes: Math.round(todaysFocusMinutes),
    totalTasks,
    completedTasks,
    pendingTasks: totalTasks - completedTasks,
  });
});

router.get("/daily", (req, res) => {
  const days = parseInt(req.query.days) || 7;
  const focusSessions = getFocusSessions(req.userId);

  const result = [];
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    const key = d.toISOString().slice(0, 10);
    const sessionsForDay = focusSessions.filter((s) => toDateKey(s.start_time) === key);
    const minutes = sessionsForDay.reduce(
      (sum, s) => sum + minutesBetween(s.start_time, s.end_time),
      0
    );
    result.push({
      date: key,
      label: d.toLocaleDateString("en-US", { weekday: "short" }),
      sessions: sessionsForDay.length,
      focusMinutes: Math.round(minutes),
      focusHours: +(minutes / 60).toFixed(2),
    });
  }
  res.json(result);
});

router.get("/weekly", (req, res) => {
  const weeks = parseInt(req.query.weeks) || 6;
  const focusSessions = getFocusSessions(req.userId);

  function weekKey(date) {
    const d = new Date(date);
    const onejan = new Date(d.getFullYear(), 0, 1);
    const week = Math.ceil(((d - onejan) / 86400000 + onejan.getDay() + 1) / 7);
    return `${d.getFullYear()}-W${week}`;
  }

  const result = [];
  const seen = new Set();
  for (let i = weeks - 1; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i * 7);
    const key = weekKey(d);
    if (seen.has(key)) continue;
    seen.add(key);
    const sessionsForWeek = focusSessions.filter((s) => weekKey(s.start_time) === key);
    const minutes = sessionsForWeek.reduce(
      (sum, s) => sum + minutesBetween(s.start_time, s.end_time),
      0
    );
    result.push({
      week: key,
      sessions: sessionsForWeek.length,
      focusHours: +(minutes / 60).toFixed(2),
    });
  }
  res.json(result);
});

// Streaks & achievement badges
router.get("/streaks", (req, res) => {
  const focusSessions = getFocusSessions(req.userId);
  const totalFocusMinutes = focusSessions.reduce(
    (sum, s) => sum + minutesBetween(s.start_time, s.end_time),
    0
  );

  const activeDays = Array.from(new Set(focusSessions.map((s) => toDateKey(s.start_time)))).sort();

  // Current streak: consecutive days up to and including today (or yesterday if today has no session yet)
  let currentStreak = 0;
  const daySet = new Set(activeDays);
  let cursor = new Date();
  // allow the streak to still count if today has no session yet, starting from yesterday
  if (!daySet.has(toDateKey(cursor.toISOString()))) {
    cursor.setDate(cursor.getDate() - 1);
  }
  while (daySet.has(toDateKey(cursor.toISOString()))) {
    currentStreak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }

  // Longest streak across all active days
  let longestStreak = 0;
  let run = 0;
  let prevDate = null;
  for (const dayKey of activeDays) {
    if (prevDate) {
      const diff = (new Date(dayKey) - new Date(prevDate)) / 86400000;
      run = diff === 1 ? run + 1 : 1;
    } else {
      run = 1;
    }
    longestStreak = Math.max(longestStreak, run);
    prevDate = dayKey;
  }

  const totalSessions = focusSessions.length;
  const totalHours = totalFocusMinutes / 60;

  const badgeDefs = [
    { id: "first_session", label: "First Ember", desc: "Complete your first focus session", earned: totalSessions >= 1 },
    { id: "ten_sessions", label: "Warming Up", desc: "Complete 10 focus sessions", earned: totalSessions >= 10 },
    { id: "fifty_sessions", label: "Steady Burn", desc: "Complete 50 focus sessions", earned: totalSessions >= 50 },
    { id: "hundred_sessions", label: "Century", desc: "Complete 100 focus sessions", earned: totalSessions >= 100 },
    { id: "five_hours", label: "5 Hour Flame", desc: "Log 5 total focus hours", earned: totalHours >= 5 },
    { id: "twentyfive_hours", label: "Bonfire", desc: "Log 25 total focus hours", earned: totalHours >= 25 },
    { id: "three_day_streak", label: "Spark Chain", desc: "3-day focus streak", earned: longestStreak >= 3 },
    { id: "seven_day_streak", label: "Week of Fire", desc: "7-day focus streak", earned: longestStreak >= 7 },
    { id: "thirty_day_streak", label: "Eternal Flame", desc: "30-day focus streak", earned: longestStreak >= 30 },
  ];

  res.json({
    currentStreak,
    longestStreak,
    activeDaysCount: activeDays.length,
    badges: badgeDefs,
  });
});

module.exports = router;
