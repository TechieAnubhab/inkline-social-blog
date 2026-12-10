import React, { useCallback, useEffect, useMemo, useState } from "react";
import { createRoot } from "react-dom/client";
import { io } from "socket.io-client";
import "./index.css";

const API_URL = import.meta.env.VITE_API_URL || "http://127.0.0.1:5000";
const topics = ["Technology", "Career", "Design", "Writing", "Community"];

function initials(name = "") {
  return name
    .split(" ")
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
}

function timeAgo(stamp) {
  const minutes = Math.max(1, Math.round((Date.now() - new Date(stamp).getTime()) / 60000));
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.round(hours / 24)}d ago`;
}

function readStoredUser() {
  try {
    return JSON.parse(localStorage.getItem("inkline_user") || "null");
  } catch {
    localStorage.removeItem("inkline_user");
    return null;
  }
}

function App() {
  const [token, setToken] = useState(localStorage.getItem("inkline_token") || "");
  const [user, setUser] = useState(readStoredUser);
  const [view, setView] = useState({ name: "home", profileId: null });
  const [query, setQuery] = useState("");
  const [feed, setFeed] = useState("all");
  const [posts, setPosts] = useState([]);
  const [people, setPeople] = useState([]);
  const [messages, setMessages] = useState([]);
  const [profile, setProfile] = useState(null);
  const [error, setError] = useState("");

  const api = useCallback(
    async (path, options = {}) => {
      const response = await fetch(`${API_URL}${path}`, {
        ...options,
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          ...(options.headers || {}),
        },
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.message || "Request failed");
      return data;
    },
    [token]
  );

  const setSession = (nextToken, nextUser) => {
    setToken(nextToken);
    setUser(nextUser);
    localStorage.setItem("inkline_token", nextToken);
    localStorage.setItem("inkline_user", JSON.stringify(nextUser));
  };

  const logout = () => {
    localStorage.removeItem("inkline_token");
    localStorage.removeItem("inkline_user");
    setToken("");
    setUser(null);
    setProfile(null);
    setPosts([]);
    setPeople([]);
    setMessages([]);
    setError("");
    setView({ name: "home", profileId: null });
  };

  const loadPosts = useCallback(async () => {
    if (!token) return;
    const params = new URLSearchParams({ q: query, feed });
    if (view.name === "profile" && view.profileId) params.set("author", view.profileId);
    setPosts(await api(`/api/posts?${params}`));
  }, [api, feed, query, token, view.name, view.profileId]);

  const loadPeople = useCallback(async () => {
    if (!token) return;
    setPeople(await api(`/api/users?q=${encodeURIComponent(query)}`));
  }, [api, query, token]);

  const loadProfile = useCallback(async () => {
    if (!token || view.name !== "profile" || !view.profileId) {
      setProfile(null);
      return;
    }
    setProfile(await api(`/api/users/${view.profileId}`));
  }, [api, token, view.name, view.profileId]);

  useEffect(() => {
    setProfile(null);
  }, [view.name, view.profileId]);

  const loadChat = useCallback(async () => {
    if (!token) return;
    setMessages(await api("/api/chat"));
  }, [api, token]);

  useEffect(() => {
    if (!token) return;
    api("/api/auth/me")
      .then(({ user: me }) => setSession(token, me))
      .catch(() => logout());
  }, []);

  useEffect(() => {
    loadPosts().catch((err) => setError(err.message));
    loadPeople().catch((err) => setError(err.message));
    loadProfile().catch((err) => setError(err.message));
  }, [loadPeople, loadPosts, loadProfile]);

  useEffect(() => {
    loadChat().catch((err) => setError(err.message));
  }, [loadChat]);

  const socket = useMemo(() => {
    if (!token) return null;
    return io(API_URL, { auth: { token } });
  }, [token]);

  useEffect(() => {
    if (!socket) return undefined;
    socket.on("chat:new", (message) => setMessages((items) => [...items.slice(-49), message]));
    return () => socket.disconnect();
  }, [socket]);

  if (!user || !token) {
    return <AuthScreen onSession={setSession} />;
  }

  const refreshAll = () => {
    setError("");
    loadPosts().catch((err) => setError(err.message));
    loadPeople().catch((err) => setError(err.message));
    loadProfile().catch((err) => setError(err.message));
  };

  const updateMe = (nextUser) => {
    setUser(nextUser);
    localStorage.setItem("inkline_user", JSON.stringify(nextUser));
  };

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand-mark"><span>In</span> Inkline</div>
        <label className="search" aria-label="Search posts and people">
          <span>⌕</span>
          <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search posts, topics, people" />
        </label>
        <div className="top-actions">
          <button className="secondary" onClick={() => setView({ name: "home", profileId: null })}>+ Post</button>
          <button className="avatar" style={{ "--avatar": user.color }} onClick={() => setView({ name: "profile", profileId: user._id })}>{initials(user.name)}</button>
          <button className="ghost" onClick={logout}>Logout</button>
        </div>
      </header>
      {error ? <div className="banner" onClick={() => setError("")}>{error}</div> : null}
      <main className="layout">
        <nav className="rail" aria-label="Primary">
          <NavButton active={view.name === "home"} icon="⌂" label="Home" onClick={() => setView({ name: "home", profileId: null })} />
          <NavButton active={view.name === "profile" && view.profileId === user._id} icon="◉" label="My Profile" onClick={() => setView({ name: "profile", profileId: user._id })} />
          <NavButton active={view.name === "people"} icon="◎" label="People" onClick={() => setView({ name: "people", profileId: null })} />
          {user.role === "admin" ? <NavButton active={view.name === "admin"} icon="⚑" label="Admin" onClick={() => setView({ name: "admin", profileId: null })} /> : null}
        </nav>
        <section className="feed">
          {view.name === "people" ? (
            <PeopleView api={api} user={user} people={people} updateMe={updateMe} openProfile={(id) => setView({ name: "profile", profileId: id })} onError={setError} />
          ) : view.name === "admin" && user.role === "admin" ? (
            <AdminView api={api} user={user} people={people} posts={posts} refresh={refreshAll} openProfile={(id) => setView({ name: "profile", profileId: id })} onError={setError} />
          ) : view.name === "profile" ? (
            <ProfileView api={api} user={user} profile={profile} posts={posts} refresh={refreshAll} updateMe={updateMe} openProfile={(id) => setView({ name: "profile", profileId: id })} onError={setError} />
          ) : (
            <HomeView api={api} user={user} posts={posts} feed={feed} setFeed={setFeed} refresh={refreshAll} openProfile={(id) => setView({ name: "profile", profileId: id })} onError={setError} />
          )}
        </section>
        <aside className="side-panel">
          <ChatPanel user={user} messages={messages} socket={socket} onError={setError} />
          <section className="content-card">
            <h3>Suggested writers</h3>
            <div className="people-list">
              {people.filter((person) => person._id !== user._id).slice(0, 4).map((person) => (
                <PersonRow key={person._id} api={api} user={user} person={person} updateMe={updateMe} openProfile={(id) => setView({ name: "profile", profileId: id })} onError={setError} />
              ))}
            </div>
          </section>
        </aside>
      </main>
    </div>
  );
}

function AuthScreen({ onSession }) {
  const [mode, setMode] = useState("login");
  const [role, setRole] = useState("user");
  const [form, setForm] = useState({ name: "", email: "", password: "" });
  const [message, setMessage] = useState("");

  const submit = async (event) => {
    event.preventDefault();
    setMessage("");
    try {
      const response = await fetch(`${API_URL}/api/auth/${mode}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...form, role }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.message || "Authentication failed");
      onSession(data.token, data.user);
    } catch (error) {
      setMessage(error.message || "Authentication failed");
    }
  };

  const demo = (type) => {
    setRole(type === "admin" ? "admin" : "user");
    setForm({ name: "", email: type === "admin" ? "admin@inkline.test" : "mira@inkline.test", password: type === "admin" ? "admin123" : "user123" });
  };

  return (
    <main className="auth-shell">
      <section className="auth-brand">
        <div className="brand-mark"><span>In</span> Inkline</div>
        <div className="auth-copy">
          <h1>Ask better. Write clearer.</h1>
          <p>A MERN social blogging space with profiles, follows, posts, comments, live chat, and admin controls.</p>
        </div>
        <p>Seed demo admin: admin@inkline.test / admin123</p>
      </section>
      <section className="auth-panel-wrap">
        <form className="auth-panel" onSubmit={submit}>
          <h2>{mode === "login" ? "Log in" : "Create account"}</h2>
          <p className="muted">Choose a role, then enter your details.</p>
          <div className="tabs">
            <button type="button" className={mode === "login" ? "active" : ""} onClick={() => { setMode("login"); setMessage(""); }}>Login</button>
            <button type="button" className={mode === "register" ? "active" : ""} onClick={() => { setMode("register"); setMessage(""); }}>Register</button>
          </div>
          <div className="role-switch">
            <button type="button" className={role === "user" ? "active" : ""} onClick={() => setRole("user")}>User</button>
            <button type="button" className={role === "admin" ? "active" : ""} onClick={() => setRole("admin")}>Admin</button>
          </div>
          {mode === "register" ? <Field label="Full name" value={form.name} onChange={(name) => setForm({ ...form, name })} placeholder="Nikhil Yadav" /> : null}
          <Field label="Email" type="email" value={form.email} onChange={(email) => setForm({ ...form, email })} placeholder="you@example.com" />
          <Field label="Password" type="password" value={form.password} onChange={(password) => setForm({ ...form, password })} placeholder="At least 6 characters" />
          <div className="auth-actions"><button className="primary">Continue</button></div>
          <div className="demo-logins">
            <button type="button" className="secondary" onClick={() => demo("admin")}>Use admin</button>
            <button type="button" className="secondary" onClick={() => demo("user")}>Use user</button>
          </div>
          <div className="message">{message}</div>
        </form>
      </section>
    </main>
  );
}

function Field({ label, value, onChange, type = "text", placeholder }) {
  return (
    <div className="field">
      <label>{label}</label>
      <input type={type} value={value} onChange={(event) => onChange(event.target.value)} placeholder={placeholder} required />
    </div>
  );
}

function NavButton({ active, icon, label, onClick }) {
  return <button className={`nav-item ${active ? "active" : ""}`} onClick={onClick}><span>{icon}</span><span className="nav-label">{label}</span></button>;
}

function HomeView({ api, user, posts, feed, setFeed, refresh, openProfile, onError }) {
  const [draft, setDraft] = useState({ title: "", body: "", topic: topics[0] });
  const publish = async (event) => {
    event.preventDefault();
    try {
      onError("");
      await api("/api/posts", { method: "POST", body: JSON.stringify(draft) });
      setDraft({ title: "", body: "", topic: topics[0] });
      refresh();
    } catch (err) {
      onError(err.message);
    }
  };
  return (
    <>
      <section className="composer">
        <div className="composer-top"><div className="avatar" style={{ "--avatar": user.color }}>{initials(user.name)}</div><strong>Share a question, answer, or field note</strong></div>
        <form onSubmit={publish}>
          <div className="field"><label>Title</label><input value={draft.title} onChange={(event) => setDraft({ ...draft, title: event.target.value })} placeholder="What should people learn from this?" required /></div>
          <textarea value={draft.body} onChange={(event) => setDraft({ ...draft, body: event.target.value })} placeholder="Write the useful version. Add context, examples, or a thoughtful question." required />
          <div className="composer-tools">
            <select value={draft.topic} onChange={(event) => setDraft({ ...draft, topic: event.target.value })}>{topics.map((topic) => <option key={topic}>{topic}</option>)}</select>
            <button className="primary">Publish</button>
          </div>
        </form>
      </section>
      <div className="feed-tabs">
        <button className={feed === "all" ? "active" : ""} onClick={() => setFeed("all")}>All posts</button>
        <button className={feed === "following" ? "active" : ""} onClick={() => setFeed("following")}>Following</button>
      </div>
      <PostList api={api} user={user} posts={posts} refresh={refresh} openProfile={openProfile} onError={onError} />
    </>
  );
}

function PostList(props) {
  if (!props.posts.length) return <div className="content-card empty">No posts match this view yet.</div>;
  return props.posts.map((post) => <PostCard key={post._id} {...props} post={post} />);
}

function PostCard({ api, user, post, refresh, openProfile, onError }) {
  const [comment, setComment] = useState("");
  const authorId = post.author?._id;
  const liked = post.likes.some((id) => String(id) === user._id);
  const canDelete = user.role === "admin" || authorId === user._id;
  const like = async () => {
    try {
      onError("");
      await api(`/api/posts/${post._id}/like`, { method: "POST" });
      refresh();
    } catch (err) {
      onError(err.message);
    }
  };
  const reply = async (event) => {
    event.preventDefault();
    try {
      onError("");
      await api(`/api/posts/${post._id}/comments`, { method: "POST", body: JSON.stringify({ body: comment }) });
      setComment("");
      refresh();
    } catch (err) {
      onError(err.message);
    }
  };
  const remove = async () => {
    try {
      onError("");
      await api(`/api/posts/${post._id}`, { method: "DELETE" });
      refresh();
    } catch (err) {
      onError(err.message);
    }
  };
  return (
    <article className="post">
      <div className="post-author">
        <div className="author-left">
          <button className="avatar" style={{ "--avatar": post.author?.color }} disabled={!authorId} onClick={() => authorId && openProfile(authorId)}>{initials(post.author?.name || "Deleted user")}</button>
          <div><button className="linkish" disabled={!authorId} onClick={() => authorId && openProfile(authorId)}>{post.author?.name || "Deleted user"}</button><div className="muted">{post.author?.role === "admin" ? "Admin" : "Writer"} · {timeAgo(post.createdAt)}</div></div>
        </div>
        <span className="topic">{post.topic}</span>
      </div>
      <h3>{post.title}</h3>
      <p>{post.body}</p>
      <div className="post-actions">
        <button className="secondary" onClick={like}>{liked ? "Liked" : "Like"} · {post.likes.length}</button>
        {authorId ? <button className="secondary" onClick={() => openProfile(authorId)}>Visit profile</button> : null}
        {canDelete ? <button className="danger" onClick={remove}>Delete post</button> : null}
      </div>
      <div className="comments">
        {post.comments.map((item) => <div className="comment" key={item._id}><strong>{item.user?.name || "Deleted user"}</strong> {item.body}</div>)}
        <form className="comment-form" onSubmit={reply}>
          <input value={comment} onChange={(event) => setComment(event.target.value)} placeholder="Add a comment" required />
          <button className="secondary">Reply</button>
        </form>
      </div>
    </article>
  );
}

function PeopleView({ api, user, people, updateMe, openProfile, onError }) {
  return (
    <section className="content-card">
      <h3>People to follow</h3>
      <div className="people-list">
        {people.filter((person) => person._id !== user._id).map((person) => <PersonRow key={person._id} api={api} user={user} person={person} updateMe={updateMe} openProfile={openProfile} onError={onError} wide />)}
      </div>
    </section>
  );
}

function PersonRow({ api, user, person, updateMe, openProfile, onError, wide }) {
  const following = user.following?.some((id) => String(id) === person._id);
  const follow = async () => {
    try {
      onError("");
      const data = await api(`/api/users/${person._id}/follow`, { method: "POST" });
      updateMe(data.user);
    } catch (err) {
      onError(err.message);
    }
  };
  return (
    <div className="person">
      <div className="person-main">
        <button className="avatar" style={{ "--avatar": person.color }} onClick={() => openProfile(person._id)}>{initials(person.name)}</button>
        <div className="truncate"><button className="linkish" onClick={() => openProfile(person._id)}>{person.name}</button><div className="muted truncate">{wide ? person.bio : person.role}</div></div>
      </div>
      <button className={following ? "ghost" : "secondary"} onClick={follow}>{following ? "Following" : "Follow"}</button>
    </div>
  );
}

function ProfileView({ api, user, profile, posts, refresh, updateMe, openProfile, onError }) {
  if (!profile) return <div className="content-card empty">Loading profile...</div>;
  const person = profile.user;
  const isSelf = person._id === user._id;
  const following = user.following?.some((id) => String(id) === person._id);
  const follow = async () => {
    try {
      onError("");
      const data = await api(`/api/users/${person._id}/follow`, { method: "POST" });
      updateMe(data.user);
      refresh();
    } catch (err) {
      onError(err.message);
    }
  };
  return (
    <>
      <section className="profile-head">
        <div className="profile-cover"></div>
        <div className="profile-body">
          <div className="avatar" style={{ "--avatar": person.color }}>{initials(person.name)}</div>
          <div>
            <h2>{person.name}</h2>
            <p className="muted">{person.bio}</p>
            <div className="stats">
              <div className="stat"><b>{posts.length}</b><span>Posts</span></div>
              <div className="stat"><b>{profile.followers}</b><span>Followers</span></div>
              <div className="stat"><b>{person.following?.length ?? 0}</b><span>Following</span></div>
            </div>
          </div>
          {!isSelf ? <button className={following ? "ghost" : "primary"} onClick={follow}>{following ? "Following" : "Follow"}</button> : null}
        </div>
      </section>
      <PostList api={api} user={user} posts={posts} refresh={refresh} openProfile={openProfile} onError={onError} />
    </>
  );
}

function AdminView({ api, user, people, posts, refresh, openProfile, onError }) {
  const deleteUser = async (id) => {
    try {
      onError("");
      await api(`/api/users/${id}`, { method: "DELETE" });
      refresh();
    } catch (err) {
      onError(err.message);
    }
  };
  return (
    <>
      <section className="content-card"><h3>Admin moderation</h3><p className="muted">Admins can remove posts and deactivate user profiles when malicious activity appears.</p></section>
      <section className="content-card">
        <h3>Active profiles</h3>
        <div className="admin-list">
          {people.map((person) => (
            <div className="admin-item" key={person._id}>
              <div className="mini-profile"><div className="avatar" style={{ "--avatar": person.color }}>{initials(person.name)}</div><div><strong>{person.name}</strong><div className="muted">{person.role} · {person.email}</div></div></div>
              <div className="admin-actions">
                <button className="secondary" onClick={() => openProfile(person._id)}>Open</button>
                {person._id !== user._id && person.role !== "admin" ? <button className="danger" onClick={() => deleteUser(person._id)}>Delete profile</button> : null}
              </div>
            </div>
          ))}
        </div>
      </section>
      <section className="content-card"><h3>All posts</h3><PostList api={api} user={user} posts={posts} refresh={refresh} openProfile={openProfile} onError={onError} /></section>
    </>
  );
}

function ChatPanel({ user, messages, socket, onError }) {
  const [body, setBody] = useState("");
  const send = (event) => {
    event.preventDefault();
    if (!body.trim()) return;
    if (!socket?.connected) {
      onError?.("Live chat is disconnected");
      return;
    }
    onError?.("");
    socket.emit("chat:send", body, (res) => {
      if (res?.ok === false) {
        onError?.(res.message || "Unable to send message");
        return;
      }
      setBody("");
    });
  };
  return (
    <section className="chat-panel" aria-label="Live community chat">
      <div className="chat-head"><div><strong>Live chat</strong><div className="muted">Community room</div></div><span className="status-dot" title="Online"></span></div>
      <div className="chat-messages">
        {messages.map((message) => <div className={`chat-bubble ${message.user?._id === user._id ? "mine" : ""}`} key={message._id}><small>{message.user?.name || "Deleted user"} · {timeAgo(message.createdAt)}</small>{message.body}</div>)}
      </div>
      <form className="chat-form" onSubmit={send}>
        <input value={body} onChange={(event) => setBody(event.target.value)} placeholder="Message everyone" required />
        <button className="primary">Send</button>
      </form>
    </section>
  );
}

createRoot(document.getElementById("root")).render(<App />);
