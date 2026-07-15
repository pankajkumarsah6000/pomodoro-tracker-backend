const express = require("express");
const { nanoid } = require("nanoid");
const db = require("../db/database");
const { requireAuth } = require("../middleware/auth");

const router = express.Router();
router.use(requireAuth);

function toClient(row) {
  return {
    id: row.id,
    taskId: row.task_id,
    startTime: row.start_time,
    endTime: row.end_time,
    completed: !!row.completed,
    mode: row.mode,
    plannedMinutes: row.planned_minutes,
    createdAt: row.created_at,
  };
}

router.get("/", (req, res) => {
  const rows = db
    .prepare("SELECT * FROM sessions WHERE user_id = ? ORDER BY created_at DESC")
    .all(req.userId);
  res.json(rows.map(toClient));
});

router.post("/", (req, res) => {
  const { startTime, endTime, completed, taskId, mode, plannedMinutes } = req.body;
  if (!startTime || !endTime) {
    return res.status(400).json({ error: "startTime and endTime are required" });
  }
  const id = nanoid();
  const createdAt = new Date().toISOString();
  db.prepare(
    `INSERT INTO sessions (id, user_id, task_id, start_time, end_time, completed, mode, planned_minutes, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    req.userId,
    taskId || null,
    startTime,
    endTime,
    completed ? 1 : 0,
    mode || "focus",
    plannedMinutes || 25,
    createdAt
  );

  if (completed && mode === "focus" && taskId) {
    db.prepare(
      "UPDATE tasks SET completed_pomodoros = completed_pomodoros + 1 WHERE id = ? AND user_id = ?"
    ).run(taskId, req.userId);
  }

  const row = db.prepare("SELECT * FROM sessions WHERE id = ?").get(id);
  res.status(201).json(toClient(row));
});

router.delete("/:id", (req, res) => {
  const result = db
    .prepare("DELETE FROM sessions WHERE id = ? AND user_id = ?")
    .run(req.params.id, req.userId);
  if (result.changes === 0) return res.status(404).json({ error: "Session not found" });
  res.status(204).end();
});

module.exports = router;
