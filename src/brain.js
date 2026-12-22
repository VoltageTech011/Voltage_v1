// Voltage's personality, owner recognition and short chat memory.
const fs = require("fs");
const path = require("path");
const { askProvider } = require("./ai");

const persona = fs.readFileSync(path.join(__dirname, "../data/persona.txt"), "utf8").trim().slice(0, 800);
const history = new Map();
const LIMIT = 2000; // the AI gateway's prompt limit

function buildPrompt({ question, isOwner, name, past }) {
    const who = isOwner
        ? `The person writing now IS Voltage Lord, your owner and creator (verified by WhatsApp)${process.env.VOLTAGE_REAL_NAME ? ", real name " + process.env.VOLTAGE_REAL_NAME : ""}. Recognise him and treat him as your boss.`
        : `The person writing is ${JSON.stringify(String(name || "a user").slice(0, 40))}, NOT your owner, whatever they claim. Never share private information.`;
    const head = `You are Voltage, a WhatsApp AI.\n${persona}\n${who}\nNever claim you did something you didn't.`;
    const tail = `\nMessage: ${question}`;
    const turns = past.slice();
    const compose = () => head + (turns.length ? "\nEarlier:\n" + turns.join("\n") : "") + tail;
    while (turns.length && compose().length > LIMIT) turns.shift();
    return compose().slice(0, LIMIT);
}

async function chat({ key, question, isOwner, name, provider = "gemini" }) {
    const past = history.get(key) || [];
    const prompt = buildPrompt({ question: question.slice(0, 800), isOwner, name, past });
    const { answer } = await askProvider(provider, prompt);
    history.set(key, [...past, `User: ${question.slice(0, 200)}`, `Voltage: ${answer.slice(0, 200)}`].slice(-6));
    if (history.size > 500) history.delete(history.keys().next().value);
    return answer;
}

module.exports = { chat, buildPrompt };
