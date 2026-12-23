// Away mode: tells people you're busy and reports who looked for you.
const store = require("./store");

const told = new Map();

const get = () => store.getJson("afk", null);

async function start(reason) {
    told.clear();
    await store.setJson("afk", { since: Date.now(), reason: reason.slice(0, 200), pings: [] });
}

function ago(since) {
    const minutes = Math.floor((Date.now() - since) / 60000);
    if (minutes < 1) return "less than a minute";
    if (minutes < 60) return `${minutes}m`;
    return `${Math.floor(minutes / 60)}h ${minutes % 60}m`;
}

// Records the ping. Returns the notice, or null if this chat was told recently.
async function ping(jid, name) {
    const state = await get();
    if (!state) return null;
    state.pings = [...state.pings, String(name || "Someone").slice(0, 30)].slice(-100);
    await store.setJson("afk", state);
    if (Date.now() - (told.get(jid) || 0) < 600000) return null;
    told.set(jid, Date.now());
    return `💤 *Voltage Lord is AFK*${state.reason ? `\n${state.reason}` : ""}\n_Away for ${ago(state.since)}. He'll see your message._`;
}

// Ends away mode. Returns the summary, or null if it wasn't on.
async function stop() {
    const state = await get();
    if (!state) return null;
    await store.setJson("afk", null);
    const counts = {};
    for (const name of state.pings) counts[name] = (counts[name] || 0) + 1;
    const list = Object.entries(counts).map(([name, n]) => `• ${name}${n > 1 ? ` ×${n}` : ""}`).join("\n");
    return `👋 *Welcome back.* You were away ${ago(state.since)}.\n${list ? "Looked for you:\n" + list : "Nobody looked for you."}`;
}

module.exports = { get, start, stop, ping };
