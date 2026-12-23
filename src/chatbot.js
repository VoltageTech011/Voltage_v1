// "Voltage ..." without a prefix, and "Voltage reply for me" auto-chat.
const store = require("./store");
const { chat } = require("./brain");
const contacts = require("./contacts");

const WORD = /\bvoltage\b/i;
const START = /^voltage\b/i;
const ON = /^voltage[\s,:]+reply for me\b/i;
const OFF = /^voltage[\s,:]+(stop|off|stop replying)[.!]*$/i;

const transcripts = new Map();
const usage = new Map();
let enabled = null;

const chats = async () => (enabled ||= new Set(await store.getJson("autochats", [])));

function remember(jid, line) {
    const log = [...(transcripts.get(jid) || []), line.slice(0, 250)].slice(-12);
    transcripts.delete(jid);
    transcripts.set(jid, log);
    if (transcripts.size > 200) transcripts.delete(transcripts.keys().next().value);
}

function tooFast(jid) {
    const now = Date.now();
    const recent = (usage.get(jid) || []).filter(t => now - t < 60000);
    recent.push(now);
    usage.set(jid, recent);
    if (usage.size > 500) usage.clear();
    return recent.length > 15;
}

// Returns true when the message was for Voltage.
async function handle({ jid, text, owner, mode, tagged, isGroup, fromMe, pushName, contact, reply }) {
    if (!text) return false;
    const set = await chats();

    if (owner && (ON.test(text) || OFF.test(text))) {
        const on = ON.test(text);
        on ? set.add(jid) : set.delete(jid);
        await store.setJson("autochats", [...set]);
        await reply(on
            ? `Say less. I've got this chat now. ${jid.endsWith("@g.us") ? "Tag me, reply to me or say *Voltage*." : "Just type."} Send _Voltage stop_ to end it.`
            : "Alright, I'm out of this chat.");
        return true;
    }

    const on = set.has(jid);
    // With auto-chat on, every incoming direct message counts. Groups need a tag, reply or "Voltage".
    const called = on
        ? WORD.test(text) || (!isGroup && !fromMe) || (isGroup && tagged && !owner)
        : START.test(text) && (owner || mode === "public");
    const name = owner ? "Voltage Lord" : contact?.name || String(pushName || "Someone").slice(0, 30);
    const past = transcripts.get(jid) || [];
    if (on || called) remember(jid, `${name}: ${text}`);
    if (!called) return false;
    if (tooFast(jid)) return true;

    try {
        const answer = await chat({
            key: jid, question: `${name}: ${text}`, isOwner: owner, name: contact?.name || pushName,
            about: owner ? await contacts.mentionedIn(text)
                : contact ? `This person is ${contact.name}, Voltage Lord's ${contact.relation}. Greet them like you know that.` : "",
            chatMode: true, transcript: past
        });
        remember(jid, `Voltage: ${answer}`);
        await reply(answer);
    } catch (error) {
        console.error("[Voltage Chat]", error.message);
        if (owner) await reply("My brain no respond. Try again.");
    }
    return true;
}

module.exports = { handle };
