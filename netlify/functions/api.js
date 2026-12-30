const serverless = require('serverless-http');
// 💡 What this line does: Imports the serverless-http adapter we installed with npm.
// 🎯 Why it is supposed to be there: Translates Netlify's incoming cloud event into an Express (req, res) call.

const app = require('../../server');
// 💡 What this line does: Imports our Express app from server.js two folders up.
// 🎯 Why it is supposed to be there: Reuses all 4 of our /api/todos routes without duplicating any code!

module.exports.handler = serverless(app);
// 💡 What this line does: Exports the wrapped Express app as a Netlify Function handler.
// 🎯 Why it is supposed to be there: Netlify looks for 'exports.handler' when running serverless functions.