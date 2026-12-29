// Chats on Voltage Lord's behalf with people whose number he hasn't saved. On unless switched off.
const store = require("./store");
const book = require("./book");
const contacts = require("./contacts");

const bare = jid => String(jid || "").replace(/:\d+(?=@)/, "");
const AWAY = 6 * 3600000;   // how long it stays out after he types in that chat
const LIMIT = 20;           // replies per person in that time, so bots can't loop it
const counts = new Map();
let state = null, synced = null, warned = false;

const load = async () => (state ||= await store.getJson("autoreply", { on: true, paused: {} }));
const save = () => store.setJson("autoreply", state);

async function configure(on) {
    await load();
    state.on = on;
    if (on) state.paused = {};
    await save();
}

// He replied there himself.
async function stepIn(ids) {
    await load();
    const now = Date.now();
    for (const [id, until] of Object.entries(state.paused)) if (until < now) delete state.paused[id];
    for (const id of ids.filter(Boolean).map(bare)) state.paused[id] = now + AWAY;
    await save();
}

async function eligible({ sock, ids, alert }) {
    if (!(await load()).on) return false;
    const mine = ids.filter(Boolean).map(bare);
    const phone = mine.find(id => id.endsWith("@s.whatsapp.net"));
    // Without the number there's no telling whether he saved it.
    if (!phone || mine.some(id => state.paused[id] > Date.now())) return false;

    // Ask for the whole address book once per start: a half-filled one would miss friends.
    // Shared, so a second message waits for the same sync and can't overtake the first.
    synced ||= book.sync(sock).catch(e => console.error("[Voltage Book]", e.message));
    await synced;
    const saved = await book.search("");
    if (!saved.length) {
        if (!warned) {
            warned = true;
            await alert("⚠️ Auto reply is waiting: I can't see your saved contacts yet, so I might answer your friends as strangers. Send _.book sync_.");
        }
        return false;
    }
    if (saved.some(c => mine.includes(c.jid)) || await contacts.find(mine)) return false;

    const recent = (counts.get(phone) || []).filter(at => Date.now() - at < AWAY);
    if (recent.length >= LIMIT) return false;
    counts.set(phone, [...recent, Date.now()]);
    if (counts.size > 1000) counts.clear();
    // Not awaited: a slow note to him would let their next message overtake this one.
    if (!recent.length) alert(`🤖 I'm replying to +${phone.split("@")[0]} (not saved). Type in that chat and I'll step back.`)
        .catch(e => console.error("[Voltage Auto]", e.message));
    return true;
}

module.exports = { eligible, stepIn, configure, settings: load };
