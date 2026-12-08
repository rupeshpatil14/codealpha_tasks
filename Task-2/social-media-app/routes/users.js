const express = require('express');
const { getDb } = require('../db/database');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();

// List users (with optional search query ?q=)
router.get('/', async (req, res) => {
  try {
    const db = getDb();
    const currentUserId = req.session?.userId || 0;
    const q = (req.query.q || '').trim();

    let sql = `
      SELECT u.id, u.username, u.display_name, u.bio, u.avatar_color, u.created_at,
             (SELECT COUNT(*) FROM followers WHERE following_id = u.id) AS follower_count,
             (SELECT COUNT(*) FROM followers WHERE follower_id = u.id) AS following_count,
             (SELECT COUNT(*) FROM posts WHERE user_id = u.id) AS post_count,
             EXISTS(
               SELECT 1 FROM followers WHERE follower_id = ? AND following_id = u.id
             ) AS is_following
      FROM users u
    `;
    const params = [currentUserId];

    if (q) {
      sql += ' WHERE u.username LIKE ? OR u.display_name LIKE ?';
      params.push(`%${q}%`, `%${q}%`);
    }

    sql += ' ORDER BY follower_count DESC, u.created_at DESC LIMIT 30';
    const users = await db.all(sql, params);
    return res.json({ users: users.map((u) => ({ ...u, is_following: Boolean(u.is_following) })) });
  } catch (err) {
    console.error('List users error:', err);
    return res.status(500).json({ error: 'Failed to fetch users.' });
  }
});

// Update logged-in user's profile
router.put('/me', requireAuth, async (req, res) => {
  try {
    const db = getDb();
    const { display_name, bio, avatar_color } = req.body;

    if (!display_name || !display_name.trim()) {
      return res.status(400).json({ error: 'Display name is required.' });
    }
    const cleanBio = (bio || '').trim().slice(0, 200);
    const cleanColor = /^#[0-9a-fA-F]{6}$/.test(avatar_color || '') ? avatar_color : '#2563eb';

    await db.run(
      'UPDATE users SET display_name = ?, bio = ?, avatar_color = ? WHERE id = ?',
      [display_name.trim().slice(0, 60), cleanBio, cleanColor, req.session.userId]
    );

    const updated = await db.get(
      `SELECT u.id, u.username, u.email, u.display_name, u.bio, u.avatar_color, u.created_at,
              (SELECT COUNT(*) FROM followers WHERE following_id = u.id) AS follower_count,
              (SELECT COUNT(*) FROM followers WHERE follower_id = u.id) AS following_count,
              (SELECT COUNT(*) FROM posts WHERE user_id = u.id) AS post_count
       FROM users u WHERE u.id = ?`,
      [req.session.userId]
    );
    return res.json({ user: updated });
  } catch (err) {
    console.error('Update profile error:', err);
    return res.status(500).json({ error: 'Failed to update profile.' });
  }
});

// Get single user profile by username + their posts
router.get('/:username', async (req, res) => {
  try {
    const db = getDb();
    const currentUserId = req.session?.userId || 0;
    const username = req.params.username.trim().toLowerCase();

    const user = await db.get(
      `SELECT u.id, u.username, u.display_name, u.bio, u.avatar_color, u.created_at,
              (SELECT COUNT(*) FROM followers WHERE following_id = u.id) AS follower_count,
              (SELECT COUNT(*) FROM followers WHERE follower_id = u.id) AS following_count,
              (SELECT COUNT(*) FROM posts WHERE user_id = u.id) AS post_count,
              EXISTS(
                SELECT 1 FROM followers WHERE follower_id = ? AND following_id = u.id
              ) AS is_following
       FROM users u WHERE u.username = ?`,
      [currentUserId, username]
    );

    if (!user) {
      return res.status(404).json({ error: 'User not found.' });
    }

    const posts = await db.all(
      `SELECT p.id, p.user_id, p.content, p.image_url, p.created_at,
              u.username, u.display_name, u.avatar_color,
              (SELECT COUNT(*) FROM likes WHERE post_id = p.id) AS like_count,
              (SELECT COUNT(*) FROM comments WHERE post_id = p.id) AS comment_count,
              EXISTS(
                SELECT 1 FROM likes WHERE user_id = ? AND post_id = p.id
              ) AS liked_by_me
       FROM posts p
       JOIN users u ON u.id = p.user_id
       WHERE p.user_id = ?
       ORDER BY p.created_at DESC, p.id DESC`,
      [currentUserId, user.id]
    );

    return res.json({
      user: { ...user, is_following: Boolean(user.is_following) },
      posts: posts.map((p) => ({ ...p, liked_by_me: Boolean(p.liked_by_me) })),
    });
  } catch (err) {
    console.error('Get profile error:', err);
    return res.status(500).json({ error: 'Failed to fetch user profile.' });
  }
});

// Toggle follow/unfollow a user by ID
router.post('/:id/follow', requireAuth, async (req, res) => {
  try {
    const db = getDb();
    const targetId = Number(req.params.id);
    const followerId = req.session.userId;

    if (!Number.isInteger(targetId)) {
      return res.status(400).json({ error: 'Invalid user ID.' });
    }
    if (targetId === followerId) {
      return res.status(400).json({ error: 'You cannot follow yourself.' });
    }

    const target = await db.get('SELECT id FROM users WHERE id = ?', [targetId]);
    if (!target) {
      return res.status(404).json({ error: 'User not found.' });
    }

    const existing = await db.get(
      'SELECT id FROM followers WHERE follower_id = ? AND following_id = ?',
      [followerId, targetId]
    );

    let following;
    if (existing) {
      await db.run('DELETE FROM followers WHERE id = ?', [existing.id]);
      following = false;
    } else {
      await db.run(
        'INSERT INTO followers (follower_id, following_id) VALUES (?, ?)',
        [followerId, targetId]
      );
      following = true;
    }

    const stats = await db.get(
      'SELECT COUNT(*) AS follower_count FROM followers WHERE following_id = ?',
      [targetId]
    );

    return res.json({ following, follower_count: stats.follower_count });
  } catch (err) {
    console.error('Follow toggle error:', err);
    return res.status(500).json({ error: 'Failed to update follow status.' });
  }
});

// Get followers or following list for a user
router.get('/:id/connections', async (req, res) => {
  try {
    const db = getDb();
    const targetId = Number(req.params.id);
    const type = req.query.type === 'following' ? 'following' : 'followers';
    const currentUserId = req.session?.userId || 0;

    const sql =
      type === 'followers'
        ? `SELECT u.id, u.username, u.display_name, u.bio, u.avatar_color,
                  EXISTS(SELECT 1 FROM followers WHERE follower_id = ? AND following_id = u.id) AS is_following
           FROM followers f
           JOIN users u ON u.id = f.follower_id
           WHERE f.following_id = ?
           ORDER BY f.created_at DESC`
        : `SELECT u.id, u.username, u.display_name, u.bio, u.avatar_color,
                  EXISTS(SELECT 1 FROM followers WHERE follower_id = ? AND following_id = u.id) AS is_following
           FROM followers f
           JOIN users u ON u.id = f.following_id
           WHERE f.follower_id = ?
           ORDER BY f.created_at DESC`;

    const rows = await db.all(sql, [currentUserId, targetId]);
    return res.json({
      type,
      users: rows.map((u) => ({ ...u, is_following: Boolean(u.is_following) })),
    });
  } catch (err) {
    console.error('Connections error:', err);
    return res.status(500).json({ error: 'Failed to fetch connections.' });
  }
});

module.exports = router;
