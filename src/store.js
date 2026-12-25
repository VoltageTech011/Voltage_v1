// Small key/value store. Uses Postgres when DATABASE_URL is set, otherwise local files.
const fs = require("fs/promises");
const path = require("path");

const DIR = path.join(process.cwd(), "database");
let pool = null;
let ready = null;
let queue = Promise.resolve();

function init() {
    if (ready) return ready;
    ready = (async () => {
        if (process.env.DATABASE_URL) {
            const { Pool } = require("pg");
            pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 4 });
            pool.on("error", e => console.error("[Voltage DB]", e.message));
            await pool.query("CREATE TABLE IF NOT EXISTS voltage_kv (k TEXT PRIMARY KEY, v TEXT NOT NULL)");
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

module.exports = { get, set, del, getJson, setJson, entries };
