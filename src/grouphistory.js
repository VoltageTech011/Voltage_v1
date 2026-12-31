// Gives new members the recent chat, using WhatsApp's own "send message history".
// Only for groups where it's switched on, and only what was said after that.
const store = require("./store");

const KEEP = 50;
const logs = new Map(); // group -> recent messages, encoded
const timers = new Map();
let library = null;
let groups = null;

const key = jid => "chatlog:history:" + jid; // "chatlog:" keys stay out of backups
const enabled = async () => (groups ||= await store.getJson("historygroups", []));

async function configure(jid, on) {
    const list = (await enabled()).filter(g => g !== jid);
    if (on) list.push(jid);
    groups = list;
    await store.setJson("historygroups", list);
    if (!on) { logs.delete(jid); clearTimeout(timers.get(jid)); await store.del(key(jid)); }
}

async function log(jid) {
    if (!logs.has(jid)) logs.set(jid, await store.getJson(key(jid), []));
    return logs.get(jid);
}

async function keep(message, baileys) {
    const jid = message.key?.remoteJid;
    if (baileys) library = baileys;
    if (!library || !message.message || !jid?.endsWith("@g.us") || !(await enabled()).includes(jid)) return;
    const list = await log(jid);
    list.push(Buffer.from(library.proto.WebMessageInfo.encode(message).finish()).toString("base64"));
    list.splice(0, list.length - KEEP);
    // Saved after a pause rather than on every message.
    clearTimeout(timers.get(jid));
    timers.set(jid, setTimeout(() => store.setJson(key(jid), list)
        .catch(e => console.error("[Voltage History]", e.message)), 15000).unref());
}

async function share(sock, event, note, wait = 4000) {
    if (event.action !== "add" || !(await enabled()).includes(event.id)) return;
    const people = event.participants.map(x => (typeof x === "string" ? x : x.id)).filter(Boolean);
    const list = await log(event.id);
    if (!people.length || !list.length || !library) return;
    if (!sock.sendGroupHistory) return note("⚠️ This version of the bot's WhatsApp library can't share history yet.");
    await new Promise(resolve => setTimeout(resolve, wait)); // let the join settle
    try {
        await sock.sendGroupHistory(event.id, people, list.map(x => library.proto.WebMessageInfo.decode(Buffer.from(x, "base64"))));
    } catch (error) {
        console.error("[Voltage History]", error.message);
        await note(`⚠️ I couldn't send the group history: ${error.message}\nI need to be an admin there, unless the group lets members share history.`);
    }
}

module.exports = { keep, share, configure, enabled };
