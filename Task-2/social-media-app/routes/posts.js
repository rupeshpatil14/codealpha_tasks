const express = require('express');
const { getDb } = require('../db/database');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();

// Get posts feed (?feed=all or ?feed=following)
router.get('/', async (req, res) => {
  try {
    const db = getDb();
    const currentUserId = req.session?.userId || 0;
    const feed = req.query.feed === 'following' ? 'following' : 'all';

    let sql = `
      SELECT p.id, p.user_id, p.content, p.image_url, p.created_at,
             u.username, u.display_name, u.avatar_color,
             (SELECT COUNT(*) FROM likes WHERE post_id = p.id) AS like_count,
             (SELECT COUNT(*) FROM comments WHERE post_id = p.id) AS comment_count,
             EXISTS(
               SELECT 1 FROM likes WHERE user_id = ? AND post_id = p.id
             ) AS liked_by_me
      FROM posts p
      JOIN users u ON u.id = p.user_id
    `;
    const params = [currentUserId];

    if (feed === 'following') {
      if (!currentUserId) {
        return res.json({ posts: [] });
      }
      sql += `
        WHERE p.user_id = ?
           OR p.user_id IN (SELECT following_id FROM followers WHERE follower_id = ?)
      `;
      params.push(currentUserId, currentUserId);
    }

    sql += ' ORDER BY p.created_at DESC, p.id DESC LIMIT 50';

    const posts = await db.all(sql, params);
    return res.json({
      posts: posts.map((p) => ({ ...p, liked_by_me: Boolean(p.liked_by_me) })),
    });
  } catch (err) {
    console.error('Get posts error:', err);
    return res.status(500).json({ error: 'Failed to load posts.' });
  }
});

// Create a new post
router.post('/', requireAuth, async (req, res) => {
  try {
    const db = getDb();
    const content = (req.body.content || '').trim();
    const imageUrl = (req.body.image_url || '').trim();

    if (!content) {
      return res.status(400).json({ error: 'Post content cannot be empty.' });
    }
    if (content.length > 500) {
      return res.status(400).json({ error: 'Post cannot exceed 500 characters.' });
    }
    if (imageUrl && !/^https?:\/\/.+/i.test(imageUrl)) {
      return res.status(400).json({ error: 'Image URL must start with http:// or https://.' });
    }

    const result = await db.run(
      'INSERT INTO posts (user_id, content, image_url) VALUES (?, ?, ?)',
      [req.session.userId, content, imageUrl]
    );

    const post = await db.get(
      `SELECT p.id, p.user_id, p.content, p.image_url, p.created_at,
              u.username, u.display_name, u.avatar_color,
              0 AS like_count, 0 AS comment_count
       FROM posts p
       JOIN users u ON u.id = p.user_id
       WHERE p.id = ?`,
      [result.lastID]
    );

    return res.status(201).json({ post: { ...post, liked_by_me: false } });
  } catch (err) {
    console.error('Create post error:', err);
    return res.status(500).json({ error: 'Failed to create post.' });
  }
});

// Delete own post
router.delete('/:id', requireAuth, async (req, res) => {
  try {
    const db = getDb();
    const postId = Number(req.params.id);
    const post = await db.get('SELECT user_id FROM posts WHERE id = ?', [postId]);

    if (!post) {
      return res.status(404).json({ error: 'Post not found.' });
    }
    if (post.user_id !== req.session.userId) {
      return res.status(403).json({ error: 'You can only delete your own posts.' });
    }

    await db.run('DELETE FROM posts WHERE id = ?', [postId]);
    return res.json({ message: 'Post deleted.' });
  } catch (err) {
    console.error('Delete post error:', err);
    return res.status(500).json({ error: 'Failed to delete post.' });
  }
});

// Toggle like on a post
router.post('/:id/like', requireAuth, async (req, res) => {
  try {
    const db = getDb();
    const postId = Number(req.params.id);
    const userId = req.session.userId;

    const post = await db.get('SELECT id FROM posts WHERE id = ?', [postId]);
    if (!post) {
      return res.status(404).json({ error: 'Post not found.' });
    }

    const existing = await db.get(
      'SELECT id FROM likes WHERE user_id = ? AND post_id = ?',
      [userId, postId]
    );

    let liked;
    if (existing) {
      await db.run('DELETE FROM likes WHERE id = ?', [existing.id]);
      liked = false;
    } else {
      await db.run('INSERT INTO likes (user_id, post_id) VALUES (?, ?)', [userId, postId]);
      liked = true;
    }

    const stats = await db.get('SELECT COUNT(*) AS like_count FROM likes WHERE post_id = ?', [postId]);
    return res.json({ liked, like_count: stats.like_count });
  } catch (err) {
    console.error('Like toggle error:', err);
    return res.status(500).json({ error: 'Failed to toggle like.' });
  }
});

// Get comments for a post
router.get('/:id/comments', async (req, res) => {
  try {
    const db = getDb();
    const postId = Number(req.params.id);
    const comments = await db.all(
      `SELECT c.id, c.post_id, c.user_id, c.content, c.created_at,
              u.username, u.display_name, u.avatar_color
       FROM comments c
       JOIN users u ON u.id = c.user_id
       WHERE c.post_id = ?
       ORDER BY c.created_at ASC, c.id ASC`,
      [postId]
    );
    return res.json({ comments });
  } catch (err) {
    console.error('Get comments error:', err);
    return res.status(500).json({ error: 'Failed to load comments.' });
  }
});

// Add a comment to a post
router.post('/:id/comments', requireAuth, async (req, res) => {
  try {
    const db = getDb();
    const postId = Number(req.params.id);
    const content = (req.body.content || '').trim();

    if (!content) {
      return res.status(400).json({ error: 'Comment cannot be empty.' });
    }
    if (content.length > 300) {
      return res.status(400).json({ error: 'Comment cannot exceed 300 characters.' });
    }

    const post = await db.get('SELECT id FROM posts WHERE id = ?', [postId]);
    if (!post) {
      return res.status(404).json({ error: 'Post not found.' });
    }

    const result = await db.run(
      'INSERT INTO comments (post_id, user_id, content) VALUES (?, ?, ?)',
      [postId, req.session.userId, content]
    );

    const comment = await db.get(
      `SELECT c.id, c.post_id, c.user_id, c.content, c.created_at,
              u.username, u.display_name, u.avatar_color
       FROM comments c
       JOIN users u ON u.id = c.user_id
       WHERE c.id = ?`,
      [result.lastID]
    );

    return res.status(201).json({ comment });
  } catch (err) {
    console.error('Add comment error:', err);
    return res.status(500).json({ error: 'Failed to add comment.' });
  }
});

// Delete own comment
router.delete('/comments/:commentId', requireAuth, async (req, res) => {
  try {
    const db = getDb();
    const commentId = Number(req.params.commentId);
    const comment = await db.get('SELECT user_id FROM comments WHERE id = ?', [commentId]);

    if (!comment) {
      return res.status(404).json({ error: 'Comment not found.' });
    }
    if (comment.user_id !== req.session.userId) {
      return res.status(403).json({ error: 'You can only delete your own comments.' });
    }

    await db.run('DELETE FROM comments WHERE id = ?', [commentId]);
    return res.json({ message: 'Comment deleted.' });
  } catch (err) {
    console.error('Delete comment error:', err);
    return res.status(500).json({ error: 'Failed to delete comment.' });
  }
});

module.exports = router;
