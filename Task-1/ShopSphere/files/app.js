let products = [];
let cart = JSON.parse(localStorage.getItem('ss_cart') || '[]');
let activeCategory = 'All';
let currentUser = null;

function getCookie(name) {
  const value = `; ${document.cookie}`;
  const parts = value.split(`; ${name}=`);
  if (parts.length === 2) return parts.pop().split(';').shift();
}

function showToast(msg) {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.classList.remove('hidden');
  setTimeout(() => el.classList.add('hidden'), 3000);
}

function showView(view) {
  ['catalog', 'detail', 'auth', 'orders', 'studio'].forEach((v) => {
    document.getElementById(`view-${v}`).classList.add('hidden');
  });
  document.getElementById(`view-${view}`).classList.remove('hidden');
  if (view === 'orders') loadOrders();
  if (view === 'studio') renderStudio();
}

async function init() {
  const meRes = await fetch('/api/me/');
  const meData = await meRes.json();
  setUser(meData.user);
  await loadProducts();
  updateCartUI();
}

function setUser(user) {
  currentUser = user;
  document.getElementById('nav-auth').classList.toggle('hidden', !!user);
  document.getElementById('nav-logout').classList.toggle('hidden', !user);
  document.getElementById('nav-orders').classList.toggle('hidden', !user);
  if (user) document.getElementById('user-label').textContent = user.username;
}

async function loadProducts() {
  const res = await fetch('/api/products/');
  products = await res.json();
  renderCatalog();
}

function setCategory(cat, btn) {
  activeCategory = cat;
  document.querySelectorAll('.cat-chip').forEach((c) => c.classList.remove('active'));
  btn.classList.add('active');
  document.getElementById('catalog-heading').textContent = cat === 'All' ? 'All Products' : cat;
  showView('catalog');
  renderCatalog();
}

function renderCatalog() {
  const q = document.getElementById('search-input').value.toLowerCase();
  const sort = document.getElementById('sort-select').value;
  let list = products.filter(
    (p) =>
      (activeCategory === 'All' || p.category === activeCategory) &&
      (p.name.toLowerCase().includes(q) || p.description.toLowerCase().includes(q))
  );
  if (sort === 'low') list.sort((a, b) => a.price - b.price);
  if (sort === 'high') list.sort((a, b) => b.price - a.price);
  if (sort === 'rating') list.sort((a, b) => b.rating - a.rating);

  document.getElementById('product-grid').innerHTML = list
    .map(
      (p) => `
        <div class="card">
          <div class="card-img-wrap" onclick="openDetail(${p.id})">
            ${p.discount > 0 ? `<span class="badge-discount">${p.discount}% OFF</span>` : ''}
            <img src="${p.image}" alt="${p.name}" />
          </div>
          <div class="card-body">
            <div>
              <div class="cat-label">${p.category}</div>
              <div class="card-title" onclick="openDetail(${p.id})">${p.name}</div>
              <div class="rating">&#9733; ${p.rating} (${p.reviews_count}) &bull; ${p.stock} in stock</div>
            </div>
            <div>
              <div class="price-row">
                <span class="price">$${p.price.toFixed(2)}</span>
                ${p.original_price ? `<span class="orig-price">$${p.original_price.toFixed(2)}</span>` : ''}
              </div>
              <button class="btn-cart" onclick="addToCart(${p.id})" ${p.stock === 0 ? 'disabled' : ''}>
                ${p.stock === 0 ? 'Out of Stock' : 'Add to Cart'}
              </button>
            </div>
          </div>
        </div>
      `
    )
    .join('');
}

function openDetail(id) {
  const p = products.find((item) => item.id === id);
  document.getElementById('detail-content').innerHTML = `
    <div class="detail-grid">
      <img src="${p.image}" alt="${p.name}" />
      <div>
        <span class="cat-label">${p.category}</span>
        <h2 style="margin:6px 0;">${p.name}</h2>
        <div class="rating">&#9733; ${p.rating} (${p.reviews_count} verified ratings)</div>
        <div class="price-row" style="margin:14px 0;">
          <span class="price" style="font-size:1.7rem;">$${p.price.toFixed(2)}</span>
          ${p.original_price ? `<span class="orig-price">$${p.original_price.toFixed(2)}</span>` : ''}
        </div>
        <p style="line-height:1.6;">${p.description}</p>
        <ul class="spec-list">${(p.specs || []).map((s) => `<li>${s}</li>`).join('')}</ul>
        <button class="btn-cart" style="max-width:260px;" onclick="addToCart(${p.id})">Add to Cart</button>
      </div>
    </div>
  `;
  showView('detail');
}

function addToCart(id) {
  const p = products.find((item) => item.id === id);
  const found = cart.find((c) => c.id === id);
  if (found) found.quantity += 1;
  else cart.push({ id: p.id, name: p.name, price: p.price, quantity: 1 });
  localStorage.setItem('ss_cart', JSON.stringify(cart));
  updateCartUI();
  showToast(`Added ${p.name} to cart`);
}

function changeQty(id, delta) {
  const item = cart.find((c) => c.id === id);
  if (!item) return;
  item.quantity += delta;
  if (item.quantity <= 0) cart = cart.filter((c) => c.id !== id);
  localStorage.setItem('ss_cart', JSON.stringify(cart));
  updateCartUI();
}

function updateCartUI() {
  document.getElementById('cart-count').textContent = cart.reduce((s, i) => s + i.quantity, 0);
  const subtotal = cart.reduce((s, i) => s + i.price * i.quantity, 0);
  document.getElementById('cart-subtotal').textContent = subtotal.toFixed(2);
  document.getElementById('cart-items').innerHTML =
    cart.length === 0
      ? '<p style="color:#6B7280;">Your cart is empty.</p>'
      : cart
          .map(
            (i) => `
            <div class="cart-row">
              <div><strong>${i.name}</strong><div style="font-size:0.85rem;">$${i.price.toFixed(2)} each</div></div>
              <div>
                <button class="qty-btn" onclick="changeQty(${i.id}, -1)">-</button>
                <span style="margin:0 6px;">${i.quantity}</span>
                <button class="qty-btn" onclick="changeQty(${i.id}, 1)">+</button>
              </div>
            </div>
          `
          )
          .join('');
}

function toggleCart(open) {
  document.getElementById('cart-drawer').classList.toggle('hidden', !open);
}

async function submitOrder() {
  if (!currentUser) {
    toggleCart(false);
    showView('auth');
    showToast('Please sign in to place your order.');
    return;
  }
  const res = await fetch('/api/orders/', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-CSRFToken': getCookie('csrftoken') },
    body: JSON.stringify({
      items: cart,
      shipping_address: document.getElementById('ship-address').value,
      promo_code: document.getElementById('promo-input').value,
    }),
  });
  const data = await res.json();
  if (!res.ok) return showToast(data.error);

  cart = [];
  localStorage.setItem('ss_cart', '[]');
  updateCartUI();
  toggleCart(false);
  await loadProducts();
  showToast(`Order #${data.order_id} saved to database!`);
  showView('orders');
}

async function loadOrders() {
  const res = await fetch('/api/orders/');
  const orders = await res.json();
  document.getElementById('orders-container').innerHTML =
    orders.length === 0
      ? '<div class="panel">No orders yet.</div>'
      : orders
          .map(
            (o) => `
            <div class="panel" style="margin-bottom:14px;">
              <div style="display:flex;justify-content:space-between;">
                <strong>Order #${o.id} &mdash; $${o.total.toFixed(2)}</strong>
                <span style="color:var(--deal-green);font-weight:700;">${o.status}</span>
              </div>
              <div style="font-size:0.85rem;color:#6B7280;margin:4px 0 8px;">${o.created_at} &bull; Ship to: ${o.shipping_address}</div>
              <ul>${o.items.map((i) => `<li>${i.quantity}x ${i.name} ($${i.price.toFixed(2)})</li>`).join('')}</ul>
            </div>
          `
          )
          .join('');
}

async function handleRegister(e) {
  e.preventDefault();
  const res = await fetch('/api/register/', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-CSRFToken': getCookie('csrftoken') },
    body: JSON.stringify({
      username: document.getElementById('reg-username').value,
      email: document.getElementById('reg-email').value,
      password: document.getElementById('reg-password').value,
    }),
  });
  const data = await res.json();
  if (!res.ok) return showToast(data.error);
  setUser(data.user);
  showToast(`Welcome, ${data.user.username}!`);
  showView('catalog');
}

async function handleLogin(e) {
  e.preventDefault();
  const res = await fetch('/api/login/', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-CSRFToken': getCookie('csrftoken') },
    body: JSON.stringify({
      username: document.getElementById('login-username').value,
      password: document.getElementById('login-password').value,
    }),
  });
  const data = await res.json();
  if (!res.ok) return showToast(data.error);
  setUser(data.user);
  showToast(`Signed in as ${data.user.username}`);
  showView('catalog');
}

async function handleLogout() {
  await fetch('/api/logout/', { method: 'POST', headers: { 'X-CSRFToken': getCookie('csrftoken') } });
  setUser(null);
  showToast('Logged out');
  showView('catalog');
}

function renderStudio() {
  document.getElementById('studio-list').innerHTML = products
    .map(
      (p) => `
        <div class="cart-row">
          <div><strong>${p.name}</strong> ($${p.price.toFixed(2)} &bull; Stock: ${p.stock})</div>
          <button class="nav-btn" style="background:#DC2626;border:none;" onclick="deleteProduct(${p.id})">Delete</button>
        </div>
      `
    )
    .join('');
}

async function createProduct(e) {
  e.preventDefault();
  const res = await fetch('/api/products/', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-CSRFToken': getCookie('csrftoken') },
    body: JSON.stringify({
      name: document.getElementById('new-name').value,
      category: document.getElementById('new-category').value,
      price: document.getElementById('new-price').value,
      stock: document.getElementById('new-stock').value,
      image: document.getElementById('new-image').value,
      description: document.getElementById('new-desc').value,
    }),
  });
  if (res.ok) {
    e.target.reset();
    await loadProducts();
    renderStudio();
    showToast('Product saved to SQLite!');
  }
}

async function deleteProduct(id) {
  await fetch(`/api/products/${id}/`, { method: 'DELETE', headers: { 'X-CSRFToken': getCookie('csrftoken') } });
  await loadProducts();
  renderStudio();
  showToast('Product removed from database');
}

init();
