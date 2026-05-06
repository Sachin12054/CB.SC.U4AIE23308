const express = require('express');
const cors = require('cors');
const dotenv = require('dotenv');
const { Pool } = require('pg');

dotenv.config();

const app = express();
const port = Number(process.env.PORT || 4000);

const pool = new Pool({
  host: process.env.DB_HOST,
  port: Number(process.env.DB_PORT || 5432),
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
});

app.use(cors());
app.use(express.json());

const requireToken = (req, res, next) => {
  const auth = req.headers.authorization || '';
  if (!auth.startsWith('Bearer ')) {
    return res.status(401).json({ success: false, error: 'Missing bearer token' });
  }
  next();
};

async function initDb() {
  const schema = `
    CREATE TABLE IF NOT EXISTS users (
      id SERIAL PRIMARY KEY,
      email VARCHAR(255) UNIQUE NOT NULL,
      name VARCHAR(255) NOT NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS notifications (
      id SERIAL PRIMARY KEY,
      title VARCHAR(200) NOT NULL,
      message TEXT NOT NULL,
      type VARCHAR(50) NOT NULL,
      priority VARCHAR(20) NOT NULL DEFAULT 'medium',
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS user_notifications (
      id SERIAL PRIMARY KEY,
      user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      notification_id INT NOT NULL REFERENCES notifications(id) ON DELETE CASCADE,
      is_read BOOLEAN DEFAULT FALSE,
      read_at TIMESTAMP,
      UNIQUE(user_id, notification_id)
    );

    CREATE INDEX IF NOT EXISTS idx_user_notif_user ON user_notifications(user_id);
    CREATE INDEX IF NOT EXISTS idx_user_notif_read ON user_notifications(is_read);
    CREATE INDEX IF NOT EXISTS idx_notif_type ON notifications(type);
    CREATE INDEX IF NOT EXISTS idx_notif_created ON notifications(created_at DESC);
  `;

  await pool.query(schema);
}

async function getDefaultUser() {
  const email = 'cb.sc.u4aie23308@cb.students.amrita.edu';
  const name = 'kishore sachin j g';
  const result = await pool.query(
    `INSERT INTO users (email, name)
     VALUES ($1, $2)
     ON CONFLICT (email)
     DO UPDATE SET name = EXCLUDED.name
     RETURNING id, email, name`,
    [email, name],
  );
  return result.rows[0];
}

app.get('/api/health', async (req, res) => {
  try {
    await pool.query('SELECT 1');
    res.json({ success: true, message: 'ok' });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

app.get('/api/notifications', requireToken, async (req, res) => {
  const limit = Math.min(Number(req.query.limit || 10), 50);
  const page = Math.max(Number(req.query.page || 1), 1);
  const type = req.query.notification_type;
  const q = String(req.query.q || '').trim();
  const offset = (page - 1) * limit;
  const user = await getDefaultUser();

  const conditions = ['un.user_id = $1'];
  const values = [user.id];
  let idx = 2;

  if (type && type !== 'All') {
    conditions.push(`n.type = $${idx}`);
    values.push(String(type).toLowerCase());
    idx += 1;
  }

  if (q) {
    conditions.push(`(LOWER(n.title) LIKE $${idx} OR LOWER(n.message) LIKE $${idx})`);
    values.push(`%${q.toLowerCase()}%`);
    idx += 1;
  }

  const countQuery = `
    SELECT COUNT(*)::int AS total
    FROM notifications n
    JOIN user_notifications un ON n.id = un.notification_id
    WHERE ${conditions.join(' AND ')}
  `;

  const countResult = await pool.query(countQuery, values);
  const totalNotifications = countResult.rows[0].total;
  const totalPages = Math.max(1, Math.ceil(totalNotifications / limit));

  values.push(limit, offset);

  const query = `
    SELECT
      n.id,
      n.title,
      n.message,
      n.type,
      n.priority,
      n.created_at,
      un.is_read,
      un.read_at
    FROM notifications n
    JOIN user_notifications un ON n.id = un.notification_id
    WHERE ${conditions.join(' AND ')}
    ORDER BY n.created_at DESC
    LIMIT $${idx} OFFSET $${idx + 1}
  `;

  const result = await pool.query(query, values);
  res.json({
    success: true,
    data: {
      notifications: result.rows,
      pagination: {
        currentPage: page,
        limit,
        totalNotifications,
        totalPages,
      },
    },
  });
});

app.get('/api/notifications/stats', requireToken, async (req, res) => {
  const user = await getDefaultUser();
  const result = await pool.query(
    `SELECT
       COUNT(*)::int AS total,
       SUM(CASE WHEN un.is_read = FALSE THEN 1 ELSE 0 END)::int AS unread,
       SUM(CASE WHEN n.type = 'placement' THEN 1 ELSE 0 END)::int AS placement,
       SUM(CASE WHEN n.type = 'event' THEN 1 ELSE 0 END)::int AS event,
       SUM(CASE WHEN n.type = 'result' THEN 1 ELSE 0 END)::int AS result
     FROM notifications n
     JOIN user_notifications un ON n.id = un.notification_id
     WHERE un.user_id = $1`,
    [user.id],
  );

  res.json({ success: true, data: result.rows[0] });
});

app.get('/api/notifications/:id', requireToken, async (req, res) => {
  const user = await getDefaultUser();
  const result = await pool.query(
    `SELECT n.id, n.title, n.message, n.type, n.priority, n.created_at, un.is_read, un.read_at
     FROM notifications n
     JOIN user_notifications un ON n.id = un.notification_id
     WHERE un.user_id = $1 AND n.id = $2`,
    [user.id, req.params.id],
  );

  if (!result.rows.length) {
    return res.status(404).json({ success: false, error: 'Notification not found' });
  }

  res.json({ success: true, data: result.rows[0] });
});

app.patch('/api/notifications/:id/read', requireToken, async (req, res) => {
  const user = await getDefaultUser();
  const result = await pool.query(
    `UPDATE user_notifications
     SET is_read = TRUE, read_at = CURRENT_TIMESTAMP
     WHERE user_id = $1 AND notification_id = $2
     RETURNING id, user_id, notification_id, is_read, read_at`,
    [user.id, req.params.id],
  );

  if (!result.rows.length) {
    return res.status(404).json({ success: false, error: 'Notification not found' });
  }

  res.json({ success: true, data: result.rows[0] });
});

app.delete('/api/notifications/:id', requireToken, async (req, res) => {
  const user = await getDefaultUser();
  const result = await pool.query(
    `DELETE FROM user_notifications
     WHERE user_id = $1 AND notification_id = $2
     RETURNING id`,
    [user.id, req.params.id],
  );

  if (!result.rows.length) {
    return res.status(404).json({ success: false, error: 'Notification not found' });
  }

  res.status(204).send();
});

async function seedData() {
  const countResult = await pool.query('SELECT COUNT(*)::int AS count FROM notifications');
  if (countResult.rows[0].count > 0) return;

  const user = await getDefaultUser();
  const items = [
    ['Placement Drive - TCS', 'TCS is hiring for CSE', 'placement', 'high'],
    ['Result Published', 'Semester results are available', 'result', 'medium'],
    ['Campus Event', 'Tech fest registration is open', 'event', 'low'],
  ];

  for (const [title, message, type, priority] of items) {
    const inserted = await pool.query(
      `INSERT INTO notifications (title, message, type, priority)
       VALUES ($1, $2, $3, $4)
       RETURNING id`,
      [title, message, type, priority],
    );

    await pool.query(
      `INSERT INTO user_notifications (user_id, notification_id, is_read)
       VALUES ($1, $2, FALSE)
       ON CONFLICT (user_id, notification_id) DO NOTHING`,
      [user.id, inserted.rows[0].id],
    );
  }
}

async function start() {
  await initDb();
  await seedData();
  app.listen(port, () => {
    console.log(`Backend running on http://localhost:${port}`);
  });
}

start().catch((error) => {
  console.error(error);
  process.exit(1);
});
