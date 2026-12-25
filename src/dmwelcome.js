// Greets first-time people in direct chats and asks who they are.
const store = require("./store");
const members = require("./members");
const contacts = require("./contacts");

const bare = jid => String(jid || "").replace(/:\d+(?=@)/, "");
const NOTE = "👋 Hey! I'm *Voltage*, Voltage Lord's digital brother. He'll get back to you.\n\nSo he knows who this is, reply with your *name* and *how you know him*.\n_Example: Daniel, classmate_";
let known = null, saving = Promise.resolve();
let recent = []; // greeting times, to stay well clear of spam

const load = async () => (known ||= new Set(await store.getJson("dmknown", [])));

async function markKnown(ids) {
    const set = await load();
    const fresh = ids.filter(Boolean).map(bare).filter(id => !set.has(id));
    if (!fresh.length) return;
    fresh.forEach(id => set.add(id));
    saving = saving.then(() => store.setJson("dmknown", [...set].slice(-5000))).catch(e => console.error("[Voltage DM]", e.message));
    await saving;
}

const settings = () => store.getJson("dmwelcome", { on: false, note: "" });
const configure = async change => store.setJson("dmwelcome", { ...(await settings()), ...change });

// Handles an incoming direct message. Returns true when it was part of the introduction.
async function incoming({ ids, pushName, text, trusted, reply, alert }) {
    const mine = ids.filter(Boolean).map(bare);
    if (!mine.length || !mine.every(id => /@(s\.whatsapp\.net|lid)$/.test(id))) return false;
    const config = await settings();
    if (!config.on) return false;

    const pending = await store.getJson("dmpending", {});
    const key = mine.find(id => pending[id]);
    if (key) {
        delete pending[key];
        await store.setJson("dmpending", pending);
        const who = members.parse(text);
        const number = mine.find(id => id.endsWith("@s.whatsapp.net"))?.split("@")[0];
        const from = number ? `+${number}` : "number hidden";
        if (who) {
            await members.save(who, mine, null);
            await reply(`Nice to meet you, ${who.name}. I've let him know. 🤝`);
            await alert(`🆕 *New person:* ${who.name} (${who.relation}), ${from}`);
            return true;
        }
        // Whatever they sent instead still reaches him.
        await alert(`🆕 *New chat:* ${String(pushName || "Someone").slice(0, 30)}, ${from}\n${text.slice(0, 300)}`);
        return false;
    }

    const set = await load();
    if (mine.some(id => set.has(id))) return false;
    await markKnown(mine);
    if (trusted || await contacts.find(mine) || await members.find(mine)) return false;

    recent = recent.filter(at => Date.now() - at < 3600000);
    if (recent.length >= 20) return false;
    recent.push(Date.now());
    for (const [id, at] of Object.entries(pending)) if (Date.now() - at > 86400000) delete pending[id];
    for (const id of mine) pending[id] = Date.now();
    await store.setJson("dmpending", pending);
    await reply(config.note || NOTE);
    return true;
}

module.exports = { incoming, markKnown, settings, configure };
