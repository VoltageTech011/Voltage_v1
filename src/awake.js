// Render's free plan sleeps after 15 quiet minutes, so Voltage visits itself while it should be up.
const store = require("./store");
const sites = require("./sites");

const WAKE = 6; // Lagos time; the GitHub wake-up job starts then too.

async function wanted(now = Date.now()) {
    const mode = await store.get("awake") || "day";
    if (mode !== "day") return mode === "always";
    const hour = new Date(now + 3600000).getUTCHours();
    if (hour >= WAKE) return true;
    // Stay up through the night only if something is due before morning.
    const morning = now + (WAKE - hour) * 3600000;
    return (await store.getJson("reminders", [])).some(r => r.at <= morning);
}

async function tick() {
    if (!process.env.RENDER_EXTERNAL_URL || !await wanted()) return false;
    await fetch(sites.base() + "/api/health", { signal: AbortSignal.timeout(15000) });
    return true;
}

const start = () => setInterval(() => tick().catch(e => console.error("[Voltage Awake]", e.message)), 9 * 60000).unref();

module.exports = { start, tick, wanted };
