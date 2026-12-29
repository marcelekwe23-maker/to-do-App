require('dotenv').config();
// 💡 What this line does:
// Loads the 'dotenv' library and executes its .config() function to read the local '.env' file.
// 🎯 Why it is supposed to be there:
// Without this line, Node.js cannot read your secret '.env' file, which means
// process.env.DATABASE_URL would be undefined and your server could not connect to Neon.

const { neon } = require('@neondatabase/serverless');
// 💡 What this line does:
// Imports the official 'neon' connection helper from the '@neondatabase/serverless' package.
// 🎯 Why it is supposed to be there:
// Neon is a cloud database. This official driver is required because it allows our server
// to send fast, secure SQL queries over HTTP without dealing with traditional TCP pooling headaches.

if (!process.env.DATABASE_URL) {
// 💡 What this line does:
// An 'if' statement checking whether the DATABASE_URL environment variable is missing, empty, or undefined.
// 🎯 Why it is supposed to be there:
// Acts as an early safety check. It detects missing credentials before database queries run and fail.

  console.error('❌ WARNING: DATABASE_URL is missing! Please make sure your .env file has your connection string.');
  // 💡 What this line does:
  // Prints a clear, red warning message in your terminal console.
  // 🎯 Why it is supposed to be there:
  // Gives you an instant, friendly reminder of what went wrong so you don't have to guess why queries aren't working.
}
// 🔒 Closes the if statement block

const sql = neon(process.env.DATABASE_URL || '');
// 💡 What this line does:
// Calls the neon() function with our secret connection string and stores the query tool in a variable called 'sql'.
// 🎯 Why it is supposed to be there:
// This 'sql' tool is what actually executes our database commands (like sql`SELECT * FROM todos`).
// The '|| ""' fallback prevents the app from crashing immediately if the variable hasn't loaded yet.

module.exports = sql;
// 💡 What this line does:
// Exports the 'sql' query tool using Node's CommonJS module system.
// 🎯 Why it is supposed to be there:
// Allows 'server.js' to import this tool with require('./database/db') so our API routes
// can run database queries without writing duplicate connection code.