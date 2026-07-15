const express = require("express");
const cors = require("cors");

require("./db/database"); // ensures tables exist on boot

const authRouter = require("./routes/auth");
const tasksRouter = require("./routes/tasks");
const sessionsRouter = require("./routes/sessions");
const analyticsRouter = require("./routes/analytics");
const settingsRouter = require("./routes/settings");

const app = express();
const PORT = process.env.PORT || 5000;

app.use(cors());
app.use(express.json());

app.get("/api/health", (req, res) => {
  res.json({ status: "ok", message: "Pomodoro Tracker API is running" });
});

app.use("/api/auth", authRouter);
app.use("/api/tasks", tasksRouter);
app.use("/api/sessions", sessionsRouter);
app.use("/api/analytics", analyticsRouter);
app.use("/api/settings", settingsRouter);

app.use((req, res) => {
  res.status(404).json({ error: "Route not found" });
});

app.listen(PORT, () => {
  console.log(`Pomodoro Tracker API running on http://localhost:${PORT}`);
});
