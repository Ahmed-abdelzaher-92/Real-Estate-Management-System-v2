'use strict';
// Vercel serverless entry: wraps the same Express app used locally.
const db = require('../server/db');
let ready;
module.exports = async (req, res) => {
  if (!ready) ready = db.migrate().then(() => require('../server/staff').migrate(db)).then(() => require('../server/app'));
  const app = await ready;
  return app(req, res);
};
