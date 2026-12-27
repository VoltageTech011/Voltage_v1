// The names Voltage Lord saved on his phone. Only used to find the right number: these are not
// the people he introduced, and Voltage claims no relationship with them.
const store = require("./store");

const bare = jid => String(jid || "").replace(/:\d+(?=@)/, "");
let book = null;
let timer = null;
const load = async () => (book ||= await store.getJson("book:names", {}));

const save = () => {
    timer ||= setTimeout(() => { timer = null; store.setJson("book:names", book).catch(e => console.error("[Voltage Book]", e.message)); }, 4000);
    timer.unref?.();
};

async function learn(contacts) {
    await load();
    let changed = false;
    for (const c of contacts || []) {
        const name = String(c.name || "").trim().slice(0, 60);
        const jid = [c.phoneNumber, c.id].map(bare).find(id => id.endsWith("@s.whatsapp.net"));
        if (name && jid && book[jid] !== name && Object.keys(book).length < 5000) { book[jid] = name; changed = true; }
    }
    if (changed) save();
}

// Lower case, without emojis, so "Mum ❤️" is found by "mum".
const plain = text => String(text).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();

async function entries() {
    return Object.entries(await load()).map(([jid, name]) => ({ jid, name, key: plain(name) })).filter(e => e.key);
}

// The saved name that starts `text`, and what is left after it.
async function match(text) {
    const words = String(text).trim().split(/\s+/);
    const all = await entries();
    for (let n = Math.min(words.length, 6); n >= 1; n--) {
        const wanted = plain(words.slice(0, n).join(" "));
        const found = all.filter(e => e.key === wanted);
        if (found.length) return { found, rest: words.slice(n).join(" ").replace(/^[\s,:]+/, "") };
    }
    // Just a first name is enough when only one saved contact has it.
    const first = plain(words[0] || "");
    return { found: first ? all.filter(e => e.key.split(" ")[0] === first) : [], rest: words.slice(1).join(" ") };
}

async function search(query) {
    const wanted = plain(query);
    return (await entries()).filter(e => !wanted || e.key.includes(wanted)).sort((a, b) => a.key.localeCompare(b.key));
}

// Asks WhatsApp to send the phone's address book again.
async function sync(sock) {
    await sock.authState.keys.set({ "app-state-sync-version": { critical_unblock_low: null } });
    await sock.resyncAppState(["critical_unblock_low"], true);
    await new Promise(resolve => setTimeout(resolve, 3000));
    return Object.keys(await load()).length;
}

module.exports = { learn, match, search, sync };
