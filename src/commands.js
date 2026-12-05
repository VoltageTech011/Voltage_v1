const fs = require("fs");
const path = require("path");
const { config, saveSettings, DB_DIR } = require("./config");
const { askProvider } = require("./ai");

const VAULT_FILE = path.join(DB_DIR, "vault.json");
const MAX_VAULT_ITEMS = 50;
const MAX_VAULT_LENGTH = 500;
const RATE_LIMIT = 8;           // commands per minute per sender
const startedAt = Date.now();
const rates = new Map();

function readVault() {
    try {
        const data = JSON.parse(fs.readFileSync(VAULT_FILE, "utf8"));
        return Array.isArray(data) ? data.filter(x => typeof x === "string") : [];
    } catch {
        return [];
    }
}

function writeVault(items) {
    fs.mkdirSync(DB_DIR, { recursive: true });
    fs.writeFileSync(VAULT_FILE, JSON.stringify(items));
}

function allowed(sender) {
    const now = Date.now();
    const recent = (rates.get(sender) || []).filter(t => now - t < 60000);
    if (recent.length >= RATE_LIMIT) { rates.set(sender, recent); return false; }
    recent.push(now);
    rates.set(sender, recent);
    if (rates.size > 2000) {
        for (const [key, times] of rates) {
            if (!times.some(t => now - t < 60000)) rates.delete(key);
        }
    }
    return true;
}

function uptime() {
    let s = Math.floor((Date.now() - startedAt) / 1000);
    const d = Math.floor(s / 86400); s %= 86400;
    const h = Math.floor(s / 3600); s %= 3600;
    const m = Math.floor(s / 60);
    return `${d ? d + "d " : ""}${h}h ${m}m`;
}

const AI_COMMANDS = { ai: "gemini", gemini: "gemini", claude: "claude" };

/* Every reply starts with a symbol (never the prefix) so the bot cannot trigger itself. */
const COMMANDS = {
    menu: {
        about: "Show this menu",
        run: ({ p, isOwner }) => {
            const lines = [
                `⚡ *${config.name}* v${config.version}`,
                `Mode: ${config.mode} · Prefix: ${p}`,
                "",
                "*General*",
                `${p}menu · ${p}ping · ${p}status · ${p}about · ${p}owner · ${p}whoami`,
                "",
                "*AI*",
                `${p}ai <question> · ${p}gemini <question> · ${p}claude <question>`
            ];
            if (isOwner) {
                lines.push("", "*Owner*",
                    `${p}setprefix <symbol> · ${p}mode private|public`,
                    `${p}vault add <note> · ${p}vault list · ${p}vault del <number> · ${p}vault clear`);
            }
            return lines.join("\n");
        }
    },
    ping: {
        about: "Check the bot is alive",
        run: ({ received }) => `🏓 Pong! ${Math.max(0, Date.now() - received)} ms`
    },
    status: {
        about: "Bot status",
        run: ({ whatsapp }) => {
            const s = whatsapp.getStatus();
            return `📡 Status: ${s.status}\nUptime: ${uptime()}\nMode: ${config.mode}\nVersion: ${config.version}`;
        }
    },
    about: {
        about: "About Voltage",
        run: () => `⚡ *${config.name}* is a personal multi-device WhatsApp AI bot built by ${config.owner} (Node.js, Express, Baileys). AI replies come from Gemini and Claude.`
    },
    owner: {
        about: "Who built this",
        run: () => `👑 Owner: ${config.owner}`
    },
    whoami: {
        about: "Show who you are to the bot",
        run: ({ senderNumber, isOwner }) => `🪪 You are ${senderNumber || "unknown"}\nRole: ${isOwner ? "owner" : "user"}`
    },
    setprefix: {
        owner: true,
        about: "Change the command prefix",
        run: ({ args }) => {
            const next = (args[0] || "").trim();
            if (!next || next.length > 3 || /[\w\s]/.test(next)) {
                return "⚠️ Give a symbol of 1-3 characters, e.g. . ! # $ /";
            }
            config.prefix = next;
            saveSettings();
            return `✅ Prefix is now ${next}`;
        }
    },
    mode: {
        owner: true,
        about: "Switch private/public mode",
        run: ({ args }) => {
            const next = (args[0] || "").toLowerCase();
            if (next !== "private" && next !== "public") {
                return `ℹ️ Mode is ${config.mode}. Use ${config.prefix}mode private or ${config.prefix}mode public`;
            }
            config.mode = next;
            saveSettings();
            return `✅ Mode is now ${next}`;
        }
    },
    vault: {
        owner: true,
        about: "Private notes for the owner",
        run: ({ args }) => {
            const sub = (args[0] || "list").toLowerCase();
            const items = readVault();
            if (sub === "add") {
                const text = args.slice(1).join(" ").trim().slice(0, MAX_VAULT_LENGTH);
                if (!text) return `⚠️ Usage: ${config.prefix}vault add <note>`;
                if (items.length >= MAX_VAULT_ITEMS) return "⚠️ The vault is full. Delete something first.";
                items.push(text);
                writeVault(items);
                return `🔐 Saved as #${items.length}`;
            }
            if (sub === "del" || sub === "delete") {
                const n = parseInt(args[1], 10);
                if (!Number.isInteger(n) || n < 1 || n > items.length) return "⚠️ Give a valid note number.";
                items.splice(n - 1, 1);
                writeVault(items);
                return `🗑️ Deleted note ${n}`;
            }
            if (sub === "clear") { writeVault([]); return "🗑️ Vault cleared."; }
            if (sub === "list") {
                return items.length ? "🔐 *Vault*\n" + items.map((t, i) => `${i + 1}. ${t}`).join("\n") : "🔐 The vault is empty.";
            }
            return `⚠️ Use add, list, del or clear.`;
        }
    }
};

/* returns the text to send back, or null to stay silent */
async function handleCommand(ctx) {
    const { text, whatsapp } = ctx;
    const p = config.prefix;
    if (typeof text !== "string" || !text.startsWith(p)) return null;

    const body = text.slice(p.length).trim();
    if (!body) return null;
    const parts = body.split(/\s+/);
    const name = parts[0].toLowerCase();
    const args = parts.slice(1);

    const isAi = Object.prototype.hasOwnProperty.call(AI_COMMANDS, name);
    const cmd = Object.prototype.hasOwnProperty.call(COMMANDS, name) ? COMMANDS[name] : null;
    if (!cmd && !isAi) return null;

    if (config.mode === "private" && !ctx.isOwner) return null;
    if (cmd && cmd.owner && !ctx.isOwner) return "⛔ That command is for the owner only.";
    if (!allowed(ctx.sender)) return "⏳ Slow down a little, try again in a minute.";

    if (isAi) {
        const question = args.join(" ").trim();
        if (!question) return `⚠️ Usage: ${p}${name} <your question>`;
        try {
            const result = await askProvider(AI_COMMANDS[name], question.slice(0, 1500));
            return `🤖 ${result.answer}`.slice(0, 3500);
        } catch (error) {
            return `⚠️ AI is unavailable right now: ${error.message}`;
        }
    }

    try {
        return await cmd.run({ ...ctx, p, args, whatsapp });
    } catch (error) {
        console.error(`[Voltage] Command ${name} failed:`, error.message);
        return "⚠️ That command failed. Try again.";
    }
}

function extractText(message) {
    const m = message?.message;
    if (!m) return "";
    const inner = m.ephemeralMessage?.message || m.viewOnceMessage?.message || m;
    return (
        inner.conversation ||
        inner.extendedTextMessage?.text ||
        inner.imageMessage?.caption ||
        inner.videoMessage?.caption ||
        ""
    );
}

module.exports = { handleCommand, extractText, COMMANDS };
