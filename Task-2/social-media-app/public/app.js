const state = {
  user: null,
  view: 'explore', // 'explore' | 'following' | 'profile'
  profileUsername: null,
  posts: [],
  suggestedUsers: [],
  openComments: new Set(),
};

// Utilities
function escapeHtml(str = '') {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function initials(name = '?') {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('') || '?';
}

function formatTime(iso) {
  if (!iso) return '';
  const date = new Date(iso.endsWith('Z') ? iso : `${iso}Z`);
  const diffSec = Math.floor((Date.now() - date.getTime()) / 1000);
  if (diffSec < 60) return 'just now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

let toastTimer = null;
function showToast(message) {
  const el = document.getElementById('toast');
  el.textContent = message;
  el.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.add('hidden'), 2800);
}

async function api(url, options = {}) {
  const res = await fetch(url, {
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    ...options,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'Request failed');
  }
  return data;
}

// Rendering Auth & Navigation
function renderAuthUI() {
  const card = document.getElementById('sidebarAuthCard');
  const mobile = document.getElementById('mobileAuthActions');
  const composerAvatar = document.getElementById('composerAvatar');

  if (state.user) {
    card.innerHTML = `
      <div class="user-row" style="margin-bottom: 12px;">
        <div class="user-row-info" onclick="openProfile('${escapeHtml(state.user.username)}')">
          <div class="avatar avatar-md" style="background:${escapeHtml(state.user.avatar_color)}">
            ${escapeHtml(initials(state.user.display_name))}
          </div>
          <div class="user-row-text">
            <div class="user-row-name">${escapeHtml(state.user.display_name)}</div>
            <div class="user-row-handle">@${escapeHtml(state.user.username)}</div>
          </div>
        </div>
      </div>
      <button class="btn btn-outline btn-sm btn-full" id="logoutBtn">Log Out</button>
    `;
    document.getElementById('logoutBtn').addEventListener('click', handleLogout);

    mobile.innerHTML = `<button class="btn btn-outline btn-sm" id="mobileLogoutBtn">Log Out</button>`;
    document.getElementById('mobileLogoutBtn').addEventListener('click', handleLogout);

    composerAvatar.style.background = state.user.avatar_color;
    composerAvatar.textContent = initials(state.user.display_name);
  } else {
    card.innerHTML = `
      <p style="font-size:0.88rem;color:var(--text-muted);margin-bottom:10px;">
        Sign in to publish posts, comment, like, and follow people.
      </p>
      <button class="btn btn-primary btn-full" id="openAuthBtn">Log In / Sign Up</button>
    `;
    document.getElementById('openAuthBtn').addEventListener('click', () => openAuthModal('login'));

    mobile.innerHTML = `<button class="btn btn-primary btn-sm" id="mobileLoginBtn">Log In</button>`;
    document.getElementById('mobileLoginBtn').addEventListener('click', () => openAuthModal('login'));

    composerAvatar.style.background = '#94a3b8';
    composerAvatar.textContent = '?';
  }
}

function updateNavActive() {
  document.querySelectorAll('.nav-item').forEach((btn) => btn.classList.remove('active'));
  if (state.view === 'explore') document.getElementById('navExplore').classList.add('active');
  if (state.view === 'following') document.getElementById('navFollowing').classList.add('active');
  if (state.view === 'profile' && state.user && state.profileUsername === state.user.username) {
    document.getElementById('navProfile').classList.add('active');
  }
}

// Feed & Posts
async function loadFeed(feedType = state.view) {
  state.view = feedType;
  state.profileUsername = null;
  updateNavActive();

  document.getElementById('viewTitle').textContent = feedType === 'following' ? 'Following' : 'Explore';
  document.getElementById('feedView').classList.remove('hidden');
  document.getElementById('profileView').classList.add('hidden');

  if (feedType === 'following' && !state.user) {
    document.getElementById('postsList').innerHTML = `
      <div class="empty-state">
        Log in to see posts from people you follow.
      </div>
    `;
    return;
  }

  try {
    const data = await api(`/api/posts?feed=${encodeURIComponent(feedType)}`);
    state.posts = data.posts;
    renderPosts(document.getElementById('postsList'), state.posts);
  } catch (err) {
    showToast(err.message);
  }
}

function renderPosts(container, posts) {
  if (!posts.length) {
    container.innerHTML = `<div class="empty-state">No posts yet. Be the first to share something!</div>`;
    return;
  }

  container.innerHTML = posts
    .map((post) => {
      const isOwner = state.user && state.user.id === post.user_id;
      const isOpen = state.openComments.has(post.id);
      return `
        <article class="post-card" data-post-id="${post.id}">
          <div class="post-header">
            <div class="post-author" onclick="openProfile('${escapeHtml(post.username)}')">
              <div class="avatar avatar-md" style="background:${escapeHtml(post.avatar_color)}">
                ${escapeHtml(initials(post.display_name))}
              </div>
              <div>
                <div class="post-author-name">${escapeHtml(post.display_name)}</div>
                <div class="post-author-handle">@${escapeHtml(post.username)} &middot; ${escapeHtml(formatTime(post.created_at))}</div>
              </div>
            </div>
            ${isOwner ? `<button class="delete-btn" onclick="deletePost(${post.id})">Delete</button>` : ''}
          </div>

          <div class="post-content">${escapeHtml(post.content)}</div>
          ${post.image_url ? `<img class="post-image" src="${escapeHtml(post.image_url)}" alt="Post attachment" loading="lazy" />` : ''}

          <div class="post-actions">
            <button class="action-btn ${post.liked_by_me ? 'liked' : ''}" onclick="toggleLike(${post.id})">
              <span>${post.liked_by_me ? '&#9829;' : '&#9825;'}</span>
              <span id="like-count-${post.id}">${post.like_count}</span>
            </button>
            <button class="action-btn" onclick="toggleComments(${post.id})">
              <span>&#128172;</span>
              <span id="comment-count-${post.id}">${post.comment_count}</span>
            </button>
          </div>

          <div id="comments-${post.id}" class="comments-section ${isOpen ? '' : 'hidden'}"></div>
        </article>
      `;
    })
    .join('');

  state.openComments.forEach((postId) => {
    if (posts.some((p) => p.id === postId)) {
      fetchAndRenderComments(postId);
    }
  });
}

async function handleCreatePost(e) {
  e.preventDefault();
  if (!state.user) {
    openAuthModal('login');
    return;
  }

  const contentInput = document.getElementById('postContent');
  const imageInput = document.getElementById('postImageUrl');
  const content = contentInput.value.trim();
  const image_url = imageInput.value.trim();

  if (!content) return;

  try {
    await api('/api/posts', {
      method: 'POST',
      body: JSON.stringify({ content, image_url }),
    });
    contentInput.value = '';
    imageInput.value = '';
    document.getElementById('charCounter').textContent = '0 / 500';
    showToast('Post published!');
    loadFeed(state.view === 'profile' ? 'explore' : state.view);
  } catch (err) {
    showToast(err.message);
  }
}

async function deletePost(postId) {
  if (!confirm('Delete this post?')) return;
  try {
    await api(`/api/posts/${postId}`, { method: 'DELETE' });
    showToast('Post deleted.');
    refreshCurrentView();
  } catch (err) {
    showToast(err.message);
  }
}

async function toggleLike(postId) {
  if (!state.user) {
    openAuthModal('login');
    return;
  }
  try {
    const data = await api(`/api/posts/${postId}/like`, { method: 'POST' });
    const card = document.querySelector(`[data-post-id="${postId}"]`);
    if (card) {
      const btn = card.querySelector('.post-actions .action-btn');
      btn.classList.toggle('liked', data.liked);
      btn.children[0].innerHTML = data.liked ? '&#9829;' : '&#9825;';
      document.getElementById(`like-count-${postId}`).textContent = data.like_count;
    }
  } catch (err) {
    showToast(err.message);
  }
}

async function toggleComments(postId) {
  const container = document.getElementById(`comments-${postId}`);
  if (!container) return;

  if (state.openComments.has(postId)) {
    state.openComments.delete(postId);
    container.classList.add('hidden');
  } else {
    state.openComments.add(postId);
    container.classList.remove('hidden');
    await fetchAndRenderComments(postId);
  }
}

async function fetchAndRenderComments(postId) {
  const container = document.getElementById(`comments-${postId}`);
  if (!container) return;
  container.innerHTML = '<div style="font-size:0.85rem;color:var(--text-muted);">Loading comments...</div>';

  try {
    const data = await api(`/api/posts/${postId}/comments`);
    const listHtml = data.comments.length
      ? data.comments
          .map((c) => {
            const isOwner = state.user && state.user.id === c.user_id;
            return `
              <div class="comment-item">
                <div class="avatar avatar-sm" style="background:${escapeHtml(c.avatar_color)};cursor:pointer;"
                     onclick="openProfile('${escapeHtml(c.username)}')">
                  ${escapeHtml(initials(c.display_name))}
                </div>
                <div class="comment-body">
                  <div class="comment-meta">
                    <span>
                      <strong style="cursor:pointer;" onclick="openProfile('${escapeHtml(c.username)}')">${escapeHtml(c.display_name)}</strong>
                      <span style="color:var(--text-muted);">@${escapeHtml(c.username)} &middot; ${escapeHtml(formatTime(c.created_at))}</span>
                    </span>
                    ${isOwner ? `<button class="delete-btn" onclick="deleteComment(${postId}, ${c.id})">Delete</button>` : ''}
                  </div>
                  <div class="comment-text">${escapeHtml(c.content)}</div>
                </div>
              </div>
            `;
          })
          .join('')
      : '<div style="font-size:0.85rem;color:var(--text-muted);">No comments yet.</div>';

    container.innerHTML = `
      ${listHtml}
      <form class="comment-form" onsubmit="submitComment(event, ${postId})">
        <input type="text" id="comment-input-${postId}" maxlength="300" placeholder="Write a comment..." required />
        <button type="submit" class="btn btn-primary btn-sm">Reply</button>
      </form>
    `;

    const countEl = document.getElementById(`comment-count-${postId}`);
    if (countEl) countEl.textContent = data.comments.length;
  } catch (err) {
    showToast(err.message);
  }
}

async function submitComment(e, postId) {
  e.preventDefault();
  if (!state.user) {
    openAuthModal('login');
    return;
  }
  const input = document.getElementById(`comment-input-${postId}`);
  const content = input.value.trim();
  if (!content) return;

  try {
    await api(`/api/posts/${postId}/comments`, {
      method: 'POST',
      body: JSON.stringify({ content }),
    });
    input.value = '';
    await fetchAndRenderComments(postId);
  } catch (err) {
    showToast(err.message);
  }
}

async function deleteComment(postId, commentId) {
  try {
    await api(`/api/posts/comments/${commentId}`, { method: 'DELETE' });
    await fetchAndRenderComments(postId);
    showToast('Comment deleted.');
  } catch (err) {
    showToast(err.message);
  }
}

// User Profiles & Follow System
async function openProfile(username) {
  state.view = 'profile';
  state.profileUsername = username;
  updateNavActive();

  document.getElementById('viewTitle').textContent = `@${username}`;
  document.getElementById('feedView').classList.add('hidden');
  document.getElementById('profileView').classList.remove('hidden');

  try {
    const data = await api(`/api/users/${encodeURIComponent(username)}`);
    const u = data.user;
    const isMe = state.user && state.user.id === u.id;

    document.getElementById('profileHeaderCard').innerHTML = `
      <div class="profile-banner" style="background:linear-gradient(135deg, ${escapeHtml(u.avatar_color)}, #0f172a);"></div>
      <div class="profile-body">
        <div class="profile-top-row">
          <div class="avatar avatar-lg" style="background:${escapeHtml(u.avatar_color)}">
            ${escapeHtml(initials(u.display_name))}
          </div>
          <div>
            ${
              isMe
                ? `<button class="btn btn-outline btn-sm" onclick="openEditProfileModal()">Edit Profile</button>`
                : `<button class="btn ${u.is_following ? 'btn-outline' : 'btn-primary'} btn-sm" id="profileFollowBtn"
                     onclick="toggleFollow(${u.id}, true)">
                     ${u.is_following ? 'Following' : 'Follow'}
                   </button>`
            }
          </div>
        </div>
        <div class="profile-name">${escapeHtml(u.display_name)}</div>
        <div class="profile-handle">@${escapeHtml(u.username)} &middot; Joined ${escapeHtml(formatTime(u.created_at))}</div>
        <div class="profile-bio">${u.bio ? escapeHtml(u.bio) : '<span style="color:var(--text-muted)">No bio yet.</span>'}</div>
        <div class="profile-stats">
          <span><strong>${u.post_count}</strong> Posts</span>
          <button class="stat-btn" onclick="openConnectionsModal(${u.id}, 'followers')">
            <strong id="profileFollowerCount">${u.follower_count}</strong> Followers
          </button>
          <button class="stat-btn" onclick="openConnectionsModal(${u.id}, 'following')">
            <strong>${u.following_count}</strong> Following
          </button>
        </div>
      </div>
    `;

    renderPosts(document.getElementById('profilePostsList'), data.posts);
  } catch (err) {
    showToast(err.message);
  }
}

async function toggleFollow(userId, onProfilePage = false) {
  if (!state.user) {
    openAuthModal('login');
    return;
  }
  try {
    const data = await api(`/api/users/${userId}/follow`, { method: 'POST' });
    showToast(data.following ? 'Following user!' : 'Unfollowed user.');
    if (onProfilePage && state.profileUsername) {
      await openProfile(state.profileUsername);
    }
    await loadSuggestedUsers(document.getElementById('userSearchInput').value.trim());
  } catch (err) {
    showToast(err.message);
  }
}

async function loadSuggestedUsers(query = '') {
  try {
    const url = query ? `/api/users?q=${encodeURIComponent(query)}` : '/api/users';
    const data = await api(url);
    state.suggestedUsers = data.users;
    renderUserList(document.getElementById('suggestedUsersList'), state.suggestedUsers);
  } catch (err) {
    console.error(err);
  }
}

function renderUserList(container, users) {
  if (!users.length) {
    container.innerHTML = '<div style="font-size:0.86rem;color:var(--text-muted);">No users found.</div>';
    return;
  }
  container.innerHTML = users
    .map((u) => {
      const isMe = state.user && state.user.id === u.id;
      return `
        <div class="user-row">
          <div class="user-row-info" onclick="openProfile('${escapeHtml(u.username)}'); closeConnectionsModal();">
            <div class="avatar avatar-sm" style="background:${escapeHtml(u.avatar_color)}">
              ${escapeHtml(initials(u.display_name))}
            </div>
            <div class="user-row-text">
              <div class="user-row-name">${escapeHtml(u.display_name)}</div>
              <div class="user-row-handle">@${escapeHtml(u.username)}</div>
            </div>
          </div>
          ${
            isMe
              ? '<span style="font-size:0.78rem;color:var(--text-muted);">You</span>'
              : `<button class="btn ${u.is_following ? 'btn-outline' : 'btn-primary'} btn-sm"
                   onclick="toggleFollow(${u.id}, ${state.view === 'profile'})">
                   ${u.is_following ? 'Following' : 'Follow'}
                 </button>`
          }
        </div>
      `;
    })
    .join('');
}

async function openConnectionsModal(userId, type) {
  document.getElementById('connectionsModalTitle').textContent =
    type === 'following' ? 'Following' : 'Followers';
  document.getElementById('connectionsModal').classList.remove('hidden');
  const list = document.getElementById('connectionsList');
  list.innerHTML = '<div style="font-size:0.86rem;color:var(--text-muted);">Loading...</div>';

  try {
    const data = await api(`/api/users/${userId}/connections?type=${type}`);
    renderUserList(list, data.users);
  } catch (err) {
    showToast(err.message);
  }
}

function closeConnectionsModal() {
  document.getElementById('connectionsModal').classList.add('hidden');
}

// Modals: Auth & Edit Profile
function openAuthModal(tab = 'login') {
  document.getElementById('authModal').classList.remove('hidden');
  switchAuthTab(tab);
}

function closeAuthModal() {
  document.getElementById('authModal').classList.add('hidden');
}

function switchAuthTab(tab) {
  const isLogin = tab === 'login';
  document.getElementById('authModalTitle').textContent = isLogin ? 'Log in to Pulse' : 'Create your account';
  document.getElementById('tabLogin').classList.toggle('active', isLogin);
  document.getElementById('tabRegister').classList.toggle('active', !isLogin);
  document.getElementById('loginForm').classList.toggle('hidden', !isLogin);
  document.getElementById('registerForm').classList.toggle('hidden', isLogin);
}

function openEditProfileModal() {
  if (!state.user) return;
  document.getElementById('editDisplayName').value = state.user.display_name || '';
  document.getElementById('editBio').value = state.user.bio || '';
  document.getElementById('editAvatarColor').value = state.user.avatar_color || '#2563eb';
  document.getElementById('editProfileModal').classList.remove('hidden');
}

function closeEditProfileModal() {
  document.getElementById('editProfileModal').classList.add('hidden');
}

async function handleLogin(e) {
  e.preventDefault();
  try {
    const data = await api('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({
        identifier: document.getElementById('loginIdentifier').value,
        password: document.getElementById('loginPassword').value,
      }),
    });
    state.user = data.user;
    closeAuthModal();
    renderAuthUI();
    showToast(`Welcome back, ${state.user.display_name}!`);
    refreshCurrentView();
    loadSuggestedUsers();
  } catch (err) {
    showToast(err.message);
  }
}

async function handleRegister(e) {
  e.preventDefault();
  try {
    const data = await api('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        display_name: document.getElementById('regDisplayName').value,
        username: document.getElementById('regUsername').value,
        email: document.getElementById('regEmail').value,
        password: document.getElementById('regPassword').value,
      }),
    });
    state.user = data.user;
    closeAuthModal();
    renderAuthUI();
    showToast(`Account created! Welcome, ${state.user.display_name}.`);
    refreshCurrentView();
    loadSuggestedUsers();
  } catch (err) {
    showToast(err.message);
  }
}

async function handleLogout() {
  try {
    await api('/api/auth/logout', { method: 'POST' });
    state.user = null;
    renderAuthUI();
    showToast('Logged out.');
    loadFeed('explore');
    loadSuggestedUsers();
  } catch (err) {
    showToast(err.message);
  }
}

async function handleEditProfile(e) {
  e.preventDefault();
  try {
    const data = await api('/api/users/me', {
      method: 'PUT',
      body: JSON.stringify({
        display_name: document.getElementById('editDisplayName').value,
        bio: document.getElementById('editBio').value,
        avatar_color: document.getElementById('editAvatarColor').value,
      }),
    });
    state.user = data.user;
    closeEditProfileModal();
    renderAuthUI();
    showToast('Profile updated!');
    if (state.view === 'profile' && state.profileUsername === state.user.username) {
      openProfile(state.user.username);
    }
    loadSuggestedUsers();
  } catch (err) {
    showToast(err.message);
  }
}

function refreshCurrentView() {
  if (state.view === 'profile' && state.profileUsername) {
    openProfile(state.profileUsername);
  } else {
    loadFeed(state.view);
  }
}

// Event Wiring & Bootstrap
async function init() {
  document.getElementById('brandLogo').addEventListener('click', () => loadFeed('explore'));
  document.getElementById('navExplore').addEventListener('click', () => loadFeed('explore'));
  document.getElementById('navFollowing').addEventListener('click', () => loadFeed('following'));
  document.getElementById('navProfile').addEventListener('click', () => {
    if (!state.user) return openAuthModal('login');
    openProfile(state.user.username);
  });
  document.getElementById('backToFeedBtn').addEventListener('click', () => loadFeed('explore'));

  document.getElementById('postForm').addEventListener('submit', handleCreatePost);
  document.getElementById('postContent').addEventListener('input', (e) => {
    document.getElementById('charCounter').textContent = `${e.target.value.length} / 500`;
  });

  document.getElementById('tabLogin').addEventListener('click', () => switchAuthTab('login'));
  document.getElementById('tabRegister').addEventListener('click', () => switchAuthTab('register'));
  document.getElementById('closeAuthModal').addEventListener('click', closeAuthModal);
  document.getElementById('closeEditModal').addEventListener('click', closeEditProfileModal);
  document.getElementById('closeConnectionsModal').addEventListener('click', closeConnectionsModal);

  document.getElementById('loginForm').addEventListener('submit', handleLogin);
  document.getElementById('registerForm').addEventListener('submit', handleRegister);
  document.getElementById('editProfileForm').addEventListener('submit', handleEditProfile);

  let searchTimer = null;
  document.getElementById('userSearchInput').addEventListener('input', (e) => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => loadSuggestedUsers(e.target.value.trim()), 200);
  });

  try {
    const me = await api('/api/auth/me');
    state.user = me.user;
  } catch {
    state.user = null;
  }

  renderAuthUI();
  await Promise.all([loadFeed('explore'), loadSuggestedUsers()]);
}

// Expose inline handlers
window.openProfile = openProfile;
window.toggleLike = toggleLike;
window.toggleComments = toggleComments;
window.submitComment = submitComment;
window.deletePost = deletePost;
window.deleteComment = deleteComment;
window.toggleFollow = toggleFollow;
window.openEditProfileModal = openEditProfileModal;
window.openConnectionsModal = openConnectionsModal;
window.closeConnectionsModal = closeConnectionsModal;

init();
