const express = require('express');
// 💡 What this line does: Imports the Express framework.
// 🎯 Why it is supposed to be there: Provides tools to create an HTTP web server and handle API routes.

const path = require('path');
// 💡 What this line does: Imports Node.js's built-in file path resolution tool.
// 🎯 Why it is supposed to be there: Allows us to safely locate the 'public' directory across Windows, Mac, and Linux.

const sql = require('./database/db');
// 💡 What this line does: Imports our Neon database query function from './database/db.js'.
// 🎯 Why it is supposed to be there: Gives server.js the ability to execute SQL commands directly against Neon.

const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const { sendVerificationEmail } = require('./utils/mailer');
const auth = require('./middleware/auth');
// 💡 Imports password hashing, JWT tokens, Nodemailer helper, and our auth middleware.

const app = express();
// 💡 What this line does: Initializes an Express application instance.
// 🎯 Why it is supposed to be there: Acts as the central hub where all routes and middleware are registered.

const router = express.Router();
// 💡 What this line does: Creates a modular Express Router for our API endpoints.
// 🎯 Why it is supposed to be there: Lets us mount the exact same routes at both '/api' (local) and '/.netlify/functions/api' (Netlify)!

const PORT = process.env.PORT || 3000;
// 💡 What this line does: Sets the network port locally, defaulting to 3000.
// 🎯 Why it is supposed to be there: Defines the computer's 'door number' when running locally with 'node server.js'.

// 1. Middleware: Parse incoming JSON request bodies
app.use(express.json());
// 💡 What this line does: Parses raw incoming JSON request bodies into JavaScript objects attached to req.body.
// 🎯 Why it is supposed to be there: Without this, req.body is undefined when frontend sends JSON data.

// 2. Middleware: Serve static frontend files from /public folder
app.use(express.static(path.join(__dirname, 'public')));
// 💡 What this line does: Serves all HTML, CSS, and JS files stored in the 'public' folder automatically.
// 🎯 Why it is supposed to be there: Allows browsers to load the frontend from the exact same origin, eliminating CORS issues!

/* ==========================================================================
   AUTH ROUTES: Register, Verify Email (Nodemailer), & Login
   ========================================================================== */
router.post('/auth/register', async (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email || !password || password.length < 6) {
      return res.status(400).json({ error: 'Valid email & 6+ char password required' });
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const verifyToken = crypto.randomBytes(32).toString('hex');

    await sql`
      INSERT INTO users (email, password_hash, verify_token)
      VALUES (${email.trim().toLowerCase()}, ${passwordHash}, ${verifyToken})
    `;

    const baseUrl = `${req.protocol}://${req.get('host')}`;
    await sendVerificationEmail(email, `${baseUrl}/api/auth/verify?token=${verifyToken}`);

    res.status(201).json({ message: 'Account created! Check your email to verify.' });
  } catch (err) {
    if (err.code === '23505') return res.status(409).json({ error: 'Email already registered' });
    res.status(500).json({ error: 'Registration failed' });
  }
});

router.get('/auth/verify', async (req, res) => {
  const { token } = req.query;
  const updated = await sql`
    UPDATE users SET is_verified = true, verify_token = NULL
    WHERE verify_token = ${token} RETURNING id
  `;
  if (updated.length === 0) return res.status(400).send('Invalid or expired verification link.');
  res.redirect('/?verified=1');
});

router.post('/auth/login', async (req, res) => {
  const { email, password } = req.body;
  const users = await sql`SELECT * FROM users WHERE email = ${(email || '').trim().toLowerCase()}`;
  const user = users[0];

  if (!user || !(await bcrypt.compare(password || '', user.password_hash))) {
    return res.status(401).json({ error: 'Invalid credentials' });
  }
  if (!user.is_verified) {
    return res.status(403).json({ error: 'Please verify your email before logging in' });
  }

  const token = jwt.sign({ id: user.id, email: user.email }, process.env.JWT_SECRET, { expiresIn: '7d' });
  res.json({ token, email: user.email });
});

/* ==========================================================================
   ROUTE 1: GET /api/todos ➔ Fetch ONLY the logged-in user's todos
   ========================================================================== */
router.get('/todos', auth, async (req, res) => {
// 💡 Notice 'auth' middleware runs first and gives us req.user.id!

  try {
  // 💡 What this line does: Starts a try block to handle database operations safely.
  // 🎯 Why it is supposed to be there: Catches network or SQL errors without crashing the entire server.

    const todos = await sql`SELECT * FROM todos WHERE user_id = ${req.user.id} ORDER BY id DESC`;
    // 💡 What this line does: Asynchronously executes the SQL SELECT query to grab all tasks, newest first.
    // 🎯 Why it is supposed to be there: Retrieves our tasks stored in Neon PostgreSQL cloud.

    res.json(todos);
    // 💡 What this line does: Sends the retrieved array of tasks back to the browser formatted as JSON.
    // 🎯 Why it is supposed to be there: Supplies the frontend script with the task list to render on screen.

  } catch (err) {
  // 💡 What this line does: Catches any errors thrown during database query execution.
  // 🎯 Why it is supposed to be there: Prevents unhandled promise rejection crashes.

    console.error('Error fetching todos:', err);
    // 💡 What this line does: Logs the error details into the terminal console.
    // 🎯 Why it is supposed to be there: Helps the developer troubleshoot database connection problems.

    res.status(500).json({ error: 'Failed to fetch tasks' });
    // 💡 What this line does: Sends HTTP 500 (Internal Server Error) status code and an error message to client.
    // 🎯 Why it is supposed to be there: Informs the browser that something went wrong on the server side.
  }
  // 🔒 Closes the try/catch block
});
// 🔒 Closes the GET /api/todos route handler

/* ==========================================================================
   ROUTE 2: POST /api/todos ➔ Add new todo (title, body)
   ========================================================================== */
router.post('/todos', auth, async (req, res) => {
// 💡 What this line does: Registers an HTTP POST route at '/todos' on our router.
// 🎯 Why it is supposed to be there: Gives clients an endpoint to submit and save a new task.

  try {
    const { title, body } = req.body;
    // 💡 What this line does: Extracts 'title' and 'body' from the incoming request JSON object.
    // 🎯 Why it is supposed to be there: Unpacks the user's submitted task details.

    if (!title || !title.trim()) {
    // 💡 What this line does: Validates that 'title' is provided and not just blank spaces.
    // 🎯 Why it is supposed to be there: Prevents users from saving empty, nameless tasks into the database.

      return res.status(400).json({ error: 'Title is required' });
      // 💡 What this line does: Stops execution and returns HTTP 400 (Bad Request) status.
      // 🎯 Why it is supposed to be there: Informs the client why the task could not be created.
    }
    // 🔒 Closes the validation if block

    const newTodo = await sql`
      INSERT INTO todos (user_id, title, body, status)
      VALUES (${req.user.id}, ${title.trim()}, ${body ? body.trim() : ''}, 'pending')
      RETURNING *
    `;
    // 💡 What this line does: Inserts the new row into Neon with status 'pending' and returns the inserted row.
    // 🎯 Why it is supposed to be there: Persists the task and retrieves its generated ID number.

    res.status(201).json(newTodo[0]);
    // 💡 What this line does: Sends HTTP 201 (Created) status code and the created task object back to the browser.
    // 🎯 Why it is supposed to be there: Confirms successful creation so frontend can update immediately.

  } catch (err) {
    // 💡 What this line does: Catches any database or network errors that occurred while inserting.
    // 🎯 Why it is supposed to be there: Protects the server from crashing if Neon is temporarily unreachable.

    console.error('Error adding todo:', err);
    // 💡 What this line does: Logs the exact error message into the terminal.
    // 🎯 Why it is supposed to be there: Gives the backend developer debugging details.

    res.status(500).json({ error: 'Failed to create task' });
    // 💡 What this line does: Responds with HTTP status 500 and a JSON error message.
    // 🎯 Why it is supposed to be there: Informs the browser that a server-side error occurred.
  }
  // 🔒 Closes the try/catch block
});
// 🔒 Closes the POST /api/todos route handler

/* ==========================================================================
   ROUTE 3: PUT /api/todos/:id ➔ Edit title, body, OR toggle status
   ========================================================================== */
router.put('/todos/:id', auth, async (req, res) => {
// 💡 What this line does: Registers an HTTP PUT route with URL parameter ':id' on our router.
// 🎯 Why it is supposed to be there: Gives clients an endpoint to update existing tasks.

  try {
    const { id } = req.params;
    // 💡 What this line does: Reads the task ID number from the URL path.
    // 🎯 Why it is supposed to be there: Identifies which specific task row to update.

    const { title, body, status } = req.body;
    // 💡 What this line does: Extracts updated title, body, or status from the request payload.
    // 🎯 Why it is supposed to be there: Receives the user's edits.

    const updated = await sql`
      UPDATE todos
      SET 
        title = COALESCE(${title !== undefined ? title.trim() : null}, title),
        body = COALESCE(${body !== undefined ? body.trim() : null}, body),
        status = COALESCE(${status !== undefined ? status : null}, status)
      WHERE id = ${id} AND user_id = ${req.user.id}
      RETURNING *
    `;
    // 💡 What this line does: Uses SQL COALESCE() to update whichever fields were passed while preserving the others.
    // 🎯 Why it is supposed to be there: Allows editing title/body without wiping out status, and toggling status without wiping out title!

    if (updated.length === 0) {
    // 💡 What this line does: Checks if any row was found and updated.
    // 🎯 Why it is supposed to be there: Handles cases where an invalid ID was requested.

      return res.status(404).json({ error: 'Task not found' });
      // 💡 What this line does: Returns HTTP 404 (Not Found) if the ID does not exist.
      // 🎯 Why it is supposed to be there: Notifies the client that no task with this ID was found in Neon.
    }

    res.json(updated[0]);
    // 💡 What this line does: Sends back the updated task object.
    // 🎯 Why it is supposed to be there: Frontend receives confirmation and updated values.

  } catch (err) {
    // 💡 What this line does: Catches any errors thrown during update execution.
    // 🎯 Why it is supposed to be there: Keeps the server running smoothly without crashing.

    console.error('Error updating todo:', err);
    // 💡 What this line does: Logs update error details to the server console.
    // 🎯 Why it is supposed to be there: Assists debugging.

    res.status(500).json({ error: 'Failed to update task' });
    // 💡 What this line does: Sends HTTP 500 error response to the client.
    // 🎯 Why it is supposed to be there: Lets the frontend know the update could not be completed.
  }
  // 🔒 Closes the try/catch block
});
// 🔒 Closes the PUT /api/todos/:id route handler

/* ==========================================================================
   ROUTE 4: DELETE /api/todos/:id ➔ Remove a task
   ========================================================================== */
router.delete('/todos/:id', auth, async (req, res) => {
// 💡 What this line does: Registers an HTTP DELETE route with URL parameter ':id' on our router.
// 🎯 Why it is supposed to be there: Gives clients an endpoint to delete tasks.

  try {
    const { id } = req.params;
    // 💡 What this line does: Extracts the task ID from the URL parameters.
    // 🎯 Why it is supposed to be there: Tells Neon which specific task row to delete.

    const result = await sql`DELETE FROM todos WHERE id = ${id} AND user_id = ${req.user.id} RETURNING id`;
    // 💡 What this line does: Deletes the task row matching that ID from Neon.
    // 🎯 Why it is supposed to be there: Removes unwanted tasks permanently.
    
    if (result.length === 0) {
    // 💡 What this line does: Checks if any row was found and removed.
    // 🎯 Why it is supposed to be there: Detects if the ID was already deleted or doesn't exist.

      return res.status(404).json({ error: 'Task not found' });
      // 💡 What this line does: Returns HTTP 404 (Not Found).
      // 🎯 Why it is supposed to be there: Tells the client the requested task was not found.
    }

    res.json({ message: 'Task deleted successfully' });
    // 💡 What this line does: Sends a success confirmation message.
    // 🎯 Why it is supposed to be there: Tells frontend the task was successfully deleted.

  } catch (err) {
    // 💡 What this line does: Catches any deletion errors.
    // 🎯 Why it is supposed to be there: Prevents server crashes on bad requests or network blips.

    console.error('Error deleting todo:', err);
    // 💡 What this line does: Outputs the deletion error to the console.
    // 🎯 Why it is supposed to be there: Aids troubleshooting.

    res.status(500).json({ error: 'Failed to delete task' });
    // 💡 What this line does: Sends HTTP 500 to the client.
    // 🎯 Why it is supposed to be there: Confirms to client that server couldn't delete the record.
  }
  // 🔒 Closes the try/catch block
});
// 🔒 Closes the DELETE /api/todos/:id route handler

// Mount routes for BOTH local Express (/api) and Netlify Functions (/.netlify/functions/api)
app.use('/api', router);
app.use('/.netlify/functions/api', router);
// 💡 What these lines do: Attach our router to both '/api' and '/.netlify/functions/api'.
// 🎯 Why it is supposed to be there: Guarantees /api/todos works both locally and after Netlify's redirect!

// Only start a local HTTP port when run directly (`node server.js`), NOT on Netlify:
if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`🚀 Server listening at http://localhost:${PORT}`);
  });
}
// 💡 What this line does: Starts the local HTTP server ONLY when you run 'node server.js' directly.
// 🎯 Why it is supposed to be there: When Netlify imports server.js into a serverless function, it must NOT open a port!

module.exports = app;
// 💡 What this line does: Exports the Express app instance.
// 🎯 Why it is supposed to be there: Required by netlify/functions/api.js to wrap Express with serverless-http.
