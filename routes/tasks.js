const express = require("express");
const { nanoid } = require("nanoid");
const db = require("../db/database");
const { requireAuth } = require("../middleware/auth");

const router = express.Router();
router.use(requireAuth);

function toClient(row) {
  return {
    id: row.id,
    title: row.title,
    status: row.status,
    duration: row.duration,
    completedPomodoros: row.completed_pomodoros,
    createdAt: row.created_at,
  };
}

router.get("/", (req, res) => {
  const rows = db
    .prepare("SELECT * FROM tasks WHERE user_id = ? ORDER BY created_at DESC")
    .all(req.userId);
  res.json(rows.map(toClient));
});

router.post("/", (req, res) => {
  const { title, duration } = req.body;
  if (!title || !title.trim()) {
    return res.status(400).json({ error: "Title is required" });
  }
  const id = nanoid();
  const createdAt = new Date().toISOString();
  db.prepare(
    "INSERT INTO tasks (id, user_id, title, status, duration, completed_pomodoros, created_at) VALUES (?, ?, ?, 'pending', ?, 0, ?)"
  ).run(id, req.userId, title.trim(), duration || 25, createdAt);
  const row = db.prepare("SELECT * FROM tasks WHERE id = ?").get(id);
  res.status(201).json(toClient(row));
});

router.patch("/:id", (req, res) => {
  const existing = db
    .prepare("SELECT * FROM tasks WHERE id = ? AND user_id = ?")
    .get(req.params.id, req.userId);
  if (!existing) return res.status(404).json({ error: "Task not found" });

  const { title, status, duration, completedPomodoros } = req.body;
  db.prepare(
    `UPDATE tasks SET
       title = COALESCE(?, title),
       status = COALESCE(?, status),
       duration = COALESCE(?, duration),
       completed_pomodoros = COALESCE(?, completed_pomodoros)
     WHERE id = ? AND user_id = ?`
  ).run(
    title ?? null,
    status ?? null,
    duration ?? null,
    completedPomodoros ?? null,
    req.params.id,
    req.userId
  );

  const row = db.prepare("SELECT * FROM tasks WHERE id = ?").get(req.params.id);
  res.json(toClient(row));
});

router.delete("/:id", (req, res) => {
  const result = db
    .prepare("DELETE FROM tasks WHERE id = ? AND user_id = ?")
    .run(req.params.id, req.userId);
  if (result.changes === 0) return res.status(404).json({ error: "Task not found" });
  res.status(204).end();
});

module.exports = router;
