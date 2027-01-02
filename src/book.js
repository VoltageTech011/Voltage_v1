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

// What the last sync actually received, in numbers only.
const seen = { received: 0, named: 0, hidden: 0 };

// WhatsApp often files a contact under a hidden ID (@lid) rather than the number.
async function learn(contacts, lids) {
    await load();
    let changed = false;
    for (const c of contacts || []) {
        seen.received++;
        const name = String(c.name || "").trim().slice(0, 60);
        if (!name) continue;
        seen.named++;
        const ids = [c.phoneNumber, c.id, c.lid].map(bare);
        const hidden = ids.find(id => id.endsWith("@lid"));
        let phone = ids.find(id => id.endsWith("@s.whatsapp.net"));
        if (!phone && hidden && lids) phone = bare(await lids.getPNForLID(hidden).catch(() => null)) || undefined;
        if (!phone && hidden) seen.hidden++;
        // Both are kept, so a saved friend is recognised whichever one a message comes from.
        for (const jid of [phone, hidden]) {
            if (jid && book[jid] !== name && Object.keys(book).length < 10000) { book[jid] = name; changed = true; }
        }
    }
    if (changed) save();
}

// Lower case, without emojis, so "Mum ❤️" is found by "mum".
const plain = text => String(text).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();

async function entries() {
    const all = Object.entries(await load()).map(([jid, name]) => ({ jid, name, key: plain(name) })).filter(e => e.key);
    // A hidden ID is only listed when its number is unknown.
    const numbered = new Set(all.filter(e => !e.jid.endsWith("@lid")).map(e => e.key));
    return all.filter(e => !e.jid.endsWith("@lid") || !numbered.has(e.key));
}

const label = jid => jid.endsWith("@lid") ? "number hidden" : "+" + jid.split("@")[0];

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

const libraryVersion = () => { try { return require("../node_modules/baileys/package.json").version; } catch { return "unknown"; } };

// Asks WhatsApp to send the phone's address book again.
async function sync(sock) {
    Object.assign(seen, { received: 0, named: 0, hidden: 0 });
    await sock.authState.keys.set({ "app-state-sync-version": { critical_unblock_low: null } });
    await sock.resyncAppState(["critical_unblock_low"], true);
    await new Promise(resolve => setTimeout(resolve, 3000));
    const version = (await sock.authState.keys.get?.("app-state-sync-version", ["critical_unblock_low"]))?.critical_unblock_low?.version;
    const total = (await entries()).length;
    console.log(`[Voltage] Contact sync (library ${libraryVersion()}): version ${version || 0}, received ${seen.received}, named ${seen.named}, hidden ${seen.hidden}, saved ${total}.`);
    return total;
}

module.exports = { learn, match, search, sync, label };
