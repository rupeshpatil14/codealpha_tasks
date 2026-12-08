const bcrypt = require('bcryptjs');
const { initDb } = require('./database');

async function seed() {
  const db = await initDb();

  const existing = await db.get('SELECT COUNT(*) AS count FROM users');
  if (existing.count > 0) {
    console.log('Database already seeded. Delete db/social.db first to re-seed.');
    process.exit(0);
  }

  const passwordHash = await bcrypt.hash('password123', 10);

  const sampleUsers = [
    ['aarav', 'aarav@example.com', 'Aarav Sharma', 'Full-stack developer, coffee enthusiast, and weekend hiker.', '#2563eb'],
    ['maya', 'maya@example.com', 'Maya Lin', 'UI/UX designer crafting clean interfaces and design systems.', '#7c3aed'],
    ['rohan', 'rohan@example.com', 'Rohan Kulkarni', 'CS student exploring distributed systems, cloud, and chess.', '#059669'],
    ['sofia', 'sofia@example.com', 'Sofia Patel', 'Photography lover & indie web builder.', '#db2777'],
  ];

  const userIds = {};
  for (const [username, email, displayName, bio, color] of sampleUsers) {
    const res = await db.run(
      `INSERT INTO users (username, email, password_hash, display_name, bio, avatar_color)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [username, email, passwordHash, displayName, bio, color]
    );
    userIds[username] = res.lastID;
  }

  const samplePosts = [
    ['aarav', 'Just shipped my first Express + SQLite social app! Clean REST APIs and zero heavy build steps feel refreshing.'],
    ['maya', 'Design tip of the day: generous whitespace and clear typographic hierarchy beat flashy gradients every single time.'],
    ['rohan', 'Solved a tricky endgame puzzle today and wrapped up my distributed systems notes. Productive evening!'],
    ['sofia', 'Golden hour walk around the park. Sometimes stepping away from the screen is the best debugger.'],
    ['aarav', 'What is everyone building this weekend? Drop your side projects in the comments!'],
  ];

  const postIds = [];
  for (const [username, content] of samplePosts) {
    const res = await db.run(
      'INSERT INTO posts (user_id, content) VALUES (?, ?)',
      [userIds[username], content]
    );
    postIds.push(res.lastID);
  }

  // Sample comments
  await db.run('INSERT INTO comments (post_id, user_id, content) VALUES (?, ?, ?)', [
    postIds[0], userIds.maya, 'Congrats! The UI looks super crisp.',
  ]);
  await db.run('INSERT INTO comments (post_id, user_id, content) VALUES (?, ?, ?)', [
    postIds[0], userIds.rohan, 'SQLite is honestly underrated for fast prototypes.',
  ]);
  await db.run('INSERT INTO comments (post_id, user_id, content) VALUES (?, ?, ?)', [
    postIds[1], userIds.sofia, '100% agree—contrast and spacing do all the heavy lifting.',
  ]);
  await db.run('INSERT INTO comments (post_id, user_id, content) VALUES (?, ?, ?)', [
    postIds[4], userIds.rohan, 'Working on a mini social media platform with Express and vanilla JS!',
  ]);

  // Sample likes
  const likes = [
    [userIds.maya, postIds[0]],
    [userIds.rohan, postIds[0]],
    [userIds.sofia, postIds[0]],
    [userIds.aarav, postIds[1]],
    [userIds.sofia, postIds[1]],
    [userIds.aarav, postIds[2]],
    [userIds.maya, postIds[3]],
  ];
  for (const [uid, pid] of likes) {
    await db.run('INSERT OR IGNORE INTO likes (user_id, post_id) VALUES (?, ?)', [uid, pid]);
  }

  // Sample followers
  const follows = [
    [userIds.aarav, userIds.maya],
    [userIds.aarav, userIds.rohan],
    [userIds.maya, userIds.aarav],
    [userIds.maya, userIds.sofia],
    [userIds.rohan, userIds.aarav],
    [userIds.sofia, userIds.maya],
  ];
  for (const [followerId, followingId] of follows) {
    await db.run(
      'INSERT OR IGNORE INTO followers (follower_id, following_id) VALUES (?, ?)',
      [followerId, followingId]
    );
  }

  console.log('Seeded database with 4 users, 5 posts, 4 comments, 7 likes, and 6 follows.');
  console.log('Demo login -> username: aarav | password: password123');
  process.exit(0);
}

seed().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
