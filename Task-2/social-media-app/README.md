# Pulse — Mini Social Media Platform

A full-stack mini social media web application built with **HTML, CSS, Vanilla JavaScript**, **Express.js**, and **SQLite**.

## Features

- **User Authentication & Profiles**: Sign up, log in, log out (with `bcryptjs` password hashing and `express-session`), view user profiles, edit display name/bio/avatar color, and search users.
- **Posts & Comments**: Publish text posts (with optional image URL), switch between **Explore** and **Following** feeds, delete your own posts, and add/delete comments inline.
- **Like & Follow System**: Toggle likes on posts with live counts, follow/unfollow other users (preventing self-follow), and inspect followers/following lists.
- **Relational Database (SQLite)**: Normalized tables for `users`, `posts`, `comments`, `likes`, and `followers` with foreign keys (`ON DELETE CASCADE`), unique constraints, and indexes.

## Project Structure

```
social-media-app/
├── package.json
├── server.js            # Express app setup, session config, static serving
├── db/
│   ├── schema.sql       # SQLite tables & indexes (users, posts, comments, likes, followers)
│   ├── database.js      # Async SQLite connection & schema initializer
│   └── seed.js          # Sample data seeder
├── middleware/
│   └── auth.js          # Session authentication middleware
├── routes/
│   ├── auth.js          # /api/auth (register, login, logout, me)
│   ├── users.js         # /api/users (search, profile, edit, follow, connections)
│   └── posts.js         # /api/posts (feed, create, delete, like, comments)
└── public/
    ├── index.html       # Frontend markup
    ├── styles.css       # Responsive 3-column UI styles
    └── app.js           # Client-side state & REST API integration
```

## Quick Start

1. **Install dependencies** (requires Node.js 18+):
   ```bash
   npm install
   ```
2. **Seed sample data** (optional — creates 4 users, 5 posts, comments, likes, and follows):
   ```bash
   npm run seed
   ```
   Demo login: username `aarav` | password `password123`
3. **Start the server**:
   ```bash
   npm start
   ```
4. Open **http://localhost:3000** in your browser.

## REST API Endpoints

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `POST` | `/api/auth/register` | Create a new user account |
| `POST` | `/api/auth/login` | Log in with username/email and password |
| `POST` | `/api/auth/logout` | Destroy current session |
| `GET` | `/api/auth/me` | Get currently authenticated user |
| `GET` | `/api/users?q=` | List or search users |
| `GET` | `/api/users/:username` | Get user profile, stats, and posts |
| `PUT` | `/api/users/me` | Update own display name, bio, and avatar color |
| `POST` | `/api/users/:id/follow` | Follow or unfollow a user |
| `GET` | `/api/users/:id/connections?type=followers\|following` | List followers or following |
| `GET` | `/api/posts?feed=all\|following` | Fetch Explore or Following feed |
| `POST` | `/api/posts` | Create a new post |
| `DELETE` | `/api/posts/:id` | Delete own post |
| `POST` | `/api/posts/:id/like` | Toggle like on a post |
| `GET` | `/api/posts/:id/comments` | List comments for a post |
| `POST` | `/api/posts/:id/comments` | Add a comment to a post |
| `DELETE` | `/api/posts/comments/:commentId` | Delete own comment |
