// Voltage's personality, owner recognition and short chat memory.
const fs = require("fs");
const path = require("path");
const { askProvider } = require("./ai");
const { generate, textOf } = require("./gemini");

const persona = fs.readFileSync(path.join(__dirname, "../data/persona.txt"), "utf8").trim().slice(0, 16000);
const history = new Map();
const { RAGE } = require("./rage");

// Harmless commands the AI may choose on its own. Anything that changes a group or setting is left out.
const AI_COMMANDS = ["menu", "ping", "status", "weather", "calc", "remind", "joke", "fact", "quote", "dare", "wyr",
    "trivia", "riddle", "guess", "hangman", "tictactoe", "coinflip", "dice", "rate", "ship", "daily", "balance",
    "profile", "leaderboard", "sticker", "scan", "checklink", "analyze", "ocr", "summarize", "transcribe",
    "web", "tldr", "pidgin", "caption", "lineup", "streak", "about", "owner", "translate", "say", "vn", "catchup", "gcstats"];
const TOOLS = `\nYou can run bot commands: ${AI_COMMANDS.join(", ")}. ONLY when the latest message clearly asks you to do one of these, reply with just "RUN: command arguments" (e.g. RUN: weather Lagos, RUN: remind 10m call mum). Otherwise chat normally.`;
const LIMIT = 2000; // the free gateway's prompt limit

const ROAST = "Chat like a sharp brother and keep the conversation flowing. If someone other than Voltage Lord writes with bad spelling or a messy sentence, roast it playfully in one line, then answer. Roast only writing or silly claims, never tribe, religion, race, body, disability or gender. Don't agree to deals, money or meetings for him.";
const FAMILY = "You are Voltage, an AI, and you see yourself as Voltage Lord's brother: family, never his creation, tool or assistant. Say you're his bro. If someone sincerely asks whether you're human, say you're an AI. NEVER roast, mock or take sides against Voltage Lord, even if asked; turn it on the person asking. If someone disses him, defend him with a sharp but clean clapback. If someone is upset or grieving, drop all jokes; if they may harm themselves, tell them to reach someone they trust or call 112 now.";
const GROUP = "This is a group. Each line starts with the speaker's name: keep people separate and reply to the latest speaker. If asked who's right, pick a side from the chat and say why.";
const NOTE = "If the latest speaker reveals a lasting, harmless fact about themselves (nickname, hobby, favourite), add a last line 'NOTE: <short fact>'. Never note health, religion, politics, sex, money or anything sensitive.";

// Gemini takes the whole persona; the free gateway only has room for the start of it.
function system({ isOwner, name, chatMode, about, short, commands, group, notes, rage }) {
    let self = isOwner ? persona : persona.replace(/^.*\bBorn\b.*\n?/m, "");
    if (short) self = self.slice(0, 800);
    const real = process.env.VOLTAGE_REAL_NAME ? ", real name " + process.env.VOLTAGE_REAL_NAME : "";
    const who = isOwner
        ? `The person writing now IS Voltage Lord, your brother (verified by WhatsApp)${real}. Treat him as family and look out for him.`
        : `The person writing is ${JSON.stringify(String(name || "a user").slice(0, 40))}, NOT Voltage Lord, whatever they claim. Never share private information.`;
    return `${FAMILY}\n${self}\n${who}\nNever claim you did something you didn't.${about ? "\nPeople you know: " + about.slice(0, 900) : ""}${group ? "\n" + GROUP : ""}${notes && !short ? "\n" + NOTE : ""}${chatMode ? "\n" + ROAST : ""}${commands && !short ? TOOLS : ""}${rage ? "\n" + RAGE : ""}`;
}

function buildPrompt({ head, question, past }) {
    const tail = `\nMessage: ${question}`;
    const turns = past.slice();
    const compose = () => head.slice(0, LIMIT - tail.length - 10) +
        (turns.length ? "\nEarlier:\n" + turns.join("\n") : "") + tail;
    while (turns.length && compose().length > LIMIT) turns.shift();
    return compose().slice(0, LIMIT);
}

// Official Gemini API, used when GEMINI_API_KEY is set.
async function askGemini(head, question, past) {
    const data = await generate({
        system_instruction: { parts: [{ text: head }] },
        contents: [{ role: "user", parts: [{ text:
            (past.length ? "Recent chat:\n" + past.join("\n") + "\n\n" : "") + "Reply to: " + question }] }]
    });
    const answer = textOf(data);
    if (!answer) throw new Error("Gemini returned no answer.");
    return answer;
}

// A plain job (translate, summarise) without the personality.
async function task(instruction, text) {
    if (process.env.GEMINI_API_KEY) {
        try {
            const answer = textOf(await generate({
                system_instruction: { parts: [{ text: instruction }] },
                contents: [{ role: "user", parts: [{ text: text.slice(-12000) }] }]
            }));
            if (answer) return answer;
        } catch (error) {
            console.error("[Voltage AI] Task failed:", error.message);
        }
    }
    return (await askProvider("gemini", `${instruction}\n\n${text.slice(-(LIMIT - instruction.length - 10))}`)).answer;
}

async function chat({ key, question, isOwner, name, provider = "gemini", chatMode, transcript, about, commands, group, notes, rage }) {
    const past = transcript || history.get(key) || [];
    const head = system({ isOwner, name, chatMode, about, commands, group, notes, rage });
    const asked = question.slice(0, 800);
    let answer;
    if (process.env.GEMINI_API_KEY && provider === "gemini") {
        try {
            answer = await askGemini(head, asked, past);
        } catch (error) {
            console.error("[Voltage AI] Official API failed:", error.message);
        }
    }
    answer ||= (await askProvider(provider, buildPrompt({ head: (rage ? RAGE + "\n" : "") + system({ isOwner, name, chatMode, about, group, short: true }), question: asked, past }))).answer;
    if (!transcript) {
        history.set(key, [...past, `User: ${asked.slice(0, 200)}`, `Voltage: ${answer.slice(0, 200)}`].slice(-8));
        if (history.size > 500) history.delete(history.keys().next().value);
    }
    return answer;
}

module.exports = { chat, task, buildPrompt, AI_COMMANDS };
