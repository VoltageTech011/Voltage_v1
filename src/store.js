// Small key/value store. Uses Postgres when DATABASE_URL is set, otherwise local files.
const fs = require("fs/promises");
const path = require("path");

const DIR = path.join(process.cwd(), "database");
let pool = null;
let ready = null;
let queue = Promise.resolve();
let moved = false;

const TABLE = "CREATE TABLE IF NOT EXISTS voltage_kv (k TEXT PRIMARY KEY, v TEXT NOT NULL)";

function connect(url) {
    const { Pool } = require("pg");
    const address = new URL(url);
    // Hosts outside Render's private network need an encrypted connection.
    const outside = address.hostname.includes(".") && !["127.0.0.1", "localhost"].includes(address.hostname);
    address.searchParams.delete("sslmode");
    const made = new Pool({ connectionString: address.href, max: 4, connectionTimeoutMillis: 15000, ...(outside ? { ssl: { rejectUnauthorized: false } } : {}) });
    made.on("error", e => console.error("[Voltage DB]", e.message));
    return made;
}

// Hosted databases such as Supabase also serve tables over a web API. Row security with no
// policies shuts that door; the bot owns the table, so its own access is unchanged.
async function lock(db) {
    try {
        await db.query("ALTER TABLE voltage_kv ENABLE ROW LEVEL SECURITY");
        console.log("[Voltage DB] Table locked against outside access.");
    } catch (error) {
        console.error("[Voltage DB] Could not lock the table:", error.message);
    }
}

// Copies everything to the new database once. The marker stops it ever copying over newer data.
async function move(target, oldUrl) {
    if ((await target.query("SELECT 1 FROM voltage_kv WHERE k = $1", ["moved:done"])).rows.length) return;
    if (!oldUrl) return;
    const source = connect(oldUrl);
    try {
        const rows = (await source.query("SELECT k, v FROM voltage_kv")).rows;
        for (let at = 0; at < rows.length; at += 200) {
            const part = rows.slice(at, at + 200);
            await target.query(
                "INSERT INTO voltage_kv (k, v) SELECT * FROM unnest($1::text[], $2::text[]) ON CONFLICT (k) DO UPDATE SET v = EXCLUDED.v",
                [part.map(r => r.k), part.map(r => r.v)]
            );
        }
        await target.query("INSERT INTO voltage_kv (k, v) VALUES ($1, $2) ON CONFLICT (k) DO NOTHING", ["moved:done", new Date().toISOString()]);
        console.log(`[Voltage] Moved ${rows.length} saved items to the new database.`);
    } finally {
        await source.end().catch(() => {});
    }
}

function init() {
    if (ready) return ready;
    ready = (async () => {
        if (process.env.NEW_DATABASE_URL) {
            let target;
            try {
                target = connect(process.env.NEW_DATABASE_URL);
                await target.query(TABLE);
                await lock(target);
                await move(target, process.env.DATABASE_URL);
                pool = target;
                moved = true;
                return;
            } catch (error) {
                await target?.end().catch(() => {});
                // Carry on with the old database rather than stop working.
                console.error("[Voltage DB] New database not usable:", error.message);
                if (!process.env.DATABASE_URL) throw error;
            }
        }
        if (process.env.DATABASE_URL) {
            pool = connect(process.env.DATABASE_URL);
            await pool.query(TABLE);
        } else {
            await fs.mkdir(DIR, { recursive: true });
            console.log("[Voltage] No DATABASE_URL: data is lost when a Render free service restarts.");
        }
    })().catch(error => {
        ready = null;
        throw error;
    });
    return ready;
}

const file = key => path.join(DIR, encodeURIComponent(key) + ".json");

async function get(key) {
    await init();
    if (pool) {
        const result = await pool.query("SELECT v FROM voltage_kv WHERE k = $1", [key]);
        return result.rows[0]?.v ?? null;
    }
    try {
        return await fs.readFile(file(key), "utf8");
    } catch (error) {
        if (error.code === "ENOENT") return null;
        throw error;
    }
}

async function set(key, value) {
    await init();
    if (pool) {
        await pool.query(
            "INSERT INTO voltage_kv (k, v) VALUES ($1, $2) ON CONFLICT (k) DO UPDATE SET v = $2",
            [key, value]
        );
    } else {
        const write = queue.then(async () => {
            await fs.writeFile(file(key) + ".tmp", value);
            await fs.rename(file(key) + ".tmp", file(key));
        });
        queue = write.catch(() => {});
        await write;
    }
}

async function del(key) {
    await init();
    if (pool) await pool.query("DELETE FROM voltage_kv WHERE k = $1", [key]);
    else await fs.rm(file(key), { force: true });
}

async function delPrefix(prefix) {
    await init();
    if (pool) return void await pool.query("DELETE FROM voltage_kv WHERE starts_with(k, $1)", [prefix]);
    const names = (await fs.readdir(DIR)).filter(n => n.endsWith(".json") && decodeURIComponent(n).startsWith(prefix));
    await Promise.all(names.map(n => fs.rm(path.join(DIR, n), { force: true })));
}

async function getJson(key, fallback) {
    const raw = await get(key);
    return raw === null ? fallback : JSON.parse(raw);
}

const setJson = (key, value) => set(key, JSON.stringify(value));

// Every saved key and value, for backups.
async function entries() {
    await init();
    if (pool) return (await pool.query("SELECT k, v FROM voltage_kv")).rows.map(r => [r.k, r.v]);
    const names = (await fs.readdir(DIR)).filter(n => n.endsWith(".json"));
    return Promise.all(names.map(async n => [decodeURIComponent(n.slice(0, -5)), await fs.readFile(path.join(DIR, n), "utf8")]));
}

module.exports = { get, set, del, delPrefix, getJson, setJson, entries, moved: () => moved };
