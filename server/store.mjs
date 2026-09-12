import { DatabaseSync } from 'node:sqlite';

export class Store {
  constructor(path) {
    this.db = new DatabaseSync(path);
    this.db.exec(`PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000;
      CREATE TABLE IF NOT EXISTS stations (id TEXT PRIMARY KEY, data TEXT NOT NULL, point_id TEXT,
        latest TEXT, fetched_at INTEGER, next_poll INTEGER NOT NULL DEFAULT 0, failures INTEGER NOT NULL DEFAULT 0, error TEXT);
      CREATE TABLE IF NOT EXISTS readings (station_id TEXT NOT NULL, fetched_at INTEGER NOT NULL, data TEXT NOT NULL,
        PRIMARY KEY(station_id,fetched_at));
      CREATE INDEX IF NOT EXISTS readings_time ON readings(fetched_at);
      CREATE TABLE IF NOT EXISTS metadata (key TEXT PRIMARY KEY, value TEXT NOT NULL);`);
  }
  upsertStation(station) {
    this.db
      .prepare(
        'INSERT INTO stations(id,data) VALUES (?,?) ON CONFLICT(id) DO UPDATE SET data=excluded.data',
      )
      .run(station.id, JSON.stringify(station));
  }
  setPointId(id, pointId) {
    this.db
      .prepare('UPDATE stations SET point_id=? WHERE id=?')
      .run(pointId, id);
  }
  saveReading(id, values, fetchedAt = Date.now(), interval = 900000) {
    const data = JSON.stringify(values);
    this.db.exec('BEGIN');
    try {
      this.db
        .prepare('INSERT OR IGNORE INTO readings VALUES (?,?,?)')
        .run(id, fetchedAt, data);
      this.db
        .prepare(
          'UPDATE stations SET latest=?,fetched_at=?,next_poll=?,failures=0,error=NULL WHERE id=? AND (fetched_at IS NULL OR fetched_at<=?)',
        )
        .run(data, fetchedAt, fetchedAt + interval, id, fetchedAt);
      this.db.exec('COMMIT');
    } catch (e) {
      this.db.exec('ROLLBACK');
      throw e;
    }
  }
  stations(now = Date.now()) {
    return this.db
      .prepare('SELECT data,latest,fetched_at,error FROM stations')
      .all()
      .map((r) => ({
        ...JSON.parse(r.data),
        values: r.latest ? JSON.parse(r.latest) : {},
        fetchedAt: r.fetched_at,
        measuredAt: null,
        stale: !r.fetched_at || now - r.fetched_at > 3600000,
        error: r.error,
      }));
  }
  due(now = Date.now(), limit = 20) {
    return this.db
      .prepare(
        'SELECT * FROM stations WHERE next_poll<=? ORDER BY (latest IS NULL),next_poll,id LIMIT ?',
      )
      .all(now, limit)
      .map((r) => ({
        ...JSON.parse(r.data),
        pointId: r.point_id,
        failures: r.failures,
      }));
  }
  claim(id, until) {
    this.db
      .prepare('UPDATE stations SET next_poll=? WHERE id=?')
      .run(until, id);
  }
  fail(id, nextPoll, error) {
    this.db
      .prepare(
        'UPDATE stations SET next_poll=?,failures=failures+1,error=? WHERE id=?',
      )
      .run(nextPoll, error, id);
  }
  history(id, since) {
    return this.db
      .prepare(
        'SELECT fetched_at,data FROM readings WHERE station_id=? AND fetched_at>=? ORDER BY fetched_at',
      )
      .all(id, since)
      .map((r) => ({ fetchedAt: r.fetched_at, values: JSON.parse(r.data) }));
  }
  has(id) {
    return !!this.db.prepare('SELECT 1 FROM stations WHERE id=?').get(id);
  }
  prune(now = Date.now()) {
    this.db
      .prepare('DELETE FROM readings WHERE fetched_at<?')
      .run(now - 7 * 86400000);
  }
  getMeta(key) {
    const row = this.db
      .prepare('SELECT value FROM metadata WHERE key=?')
      .get(key);
    return row ? JSON.parse(row.value) : null;
  }
  setMeta(key, value) {
    this.db
      .prepare(
        'INSERT INTO metadata VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value',
      )
      .run(key, JSON.stringify(value));
  }
  close() {
    this.db.close();
  }
}
