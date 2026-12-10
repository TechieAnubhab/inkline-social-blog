# Inkline MERN Social Blog

A full-stack MERN social blogging application featuring JWT authentication, a Quora-style post feed, user profiles and follow graphs, real-time community chat via Socket.IO, and admin moderation tools.

## Features

- **Authentication & Roles**: Register or log in as a `user` or `admin` with `bcryptjs` password hashing and JWT tokens.
- **Post Feed & Search**: Create posts by topic, filter between **All posts** and **Following**, search by title, body, topic, or author, and like, comment, or delete posts.
- **Profiles & Follow Graph**: View public writer profiles, post counts, follower/following stats, and follow or unfollow writers.
- **Real-Time Community Chat**: Live room powered by Socket.IO with authenticated socket connections and persisted message history.
- **Admin Moderation**: Admins can delete any post and deactivate non-admin user profiles.

## Project Structure

```text
.
├── client/
│   └── src/
│       ├── index.css
│       └── main.jsx
├── server/
│   ├── middleware/
│   │   └── auth.js
│   ├── models/
│   │   ├── Message.js
│   │   ├── Post.js
│   │   └── User.js
│   ├── routes/
│   │   ├── auth.js
│   │   ├── chat.js
│   │   ├── posts.js
│   │   └── users.js
│   ├── index.js
│   └── seed.js
├── .env.example
├── index.html
├── package.json
├── styles.css
└── vite.config.js
```

## Prerequisites

- **Node.js** 18+ and **npm**
- **MongoDB** (local `mongod` instance or MongoDB Atlas connection string)

## Setup

1. Install dependencies:

   ```bash
   npm install
   ```

2. Configure environment variables:

   ```bash
   copy .env.example .env
   ```

   Update `.env` if needed:

   ```env
   PORT=5000
   CLIENT_URL=http://127.0.0.1:5173
   MONGO_URI=mongodb://127.0.0.1:27017/inkline_blog
   JWT_SECRET=change_this_secret_before_deploying
   ```

3. Seed demo data:

   ```bash
   npm run seed
   ```

   Demo accounts:

   ```text
   Admin: admin@inkline.test / admin123
   User:  mira@inkline.test / user123
   User:  dev@inkline.test / user123
   ```

4. Run in development mode (Express API + Vite dev server):

   ```bash
   npm run dev
   ```

   - Frontend: `http://127.0.0.1:5173`
   - Backend API: `http://127.0.0.1:5000`

## Production Build

```bash
npm run build
npm start
```
