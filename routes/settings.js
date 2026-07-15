const express = require("express");
const db = require("../db/database");
const { requireAuth } = require("../middleware/auth");

const router = express.Router();
router.use(requireAuth);

function toClient(row) {
  return {
    theme: row.theme,
    alarmSound: row.alarm_sound,
    alarmVolume: row.alarm_volume,
    longBreakInterval: row.long_break_interval,
  };
}

router.get("/", (req, res) => {
  let row = db.prepare("SELECT * FROM settings WHERE user_id = ?").get(req.userId);
  if (!row) {
    db.prepare("INSERT INTO settings (user_id) VALUES (?)").run(req.userId);
    row = db.prepare("SELECT * FROM settings WHERE user_id = ?").get(req.userId);
  }
  res.json(toClient(row));
});

router.patch("/", (req, res) => {
  const { theme, alarmSound, alarmVolume, longBreakInterval } = req.body;
  const current = db.prepare("SELECT * FROM settings WHERE user_id = ?").get(req.userId);
  if (!current) {
    db.prepare("INSERT INTO settings (user_id) VALUES (?)").run(req.userId);
  }
  db.prepare(
    `UPDATE settings SET
       theme = COALESCE(?, theme),
       alarm_sound = COALESCE(?, alarm_sound),
       alarm_volume = COALESCE(?, alarm_volume),
       long_break_interval = COALESCE(?, long_break_interval)
     WHERE user_id = ?`
  ).run(theme ?? null, alarmSound ?? null, alarmVolume ?? null, longBreakInterval ?? null, req.userId);

  const updated = db.prepare("SELECT * FROM settings WHERE user_id = ?").get(req.userId);
  res.json(toClient(updated));
});

module.exports = router;
