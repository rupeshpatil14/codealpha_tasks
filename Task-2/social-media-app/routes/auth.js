const express = require('express');
const bcrypt = require('bcryptjs');
const { getDb } = require('../db/database');

const router = express.Router();
const AVATAR_COLORS = ['#2563eb', '#7c3aed', '#059669', '#db2777', '#d97706', '#0891b2', '#dc2626'];

router.post('/register', async (req, res) => {
  try {
    const db = getDb();
    const { username, email, password, display_name } = req.body;

    if (!username || !email || !password || !display_name) {
      return res.status(400).json({ error: 'All fields are required.' });
    }

    const cleanUsername = username.trim().toLowerCase();
    if (!/^[a-z0-9_]{3,24}$/.test(cleanUsername)) {
      return res.status(400).json({
        error: 'Username must be 3-24 characters (letters, numbers, underscores only).',
      });
    }
    if (password.length < 6) {
      return res.status(400).json({ error: 'Password must be at least 6 characters.' });
    }

    const existing = await db.get(
      'SELECT id FROM users WHERE username = ? OR email = ?',
      [cleanUsername, email.trim().toLowerCase()]
    );
    if (existing) {
      return res.status(409).json({ error: 'Username or email is already registered.' });
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const avatarColor = AVATAR_COLORS[Math.floor(Math.random() * AVATAR_COLORS.length)];

    const result = await db.run(
      `INSERT INTO users (username, email, password_hash, display_name, bio, avatar_color)
       VALUES (?, ?, ?, ?, '', ?)`,
      [cleanUsername, email.trim().toLowerCase(), passwordHash, display_name.trim(), avatarColor]
    );

    req.session.userId = result.lastID;

    const user = await db.get(
      'SELECT id, username, email, display_name, bio, avatar_color, created_at FROM users WHERE id = ?',
      [result.lastID]
    );
    return res.status(201).json({ user });
  } catch (err) {
    console.error('Register error:', err);
    return res.status(500).json({ error: 'Failed to register user.' });
  }
});

router.post('/login', async (req, res) => {
  try {
    const db = getDb();
    const { identifier, password } = req.body;

    if (!identifier || !password) {
      return res.status(400).json({ error: 'Username/email and password are required.' });
    }

    const cleanId = identifier.trim().toLowerCase();
    const user = await db.get(
      'SELECT * FROM users WHERE username = ? OR email = ?',
      [cleanId, cleanId]
    );
    if (!user) {
      return res.status(401).json({ error: 'Invalid credentials.' });
    }

    const valid = await bcrypt.compare(password, user.password_hash);
    if (!valid) {
      return res.status(401).json({ error: 'Invalid credentials.' });
    }

    req.session.userId = user.id;

    return res.json({
      user: {
        id: user.id,
        username: user.username,
        email: user.email,
        display_name: user.display_name,
        bio: user.bio,
        avatar_color: user.avatar_color,
        created_at: user.created_at,
      },
    });
  } catch (err) {
    console.error('Login error:', err);
    return res.status(500).json({ error: 'Failed to log in.' });
  }
});

router.post('/logout', (req, res) => {
  req.session.destroy((err) => {
    if (err) {
      return res.status(500).json({ error: 'Failed to log out.' });
    }
    res.clearCookie('connect.sid');
    return res.json({ message: 'Logged out successfully.' });
  });
});

router.get('/me', async (req, res) => {
  try {
    if (!req.session || !req.session.userId) {
      return res.json({ user: null });
    }
    const db = getDb();
    const user = await db.get(
      `SELECT u.id, u.username, u.email, u.display_name, u.bio, u.avatar_color, u.created_at,
              (SELECT COUNT(*) FROM followers WHERE following_id = u.id) AS follower_count,
              (SELECT COUNT(*) FROM followers WHERE follower_id = u.id) AS following_count,
              (SELECT COUNT(*) FROM posts WHERE user_id = u.id) AS post_count
       FROM users u WHERE u.id = ?`,
      [req.session.userId]
    );
    return res.json({ user: user || null });
  } catch (err) {
    console.error('Me error:', err);
    return res.status(500).json({ error: 'Failed to fetch current user.' });
  }
});

module.exports = router;
