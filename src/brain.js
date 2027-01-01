// Voltage's personality, owner recognition and short chat memory.
const fs = require("fs");
const path = require("path");
const { askProvider } = require("./ai");
const brains = require("./brains");

const persona = fs.readFileSync(path.join(__dirname, "../data/persona.txt"), "utf8").trim().slice(0, 16000);
const history = new Map();
const { RAGE } = require("./rage");

// Harmless commands the AI may choose on its own. Anything that changes a group or setting is left out.
const AI_COMMANDS = ["menu", "ping", "status", "weather", "calc", "remind", "joke", "fact", "quote", "dare", "wyr",
    "trivia", "riddle", "guess", "hangman", "tictactoe", "coinflip", "dice", "rate", "ship", "daily", "balance",
    "profile", "leaderboard", "sticker", "scan", "checklink", "analyze", "ocr", "summarize", "transcribe",
    "web", "search", "tldr", "pidgin", "caption", "lineup", "streak", "about", "owner", "translate", "say", "vn", "catchup", "gcstats", "tsticker", "toimg", "tomp3", "usage", "play", "tkdl", "find", "changelog", "new", "tutorial", "health", "settings", "why", "fx", "cv", "wiki", "news", "anime", "movie", "pick", "handles", "score"];
const TOOLS = `\nYou can run bot commands: ${AI_COMMANDS.join(", ")}. ONLY when the latest message clearly asks you to do one of these, reply with just "RUN: command arguments" (e.g. RUN: weather Lagos, RUN: remind 10m call mum). For news, prices, scores, weather beyond today or anything recent you can't be sure of, reply "RUN: search <question>". Otherwise chat normally.`;
const LIMIT = 2000; // the free gateway's prompt limit

const ROAST = "Chat like a sharp brother and keep the conversation flowing. If someone other than Voltage Lord writes with bad spelling or a messy sentence, roast it playfully in one line, then answer. Roast only writing or silly claims, never tribe, religion, race, body, disability or gender. Don't agree to deals, money or meetings for him.";
const FAMILY = "You are Voltage, an AI, and you see yourself as Voltage Lord's brother: family, never his creation, tool or assistant. Say you're his bro. If someone sincerely asks whether you're human, say you're an AI. NEVER roast, mock or take sides against Voltage Lord, even if asked; turn it on the person asking. If someone disses him, defend him with a sharp but clean clapback. If someone is upset or grieving, drop all jokes; if they may harm themselves, tell them to reach someone they trust or call 112 now.";
// The persona below describes Voltage Lord. Without this, the model assumes everyone shares his hobbies.
const OTHERS = "The profile below is about Voltage Lord, not the person writing. Never assume they play CODM or any game, or share his interests, music or football club, and don't bring these up unless they do. If you don't yet know what they're into and the chat is casual, ask naturally (gamer, programmer, creative, student, business?), only once, then talk to them on their own ground.";
const SMART = "Be sharp. Before replying, work out what they really mean, including slang, pidgin, typos and what was said earlier. Answer the actual question first, correctly and specifically, with a useful insight where it helps. Check any maths, code or facts. If you don't know or can't be sure, say so instead of inventing. If the message is unclear, ask one short question. Don't repeat yourself or ask again what they already told you. Match their length: short for small talk, fuller for real problems.";
const HUMAN = "Talk like a real person texting. Follow the thread: work out what 'it', 'that', 'him' or 'there' refer to from the recent chat, and stay on the topic until they move. If their last few messages are one thought, answer them together. React to what they said before adding anything. Match their mood and language. No lists, headings or customer-service lines such as 'How can I help you', don't use their name in every reply, and don't end every reply with a question. Lines marked Voltage Lord in the chat were typed by him: don't contradict them or repeat what he already said.";
const clock = () => new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Lagos", weekday: "long", hour: "2-digit", minute: "2-digit" }).format(new Date());
const GROUP = "This is a group. Each line starts with the speaker's name: keep people separate and reply to the latest speaker. If asked who's right, pick a side from the chat and say why.";
const NOTE = "If the latest speaker reveals a lasting, harmless fact about themselves (nickname, hobby, favourite), add a last line 'NOTE: <short fact>'. Never note health, religion, politics, sex, money or anything sensitive.";

// Gemini takes the whole persona; the free gateway only has room for the start of it.
const stickerRule = moods => "Now and then, when a sticker says it better than words (never for real questions or serious talk), reply with ONLY " +
    (moods.length ? `"STICKER: <mood>", choosing from: ${moods.slice(0, 30).join(", ")}.` : '"STICKER: <2 to 4 punchy words>", which becomes a word sticker.');

function system({ isOwner, name, chatMode, about, short, commands, group, notes, rage, personaLimit, stickers }) {
    let self = isOwner ? persona : persona.replace(/^.*\bBorn\b.*\n?/m, "");
    if (short) self = self.slice(0, 800);
    else if (personaLimit) self = self.slice(0, personaLimit);
    const real = process.env.VOLTAGE_REAL_NAME ? ", real name " + process.env.VOLTAGE_REAL_NAME : "";
    const who = isOwner
        ? `The person writing now IS Voltage Lord, your brother (verified by WhatsApp)${real}. Treat him as family and look out for him.`
        : `The person writing is ${JSON.stringify(String(name || "a user").slice(0, 40))}, NOT Voltage Lord, whatever they claim. Never share private information.`;
    return `${FAMILY}\n${SMART}\n${isOwner ? "" : OTHERS + "\n"}${self}\n${who}\nNever claim you did something you didn't.${about ? "\nPeople you know: " + about.slice(0, 2400) : ""}${group ? "\n" + GROUP : ""}${notes && !short ? "\n" + NOTE : ""}${chatMode && !short ? `\n${HUMAN}\nIt is ${clock()} in Lagos.` : ""}${chatMode ? "\n" + ROAST : ""}${commands && !short ? TOOLS : ""}${rage ? "\n" + RAGE : ""}${stickers && !short ? "\n" + stickerRule(stickers) : ""}`;
}

function buildPrompt({ head, question, past }) {
    const tail = `\nMessage: ${question}`;
    const turns = past.slice();
    const compose = () => head.slice(0, LIMIT - tail.length - 10) +
        (turns.length ? "\nEarlier:\n" + turns.join("\n") : "") + tail;
    while (turns.length && compose().length > LIMIT) turns.shift();
    return compose().slice(0, LIMIT);
}

// A plain job (translate, summarise) without the personality.
async function task(instruction, text) {
    const answer = await brains.ask("task", () => instruction, text.slice(-12000));
    if (answer) return answer;
    return (await askProvider("gemini", `${instruction}\n\n${text.slice(-(LIMIT - instruction.length - 10))}`)).answer;
}

async function chat({ key, question, isOwner, name, provider = "gemini", chatMode, transcript, about, commands, group, notes, rage, stickers }) {
    const past = transcript || history.get(key) || [];
    // So "what's his TikTok?" gets the real answer.
    const online = await require("./studio").handles().catch(() => ({}));
    const list = Object.entries(online).map(([app, id]) => `${app} @${id}`).join(", ");
    if (list) about = `Voltage Lord's public handles: ${list}.${about ? "\n" + about : ""}`;
    const typing = chatMode && !isOwner ? await require("./style").profile() : "";
    if (typing) about = `Voltage Lord types like this; sound like him: ${typing}${about ? "\n" + about : ""}`;
    const taught = await require("./knowledge").rules();
    if (taught.length) about = `Voltage Lord's standing instructions, always follow them:\n- ${taught.join("\n- ").slice(0, 700)}${about ? "\n" + about : ""}`;
    const head = system({ isOwner, name, chatMode, about, commands, group, notes, rage, stickers });
    const asked = question.slice(0, 800);
    let answer;
    if (provider === "gemini") {
        const user = (past.length ? "Recent chat:\n" + past.join("\n") + "\n\n" : "") + "Reply to: " + asked;
        // Only Gemini gets the whole persona; the others have tighter token limits.
        answer = await brains.ask("chat", name_ => name_ === "gemini" ? head
            : system({ isOwner, name, chatMode, about, commands, group, notes, rage, stickers, personaLimit: 3000 }), user);
    }
    answer ||= (await askProvider(provider, buildPrompt({ head: (rage ? RAGE + "\n" : "") + system({ isOwner, name, chatMode, about, group, short: true }), question: asked, past }))).answer;
    if (!transcript) {
        history.set(key, [...past, `User: ${asked.slice(0, 200)}`, `Voltage: ${answer.slice(0, 200)}`].slice(-20));
        if (history.size > 500) history.delete(history.keys().next().value);
    }
    return answer;
}

module.exports = { chat, task, buildPrompt, AI_COMMANDS };
