// Auth & Todo state
let authToken = localStorage.getItem('todo_token');
let userEmail = localStorage.getItem('todo_email');
let authMode = 'login';
let todos = [];
let currentFilter = 'all';

function authHeaders(extra = {}) {
  return { ...extra, Authorization: `Bearer ${authToken}` };
}
// 💡 Attaches our JWT token to every /api/todos request (GET, POST, PUT, DELETE)

document.addEventListener('DOMContentLoaded', () => {
  if (new URLSearchParams(window.location.search).get('verified')) {
    showToast('Email verified! You can now log in. ✅', 'success');
  }
  setupEventListeners();
  updateAuthUI();
});

function updateAuthUI() {
  const loggedIn = Boolean(authToken);
  document.getElementById('auth-section').style.display = loggedIn ? 'none' : 'block';
  document.getElementById('app-section').style.display = loggedIn ? 'block' : 'none';
  if (loggedIn) {
    document.getElementById('user-email-label').innerText = userEmail || '';
    loadTodos();
  }
}

function switchAuthMode(mode) {
  authMode = mode;
  document.getElementById('tab-login').classList.toggle('active', mode === 'login');
  document.getElementById('tab-register').classList.toggle('active', mode === 'register');
  document.getElementById('auth-submit-btn').innerText = mode === 'login' ? '🔐 Log In' : '✉️ Sign Up & Send Verification';
}

function logout() {
  localStorage.removeItem('todo_token');
  localStorage.removeItem('todo_email');
  authToken = null;
  userEmail = null;
  todos = [];
  updateAuthUI();
}

// Handle Login / Sign Up form submit with loading spinner + Invalid credentials alert
document.getElementById('auth-form')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const email = document.getElementById('auth-email').value.trim();
  const password = document.getElementById('auth-password').value;
  const btn = document.getElementById('auth-submit-btn');
  const origText = btn.innerHTML;

  btn.disabled = true;
  btn.innerHTML = `<span class="spinner"></span> ${authMode === 'login' ? 'Logging in...' : 'Creating account...'}`;

  try {
    const endpoint = authMode === 'login' ? '/api/auth/login' : '/api/auth/register';
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password })
    });
    const data = await response.json();

    if (!response.ok) {
      alert(data.error || 'Invalid credentials');
      return;
    }

    if (authMode === 'register') {
      showToast(data.message || 'Check your email to verify!', 'success');
      switchAuthMode('login');
    } else {
      localStorage.setItem('todo_token', data.token);
      localStorage.setItem('todo_email', data.email);
      authToken = data.token;
      userEmail = data.email;
      updateAuthUI();
    }
  } catch (err) {
    alert('Network error. Please try again.');
  } finally {
    btn.disabled = false;
    btn.innerHTML = origText;
  }
});

/* ==========================================================================
   1. FETCH: GET ALL TODOS (FOR LOGGED-IN USER ONLY)
   ========================================================================== */
async function loadTodos() {
  try {
    const response = await fetch('/api/todos', { headers: authHeaders() });
    if (response.status === 401) return logout();

    if (!response.ok) throw new Error('Failed to fetch');
    // 💡 What this line does: Checks if the HTTP status was successful (200-299).
    // 🎯 Why it is supposed to be there: Catches server or network errors early.

    todos = await response.json();
    // 💡 What this line does: Parses the returned JSON array into our global 'todos' variable.
    // 🎯 Why it is supposed to be there: Stores the fresh task list ready for display.

    renderTodos();
    // 💡 What this line does: Generates the HTML cards and displays them on the webpage.
    // 🎯 Why it is supposed to be there: Keeps the user's screen in sync with the database.

    updateCounts();
    // 💡 What this line does: Recalculates total, pending, and completed numbers.
    // 🎯 Why it is supposed to be there: Updates the stat pill badges on the filter buttons.

  } catch (err) {
    console.error('Error fetching todos:', err);
    // 💡 What this line does: Logs network errors to the browser console.
    // 🎯 Why it is supposed to be there: Helps developers diagnose connection issues.
  }
  // 🔒 Closes the try/catch block
}
// 🔒 Closes the loadTodos function

/* ==========================================================================
   2. FETCH: POST NEW TODO (Title & Body)
   ========================================================================== */
async function addTodo(title, body) {
// 💡 What this line does: Defines an async function to send new tasks to the server.
// 🎯 Why it is supposed to be there: Encapsulates creation logic called when the form submits.

  try {
    const response = await fetch('/api/todos', {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ title, body })
    });
    // 💡 What this line does: Sends a POST request with headers and JSON-stringified title and body.
    // 🎯 Why it is supposed to be there: Tells Express to insert this new task into Neon.

    if (!response.ok) {
      const errData = await response.json();
      showToast(errData.error || 'Failed to add task', 'error');
      return;
    }

    loadTodos();
    // 💡 What this line does: Re-fetches the list from the database.
    // 🎯 Why it is supposed to be there: Shows the freshly inserted task immediately with its new ID!

    showToast('Task added successfully! ✨', 'success');
    // 💡 What this line does: Displays a smooth in-page notification toast (NO annoying alert popups!).
    // 🎯 Why it is supposed to be there: Gives polite, modern user feedback without interrupting workflow.

  } catch (err) {
    console.error('Error adding todo:', err);
  }
}

/* ==========================================================================
   3. FETCH: PUT TOGGLE STATUS ('pending' <-> 'completed')
   ========================================================================== */
async function toggleStatus(id, currentStatus) {
// 💡 What this line does: Toggles the completion state when a user checks/unchecks a task.
// 🎯 Why it is supposed to be there: Allows quick 1-click completion.

  const newStatus = currentStatus === 'pending' ? 'completed' : 'pending';
  try {
    await fetch(`/api/todos/${id}`, {
      method: 'PUT',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ status: newStatus })
    });
    // 💡 What this line does: Sends a PUT request updating only the status field.
    // 🎯 Why it is supposed to be there: Saves the completed or pending state in Neon.

    loadTodos();
  } catch (err) {
    console.error('Error toggling status:', err);
  }
}

/* ==========================================================================
   4. FETCH: PUT SAVE INLINE EDITED TITLE & BODY (No Alert Popups!)
   ========================================================================== */
async function saveInlineEdit(id) {
// 💡 What this line does: Saves title and body edits directly from the card inputs.
// 🎯 Why it is supposed to be there: Provides seamless inline editing without browser alert or prompt popups!

  const titleInput = document.getElementById(`edit-title-${id}`);
  const bodyInput = document.getElementById(`edit-body-${id}`);
  const errorMsg = document.getElementById(`edit-error-${id}`);

  const newTitle = titleInput.value.trim();
  const newBody = bodyInput.value.trim();

  // Friendly inline validation without browser alert popups
  if (!newTitle) {
    errorMsg.innerText = '⚠️ Task title cannot be empty!';
    errorMsg.style.display = 'block';
    titleInput.focus();
    return;
  }

  try {
    const response = await fetch(`/api/todos/${id}`, {
      method: 'PUT',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ title: newTitle, body: newBody })
    });
    // 💡 What this line does: Sends a PUT request with the updated title and body to Express.
    // 🎯 Why it is supposed to be there: Persists the modified text in Neon PostgreSQL.

    if (response.ok) {
      // 💡 What this line does: Checks if the PUT response was successful (status 200).
      // 🎯 Why it is supposed to be there: Only updates the screen when the database confirmed the edit.

      loadTodos();
      // 💡 What this line does: Re-fetches the latest tasks from Neon.
      // 🎯 Why it is supposed to be there: Re-renders the card with the updated title and body notes.

      showToast('Task updated successfully! 💾', 'success');
      // 💡 What this line does: Displays a green success toast notification.
      // 🎯 Why it is supposed to be there: Provides instant, modern feedback without browser alert popups!
    } else {
      const err = await response.json();
      errorMsg.innerText = err.error || 'Failed to update task';
      errorMsg.style.display = 'block';
    }
  } catch (err) {
    // 💡 What this line does: Catches any network errors during update.
    // 🎯 Why it is supposed to be there: Prevents script crashes.

    console.error('Error editing todo:', err);
    errorMsg.innerText = 'Network error saving task';
    errorMsg.style.display = 'block';
  }
}
// 🔒 Closes saveInlineEdit function

/* ==========================================================================
   5. FETCH: DELETE A TASK
   ========================================================================== */
async function deleteTodo(id) {
// 💡 What this line does: Sends an HTTP DELETE request to remove a task.
// 🎯 Why it is supposed to be there: Gives users the ability to delete unwanted or finished chores.

  try {
    const response = await fetch(`/api/todos/${id}`, { method: 'DELETE', headers: authHeaders() });
    // 💡 What this line does: Calls the DELETE /api/todos/:id route on our Express server.
    // 🎯 Why it is supposed to be there: Permanently deletes the task row from Neon PostgreSQL.

    if (response.ok) {
      loadTodos();
      // 💡 What this line does: Re-fetches the remaining tasks.
      // 🎯 Why it is supposed to be there: Removes the deleted card from the user interface immediately.

      showToast('Task removed 🗑️', 'info');
      // 💡 What this line does: Displays a polite confirmation toast (no alert popups!).
      // 🎯 Why it is supposed to be there: Confirms the deletion was successful.
    }
  } catch (err) {
    console.error('Error deleting todo:', err);
  }
}
// 🔒 Closes deleteTodo function

/* ==========================================================================
   6. UI RENDERING: CARDS & INLINE EDITING MODE
   ========================================================================== */
function renderTodos() {
// 💡 What this line does: Generates the visual HTML task cards and displays them in the browser.
// 🎯 Why it is supposed to be there: Core UI function that turns data arrays into visible cards.

  const listEl = document.getElementById('todo-list');
  // 💡 What this line does: Locates the container <div id="todo-list"> from index.html.
  // 🎯 Why it is supposed to be there: Specifies where cards must be drawn in the document.

  const filtered = todos.filter(t => {
  // 💡 What this line does: Filters tasks according to the active filter tab ('all', 'pending', 'completed').
  // 🎯 Why it is supposed to be there: Lets the user switch between active and completed views.
    if (currentFilter === 'all') return true;
    return t.status === currentFilter;
  });

  if (filtered.length === 0) {
  // 💡 What this line does: Checks if no tasks match the filter.
  // 🎯 Why it is supposed to be there: Displays a clean empty state message if the list is empty.
    listEl.innerHTML = `<div class="empty-state">No ${currentFilter === 'all' ? '' : currentFilter} tasks found.</div>`;
    return;
  }

  // 💡 What this line does: Maps each task to an HTML card with both Normal View and Inline Edit mode!
  // 🎯 Why it is supposed to be there: Renders cards and enables inline editing without any alert popups!
  listEl.innerHTML = filtered.map(todo => `
    <div class="todo-item ${todo.status === 'completed' ? 'completed' : ''}" id="todo-card-${todo.id}">
      
      <!-- NORMAL VIEW MODE -->
      <div class="card-view-mode" id="view-mode-${todo.id}">
        <div class="item-left">
          <input 
            type="checkbox" 
            class="status-checkbox" 
            ${todo.status === 'completed' ? 'checked' : ''} 
            onchange="toggleStatus(${todo.id}, '${todo.status}')"
            title="Toggle completed"
          />
          <div class="item-content">
            <div class="item-title-row">
              <span class="item-title">${escapeHtml(todo.title)}</span>
              <span class="status-pill pill-${todo.status}">${todo.status}</span>
            </div>
            ${todo.body ? `<p class="item-body">${escapeHtml(todo.body)}</p>` : ''}
          </div>
        </div>
        <div class="item-actions">
          <button type="button" class="action-btn" onclick="startInlineEdit(${todo.id})">✏️ Edit</button>
          <button type="button" class="action-btn btn-delete" onclick="deleteTodo(${todo.id})" title="Delete task">🗑️</button>
        </div>
      </div>

      <!-- INLINE EDIT MODE (Appears when user clicks Edit — NO ALERTS!) -->
      <div class="card-edit-mode" id="edit-mode-${todo.id}" style="display: none; width: 100%;">
        <div class="inline-edit-box">
          <div class="inline-field">
            <label>Edit Title:</label>
            <input type="text" id="edit-title-${todo.id}" class="inline-input" value="${escapeHtml(todo.title)}" />
          </div>
          <div class="inline-field">
            <label>Edit Notes / Body:</label>
            <textarea id="edit-body-${todo.id}" class="inline-textarea" rows="2">${escapeHtml(todo.body || '')}</textarea>
          </div>
          <div id="edit-error-${todo.id}" class="inline-error" style="display: none;"></div>
          <div class="inline-actions">
            <button type="button" class="btn-cancel" onclick="cancelInlineEdit(${todo.id})">✕ Cancel</button>
            <button type="button" class="btn-save" onclick="saveInlineEdit(${todo.id})">💾 Save Changes</button>
          </div>
        </div>
      </div>

    </div>
  `).join('');
}

/* ==========================================================================
   7. INLINE EDIT SWITCHERS (View <-> Edit Mode)
   ========================================================================== */
function startInlineEdit(id) {
// 💡 What this line does: Reveals the inline inputs directly on this specific card.
// 🎯 Why it is supposed to be there: Allows instant editing without any disruptive browser alert or prompt popups!

  document.getElementById(`view-mode-${id}`).style.display = 'none';
  document.getElementById(`edit-mode-${id}`).style.display = 'block';
  document.getElementById(`edit-title-${id}`).focus();
}

function cancelInlineEdit(id) {
// 💡 What this line does: Hides the inline editor and restores the card back to normal view.
// 🎯 Why it is supposed to be there: Allows discarding edits safely.

  document.getElementById(`edit-mode-${id}`).style.display = 'none';
  document.getElementById(`view-mode-${id}`).style.display = 'flex';
}

/* ==========================================================================
   8. REAL-TIME STATS COUNTERS
   ========================================================================== */
function updateCounts() {
// 💡 What this line does: Counts all, pending, and completed chores.
// 🎯 Why it is supposed to be there: Updates the pill badges on the filter buttons in real time.

  document.getElementById('count-all').innerText = todos.length;
  document.getElementById('count-pending').innerText = todos.filter(t => t.status === 'pending').length;
  document.getElementById('count-completed').innerText = todos.filter(t => t.status === 'completed').length;
}

/* ==========================================================================
   9. EVENT LISTENERS FOR FORM AND FILTERS
   ========================================================================== */
function setupEventListeners() {
// 💡 What this line does: Attaches click and submit listeners to interactive HTML elements.
// 🎯 Why it is supposed to be there: Connects user actions on screen to our JavaScript functions.

  document.getElementById('todo-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const titleInput = document.getElementById('task-title');
    const bodyInput = document.getElementById('task-body');

    addTodo(titleInput.value, bodyInput.value);
    titleInput.value = '';
    bodyInput.value = '';
  });

  document.querySelectorAll('.filter-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.filter-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      currentFilter = btn.dataset.filter;
      renderTodos();
    });
  });
}

/* ==========================================================================
   10. TOAST NOTIFICATIONS (Replaces browser alert popups!)
   ========================================================================== */
function showToast(message, type = 'info') {
// 💡 What this line does: Displays an animated in-page status message at the bottom corner.
// 🎯 Why it is supposed to be there: Replaces jarring alert() popups with smooth, modern notifications!

  let toast = document.getElementById('app-toast');
  if (!toast) {
    toast = document.createElement('div');
    toast.id = 'app-toast';
    document.body.appendChild(toast);
  }
  toast.innerText = message;
  toast.className = `toast toast-${type} show`;

  setTimeout(() => {
    toast.className = 'toast';
  }, 3000);
}

/* ==========================================================================
   11. XSS PROTECTION HELPER
   ========================================================================== */
function escapeHtml(str) {
// 💡 What this line does: Sanitizes user strings by encoding HTML characters like <, >, and &.
// 🎯 Why it is supposed to be there: Essential security practice to prevent malicious cross-site scripting (XSS).

  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
