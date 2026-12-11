/**
 * REMS database layer.
 *
 * Production: MySQL (System Design PDF, section 5). Set MYSQL_URL, e.g.
 *   MYSQL_URL=mysql://user:pass@host:3306/rems
 * Local demo / zero-install run: embedded SQLite via node:sqlite (Node >= 22).
 * The SQL used by the app is portable across both engines; dialect-specific
 * DDL lives in db/schema.mysql.sql and db/schema.sqlite.sql.
 */
'use strict';

const fs = require('fs');
const path = require('path');

const MYSQL_URL = process.env.MYSQL_URL || process.env.DATABASE_URL || '';
const SQLITE_FILE = process.env.SQLITE_FILE || path.join(__dirname, '..', 'db', 'rems.sqlite');

let driver; // 'mysql' | 'sqlite'
let pool;   // mysql2 pool
let sdb;    // node:sqlite DatabaseSync

function init() {
  if (driver) return driver;
  if (MYSQL_URL) {
    const mysql = require('mysql2/promise');
    pool = mysql.createPool({ uri: MYSQL_URL, waitForConnections: true, connectionLimit: 5 });
    driver = 'mysql';
  } else {
    const { DatabaseSync } = require('node:sqlite');
    fs.mkdirSync(path.dirname(SQLITE_FILE), { recursive: true });
    sdb = new DatabaseSync(SQLITE_FILE);
    sdb.exec('PRAGMA foreign_keys = ON;');
    driver = 'sqlite';
  }
  return driver;
}

function usingMysql() { return init() === 'mysql'; }

/** Run a SELECT and return all rows. */
async function all(sql, params = []) {
  init();
  if (driver === 'mysql') {
    const [rows] = await pool.query(sql, params);
    return rows;
  }
  return sdb.prepare(sql).all(...params);
}

/** Run a SELECT and return the first row (or undefined). */
async function get(sql, params = []) {
  init();
  if (driver === 'mysql') {
    const [rows] = await pool.query(sql, params);
    return rows[0];
  }
  return sdb.prepare(sql).get(...params);
}

/** Run INSERT/UPDATE/DELETE. Returns { changes, insertId }. */
async function run(sql, params = []) {
  init();
  if (driver === 'mysql') {
    const [res] = await pool.query(sql, params);
    return { changes: res.affectedRows, insertId: res.insertId };
  }
  const res = sdb.prepare(sql).run(...params);
  return { changes: res.changes, insertId: Number(res.lastInsertRowid) };
}

/** Execute a multi-statement SQL script (schema setup). */
async function exec(script) {
  init();
  if (driver === 'mysql') {
    const conn = await pool.getConnection();
    try {
      const statements = script.split(/;\s*[\r\n]+/)
        .map(s => s.split('\n').filter(l => !l.trim().startsWith('--')).join('\n').trim())
        .filter(s => s);
      for (const st of statements) await conn.query(st);
    } finally { conn.release(); }
    return;
  }
  sdb.exec(script);
}

/** Create tables if they do not exist yet. */
async function migrate() {
  const file = usingMysql()
    ? path.join(__dirname, '..', 'db', 'schema.mysql.sql')
    : path.join(__dirname, '..', 'db', 'schema.sqlite.sql');
  await exec(fs.readFileSync(file, 'utf8'));
  // Additive tables for visits and notifications. A failure here must never stop the site from starting:
  // only those two features would be unavailable.
  try {
    const extra = path.join(__dirname, '..', 'db', usingMysql() ? 'schema.extras.mysql.sql' : 'schema.extras.sqlite.sql');
    if (fs.existsSync(extra)) await exec(fs.readFileSync(extra, 'utf8'));
  } catch (e) { console.error('[migrate] extras (visits/notifications) not created:', e.message); }
}

module.exports = { init, usingMysql, all, get, run, exec, migrate };
