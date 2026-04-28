console.log("SERVER STARTING...");

const express = require("express");
const sql = require("mssql");
const cors = require("cors");

const app = express();

app.use(cors());
app.use(express.json());
app.use(express.static("public"));

const dbConfig = {
  user: "User3260",
  password: "student",
  server: "70.35.195.23",
  database: "3260-Coach_Session_Planner",
  options: {
    trustServerCertificate: true,
    encrypt: false
  }
};

app.get("/api/test", (req, res) => {
  res.json({ message: "CoachPlanner API is working" });
});

app.get("/api/sessions", async (req, res) => {
  try {
    const pool = await sql.connect(dbConfig);

    const result = await pool.request().query(`
      SELECT 
        s.session_id,
        s.session_date,
        s.start_time,
        s.duration_minutes,
        s.status,
        s.session_type,
        c.first_name + ' ' + c.last_name AS coach_name
      FROM Sessions s
      JOIN Coaches c ON s.coach_id = c.coach_id
      ORDER BY s.session_date, s.start_time;
    `);

    res.json(result.recordset);
  } catch (err) {
    res.status(500).send(err.message);
  }
});

app.post("/api/sessions", async (req, res) => {
  try {
    const { coach_id, session_date, start_time, duration_minutes, session_type } = req.body;

    const pool = await sql.connect(dbConfig);

    await pool.request()
      .input("coach_id", sql.Int, coach_id)
      .input("session_date", sql.Date, session_date)
      .input("start_time", sql.Time, start_time)
      .input("duration_minutes", sql.Int, duration_minutes)
      .input("session_type", sql.VarChar(30), session_type)
      .query(`
        INSERT INTO Sessions 
        (coach_id, session_date, start_time, duration_minutes, status, session_type)
        VALUES 
        (@coach_id, @session_date, @start_time, @duration_minutes, 'Planned', @session_type)
      `);

    res.json({ message: "Session created successfully" });
  } catch (err) {
    res.status(500).send(err.message);
  }
});

app.get("/api/session/:id", async (req, res) => {
  try {
    const pool = await sql.connect(dbConfig);
    const sessionId = req.params.id;

    const session = await pool.request()
      .input("sessionId", sql.Int, sessionId)
      .query(`
        SELECT 
          s.session_id,
          s.session_date,
          s.start_time,
          s.duration_minutes,
          s.status,
          s.session_type,
          c.first_name + ' ' + c.last_name AS coach_name
        FROM Sessions s
        JOIN Coaches c ON s.coach_id = c.coach_id
        WHERE s.session_id = @sessionId;
      `);

    const players = await pool.request()
      .input("sessionId", sql.Int, sessionId)
      .query(`
        SELECT 
          p.player_id,
          p.first_name,
          p.last_name,
          p.age,
          p.skill_level,
          p.dominant_hand
        FROM Session_Players sp
        JOIN Players p ON sp.player_id = p.player_id
        WHERE sp.session_id = @sessionId;
      `);

    const drills = await pool.request()
      .input("sessionId", sql.Int, sessionId)
      .query(`
        SELECT 
          sd.session_drill_id,
          sd.drill_order,
          sd.planned_duration_minutes,
          d.drill_id,
          d.drill_name,
          d.description,
          d.duration_minutes,
          d.min_players,
          d.max_players,
          d.difficulty_level,
          d.equipment_needed
        FROM Session_Drills sd
        JOIN Drills d ON sd.drill_id = d.drill_id
        WHERE sd.session_id = @sessionId
        ORDER BY sd.drill_order;
      `);

    const notes = await pool.request()
      .input("sessionId", sql.Int, sessionId)
      .query(`
        SELECT 
          pn.note_id,
          pn.note_text,
          pn.rating,
          pn.note_date,
          p.first_name,
          p.last_name
        FROM Performance_Notes pn
        JOIN Players p ON pn.player_id = p.player_id
        WHERE pn.session_id = @sessionId;
      `);

    res.json({
      session: session.recordset[0],
      players: players.recordset,
      drills: drills.recordset,
      notes: notes.recordset
    });
  } catch (err) {
    res.status(500).send(err.message);
  }
});

app.get("/api/players", async (req, res) => {
  try {
    const pool = await sql.connect(dbConfig);

    const result = await pool.request().query(`
      SELECT player_id, first_name, last_name, age, skill_level, dominant_hand
      FROM Players
      ORDER BY last_name;
    `);

    res.json(result.recordset);
  } catch (err) {
    res.status(500).send(err.message);
  }
});

app.get("/api/groups", async (req, res) => {
  try {
    const pool = await sql.connect(dbConfig);

    const groups = await pool.request().query(`
      SELECT 
        g.group_id,
        g.group_name,
        g.group_level,
        c.first_name + ' ' + c.last_name AS coach_name
      FROM Groups g
      JOIN Coaches c ON g.coach_id = c.coach_id;
    `);

    const members = await pool.request().query(`
      SELECT 
        g.group_id,
        p.player_id,
        p.first_name,
        p.last_name,
        p.skill_level
      FROM Group_Players gp
      JOIN Groups g ON gp.group_id = g.group_id
      JOIN Players p ON gp.player_id = p.player_id
      ORDER BY g.group_id, p.last_name;
    `);

    res.json({
      groups: groups.recordset,
      members: members.recordset
    });
  } catch (err) {
    res.status(500).send(err.message);
  }
});

app.get("/api/drills", async (req, res) => {
  try {
    const pool = await sql.connect(dbConfig);

    const drills = await pool.request().query(`
      SELECT 
        drill_id,
        drill_name,
        description,
        duration_minutes,
        min_players,
        max_players,
        difficulty_level,
        equipment_needed
      FROM Drills
      ORDER BY drill_name;
    `);

    const tags = await pool.request().query(`
      SELECT 
        dta.drill_id,
        dt.tag_name
      FROM Drill_Tag_Assignments dta
      JOIN Drill_Tags dt ON dta.tag_id = dt.tag_id
      ORDER BY dta.drill_id, dt.tag_name;
    `);

    res.json({
      drills: drills.recordset,
      tags: tags.recordset
    });
  } catch (err) {
    res.status(500).send(err.message);
  }
});

app.post("/api/notes", async (req, res) => {
  try {
    const { session_id, player_id, note_text, rating } = req.body;

    const pool = await sql.connect(dbConfig);

    await pool.request()
      .input("session_id", sql.Int, session_id)
      .input("player_id", sql.Int, player_id)
      .input("note_text", sql.VarChar(500), note_text)
      .input("rating", sql.Int, rating)
      .query(`
        INSERT INTO Performance_Notes 
        (session_id, player_id, note_text, rating, note_date)
        VALUES
        (@session_id, @player_id, @note_text, @rating, GETDATE());
      `);

    res.json({ message: "Performance note added successfully" });
  } catch (err) {
    res.status(500).send(err.message);
  }
});

app.put("/api/session/:id/complete", async (req, res) => {
  try {
    const pool = await sql.connect(dbConfig);

    await pool.request()
      .input("sessionId", sql.Int, req.params.id)
      .query(`
        UPDATE Sessions
        SET status = 'Completed'
        WHERE session_id = @sessionId;
      `);

    res.json({ message: "Session marked as completed" });
  } catch (err) {
    res.status(500).send(err.message);
  }
});

const PORT = process.env.PORT || 3000;

app.listen(PORT, () => {
  console.log(`CoachPlanner running on port ${PORT}`);
});