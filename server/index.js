'use strict';
const db = require('./db');

(async () => {
  await db.migrate();
  await require('./staff').migrate(db);
  const app = require('./app');
  const port = process.env.PORT || 3001;
  app.listen(port, () => {
    console.log(`REMS server on http://localhost:${port} (db: ${db.usingMysql() ? 'MySQL' : 'SQLite demo'})`);
  });
})().catch((e) => { console.error(e); process.exit(1); });
