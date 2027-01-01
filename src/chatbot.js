// "Voltage ..." without a prefix, and "Voltage reply for me" auto-chat.
const store = require("./store");
const { chat, AI_COMMANDS } = require("./brain");
const contacts = require("./contacts");
const members = require("./members");
const voice = require("./voice");
const stickers = require("./stickers");
const { fromText } = require("./sticker");
const rage = require("./rage");
const memory = require("./memory");
const knowledge = require("./knowledge");

const WORD = /\bvoltage\b/i;
const START = /^voltage\b/i;
// Called anywhere in a sentence: "from the beginning voltage, analyse it well".
// Not as part of a link or handle, and not when it's only a name like "Voltage Lord".
const MENTION = /(?<![\w@./-])voltage(?![\w@-]|[./]\w| +(?:lord|media|tracker)\b)/i;
const ON = /^voltage[\s,:]+reply for me\b/i;
const VOICE = /\b(vn|voice)\b/i;
const INSULT = /\b(mumu|ode|olodo|werey|stupid|useless|fool|foolish|dumb|trash|yeye|idiot|clown)\b/i;
const HIM = /\b(voltage|voltage lord|vl)\b/i;
const SERIOUS = /\b(died|dead|passed away|sad|depressed|crying|heartbroken|hospital|suicide|kill myself|tired of life)\b/i;
const OFF = /^voltage[\s,:]+(stop|off|stop replying)[.!]*$/i;

const transcripts = new Map();
const AI_MAY_RUN = new Set(AI_COMMANDS);
const usage = new Map();
let enabled = null;
let voiced = null;
const upset = new Map(); // chat -> when the owner was last told
const joined = new Map(); // group -> last time Voltage jumped in on its own
const voiceChats = async () => (voiced ||= new Set(await store.getJson("voicechats", [])));

const chats = async () => (enabled ||= new Set(await store.getJson("autochats", [])));

function remember(jid, line) {
    const log = [...(transcripts.get(jid) || []), line.slice(0, 250)].slice(-40);
    transcripts.delete(jid);
    transcripts.set(jid, log);
    if (transcripts.size > 200) transcripts.delete(transcripts.keys().next().value);
    memory.keep(jid, log);
    memory.learn(jid, line.slice(0, 250)).catch(e => console.error("[Voltage Memory]", e.message));
}

// Every direct message is noted, answered or not, so a reply later knows what was going on.
// Held in memory only until Voltage is actually in the chat.
const turns = new Map(); // chat -> messages seen
async function note(jid, name, text) {
    await memory.restore(jid, transcripts);
    const log = [...(transcripts.get(jid) || []), `${name}: ${text}`.slice(0, 250)].slice(-40);
    transcripts.delete(jid);
    transcripts.set(jid, log);
    if (transcripts.size > 200) transcripts.delete(transcripts.keys().next().value);
    bump(jid);
}

function bump(jid) {
    const turn = (turns.get(jid) || 0) + 1;
    turns.set(jid, turn);
    if (turns.size > 500) turns.delete(turns.keys().next().value);
    return turn;
}

// People send a thought in pieces. Wait, and answer only after the last one.
const PAUSE = () => Number(process.env.VOLTAGE_TYPING_WAIT ?? 5000);
async function lastWord(jid) {
    const turn = bump(jid);
    await new Promise(resolve => setTimeout(resolve, PAUSE()));
    return turns.get(jid) === turn;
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
async function handle({ alert, jid, text, owner, mode, tagged, isGroup, fromMe, speaker, quoted, senderIds, reply, speak, sendSticker, run, auto, limit, toVoltage }) {
    if (!text) return false;
    if (owner && !isGroup) bump(jid); // he's in the chat: drop any reply still waiting
    const set = await chats();
    const spoken = await voiceChats();

    if (owner && (ON.test(text) || OFF.test(text))) {
        const on = ON.test(text);
        const vn = on && VOICE.test(text);
        on ? set.add(jid) : set.delete(jid);
        vn ? spoken.add(jid) : spoken.delete(jid);
        await store.setJson("autochats", [...set]);
        await store.setJson("voicechats", [...spoken]);
        await reply(on
            ? `Say less. I've got this chat now${vn ? ", with voice notes" : ""}. ${jid.endsWith("@g.us") ? "Tag me, reply to me or say *Voltage*." : "Just type."} Send _Voltage stop_ to end it.`
            : "Alright, I'm out of this chat.");
        return true;
    }

    // Anyone on the receiving end can end rage mode.
    if (rage.active(jid) && /^(?:voltage[\s,]+)?(?:stop|calm down|chill|e don do|abeg stop)[.!]*$/i.test(text)) {
        rage.stop(jid);
        await reply("Aight, I don calm. ✌️");
        return true;
    }

    const on = set.has(jid) || Boolean(auto);
    let called = on
        ? toVoltage || WORD.test(text) || (!isGroup && !fromMe) || (isGroup && tagged && !owner)
        : (toVoltage || START.test(text) || MENTION.test(text)) && (owner || mode === "public");
    await memory.restore(jid, transcripts);
    const name = owner ? "Voltage Lord" : speaker.name;
    const past = transcripts.get(jid) || [];
    const line = `${name}${quoted ? ` (replying to ${quoted.name}: "${quoted.text.slice(0, 60)}")` : ""}: ${text}`;
    if (on || called || isGroup) remember(jid, line);
    else await note(jid, name, text);

    // In groups it has taken over, Voltage defends its brother and now and then joins the banter.
    let extra = "";
    if (on && isGroup && !owner) {
        if (INSULT.test(text) && (tagged || HIM.test(text))) {
            called = true;
            extra = "\n(This message disses Voltage Lord or you. Defend your brother.)";
        } else if (!called && text.length > 25 && !SERIOUS.test(text) && Date.now() - (joined.get(jid) || 0) > 600000 && Math.random() < 0.12) {
            called = true;
            joined.set(jid, Date.now());
            if (joined.size > 500) joined.clear();
            extra = "\n(Nobody called you. Add one short, fun line only if it really fits. Otherwise reply exactly SKIP.)";
        }
    }
    if (auto && !set.has(jid)) {
        extra = "\n(This person isn't saved in Voltage Lord's phone and you're answering while he's away. Say you're Voltage if it's your first reply, find out who they are and what they need. No roasting. Share nothing private about him, promise nothing for him, and never send money, codes or passwords.)";
    }
    // Someone sounding low in a chat it's handling: Voltage Lord should know.
    if (on && !owner && !isGroup && SERIOUS.test(text) && alert && Date.now() - (upset.get(jid) || 0) > 3600000) {
        upset.set(jid, Date.now());
        if (upset.size > 500) upset.clear();
        await alert(`🫂 *${speaker.name}* sounds upset or has bad news:\n"${text.slice(0, 200)}"\nYou may want to reply yourself.`);
    }
    if (!called) return false;
    if (tooFast(jid)) return true;
    // Calling Voltage in a chat his brother didn't switch on counts toward the free daily chats.
    const over = !on && !owner && limit && await limit();
    if (over) { await reply(over); return true; }
    if (on && !isGroup && !owner && !await lastWord(jid)) return true;

    try {
        let answer = await chat({
            key: jid, question: line + extra, isOwner: owner, name: speaker?.name,
            about: [owner ? await contacts.mentionedIn(text) : speaker.about,
                await memory.summary(jid).then(m => m && "Earlier in this chat: " + m),
                await knowledge.relevant(text, owner, 700).then(n => n && "Voltage Lord's notes: " + n)].filter(Boolean).join("\n"),
            chatMode: true, transcript: on && !isGroup ? (transcripts.get(jid) || []).slice(0, -1) : past, commands: Boolean(run) && !extra, group: isGroup,
            notes: !owner && speaker.known, rage: !owner && rage.active(jid),
            stickers: sendSticker && !spoken.has(jid) ? await stickers.moods() : undefined
        });
        const note = /^\s*NOTE:\s*(.+)$/im.exec(answer);
        if (note) {
            answer = answer.replace(/^\s*NOTE:.*$/gim, "").trim();
            if (!owner && speaker.known) await members.addNote(senderIds, note[1]);
        }
        if (!answer || /^\W*SKIP\W*$/i.test(answer)) return true;
        const pick = /^\s*`?RUN:\s*\.?(\w+)([^\n`]*)/i.exec(answer);
        if (pick) {
            const command = pick[1].toLowerCase();
            if (run && AI_MAY_RUN.has(command)) await run(`${command} ${pick[2].trim()}`.trim());
            else await reply("Say the command itself for that one. Check _.menu_");
            return true;
        }
        const chosen = /^\W*STICKER:\s*([^\n]+)/i.exec(answer);
        if (chosen) {
            const mood = chosen[1].replace(/[`*_"<>]/g, "").trim().slice(0, 40);
            remember(jid, `Voltage: [sticker: ${mood}]`);
            try {
                await sendSticker(await stickers.pick(mood) || await fromText(mood));
            } catch (error) {
                console.error("[Voltage Chat] Sticker failed:", error.message);
                await reply(mood);
            }
            return true;
        }
        remember(jid, `Voltage: ${answer}`);
        if (spoken.has(jid) && answer.length <= 600) {
            try {
                await speak(await voice.speak(answer));
                return true;
            } catch (error) {
                console.error("[Voltage Chat] Voice failed:", error.message);
            }
        }
        await reply(answer);
    } catch (error) {
        console.error("[Voltage Chat]", error.message);
        if (owner) await reply("My brain no respond. Try again.");
    }
    return true;
}

const isOn = async jid => (await chats()).has(jid);

module.exports = { transcripts, handle, isOn };
