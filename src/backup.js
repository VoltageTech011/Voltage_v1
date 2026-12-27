// Saves everything except the WhatsApp login to one file, and puts it back.
const store = require("./store");

// Sticker files are left out to keep the backup small.
const secret = key => key.startsWith("auth") || key.startsWith("sticker") || key.startsWith("vault:") || key.startsWith("moved:") || key.startsWith("file:") || key === "files" || key.startsWith("mystyle:") || key.startsWith("chatlog:");

async function make() {
    const data = {};
    for (const [key, value] of await store.entries()) if (!secret(key)) data[key] = value;
    return Buffer.from(JSON.stringify({ voltage: "backup", at: new Date().toISOString(), data }));
}

async function restore(file) {
    let parsed;
    try { parsed = JSON.parse(file.toString("utf8")); } catch {}
    if (parsed?.voltage !== "backup" || typeof parsed.data !== "object") throw new Error("That isn't a Voltage backup file.");
    let count = 0;
    for (const [key, value] of Object.entries(parsed.data)) {
        if (secret(key) || typeof value !== "string") continue;
        await store.set(key, value);
        count++;
    }
    return count;
}

module.exports = { make, restore };
