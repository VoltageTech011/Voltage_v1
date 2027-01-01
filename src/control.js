// Turning things off, checking on the bot, and explaining what went wrong.
const store = require("./store");
const helpdesk = require("./helpdesk");
const brains = require("./brains");
const usage = require("./usage");
const afk = require("./afk");
const rage = require("./rage");

// Keeps the last few errors so ".why" can explain them.
const errors = [];
const original = console.error;
console.error = (...args) => {
    const line = args.map(String).join(" ");
    if (line.startsWith("[Voltage")) {
        errors.push({ at: Date.now(), line: line.slice(0, 300) });
        if (errors.length > 30) errors.shift();
    }
    original(...args);
};

const REASONS = [
    [/429|limit/i, "A free AI limit was reached. It clears by itself, usually within a minute."],
    [/503|timeout|aborted|504/i, "The AI service was busy or too slow. Try again."],
    [/404/, "A service or AI model I asked for no longer exists. This needs a code fix."],
    [/401|403|not-authorized|forbidden/i, "Permission was refused: a key may be wrong, or I'm not admin in that group."],
    [/ENOTFOUND|ECONN|fetch failed|network/i, "A network problem. Try again shortly."],
    [/sharp|ffmpeg|webp|sticker/i, "That photo, video or sticker couldn't be processed."]
];
const explain = line => REASONS.find(([pattern]) => pattern.test(line))?.[1] || "I don't have a simple explanation for this one.";

const PROTECTED = new Set(["help", "menu", "enable", "disable", "permit", "pause", "resume", "setmode"]);
const NAMES = ["find", "changelog", "new", "tutorial", "health", "settings", "why", "top", "disable", "enable", "permit", "pause", "resume", "delete"];

let queue = Promise.resolve();
function update(key, fallback, change) {
    const job = queue.then(async () => {
        const data = await store.getJson(key, fallback);
        await change(data);
        await store.setJson(key, data);
    });
    queue = job.catch(() => {});
    return job;
}

// Says whether this person may run the command now. Returns a reason when not.
async function gate(raw, { owner, senderIsAdmin, isGroup }) {
    const name = helpdesk.canonical(raw);
    const rules = await store.getJson("rules:commands", {});
    const rule = Object.hasOwn(rules, name) ? rules[name] : null;
    if (rule === "off") return `.${name} is switched off.`;
    if (rule === "owner" && !owner) return `Only the owner can use .${name} right now.`;
    if (rule === "admins" && !owner && !(isGroup && await senderIsAdmin())) return `Only group admins can use .${name} right now.`;
    if (helpdesk.table.has(name)) {
        const count = stats => { stats[name] = (stats[name] || 0) + 1; };
        update("cmdstats", {}, count).catch(() => {});
        update("monthstats:" + new Date(Date.now() + 3600000).toISOString().slice(0, 7), {}, count).catch(() => {});
    }
    return null;
}

const paused = async () => await store.get("paused") === "on";
const days = until => Math.ceil((new Date(until) - Date.now()) / 86400000);

async function health() {
    const up = Math.floor(process.uptime() / 60);
    const recent = errors.filter(e => Date.now() - e.at < 3600000).length;
    const left = days(process.env.DB_EXPIRES || "2027-01-21");
    return `🩺 *HEALTH*\n• Up for ${up >= 60 ? `${Math.floor(up / 60)}h ${up % 60}m` : up + "m"}\n• ${await paused() ? "⏸️ Paused" : "▶️ Running"}\n• AI keys: ${brains.available().join(", ") || "none"}\n• Errors in the last hour: ${recent}\n• Database: ${store.moved() ? "new one, no expiry date" : left > 0 ? `expires in ${left} day(s)` : "past its expiry date"}\n\n*AI calls since restart*\n${usage.report() || "None yet."}`;
}

async function settings() {
    const on = async key => await store.get(key) === "on" ? "on" : "off";
    const rules = await store.getJson("rules:commands", {});
    const count = async key => (await store.getJson(key, [])).length;
    const groups = [];
    for (const [key, value] of await store.entries()) {
        if (!key.startsWith("group:")) continue;
        try {
            const features = Object.entries(JSON.parse(value)).filter(([k, v]) => v && !["rules", "autoSlowUntil", "welcomeText"].includes(k) && typeof v !== "object").map(([k]) => k);
            if (features.length) groups.push(features.join(", "));
        } catch {}
    }
    const away = await afk.get();
    return `⚙️ *SETTINGS*\n• Paused: ${await paused() ? "yes" : "no"}\n• Mode: ${await store.get("mode") || process.env.VOLTAGE_MODE || "private"}\n• Auto-chat: ${await count("autochats")} chat(s), ${await count("voicechats")} with voice\n• AFK: ${away ? "on" : "off"}\n• DM welcome: ${(await store.getJson("dmwelcome", {})).on ? "on" : "off"}\n• Auto typing: ${await on("autotyping")}\n• Sticker learning: ${await on("stickerlearn")}\n• Daily backup: ${await store.get("autobackup") === "off" ? "off" : "on"}\n• Watched words: ${(await store.getJson("watch", [])).join(", ") || "none"}\n• Group switches: ${groups.length ? groups.join(" | ") : "none set"}\n• Changed commands: ${Object.entries(rules).map(([k, v]) => `${k} (${v})`).join(", ") || "none"}`;
}

async function run(name, ctx) {
    const { sock, jid, p, owner, isGroup, arg, context, mine, reply, alert } = ctx;
    if (name === "tutorial") return reply(helpdesk.tutorial(p));
    if (name === "changelog") return reply(`🗒️ *CHANGELOG*\n\n${helpdesk.changelog(10, !owner)}`);
    if (name === "new") return reply(`✨ *NEWEST*\n\n${helpdesk.changelog(1, !owner)}`);
    if (name === "find") {
        const found = helpdesk.search(arg, !owner);
        if (!found.length) return reply(`Nothing matches "${arg.slice(0, 40)}". Try ${p}menu`);
        const others = found.slice(1).map(e => `• ${p}${e.name}: ${e.desc}`).join("\n");
        return reply(`${helpdesk.info(found[0].name, p, !owner)}${others ? `\n\n*Also:*\n${others}` : ""}`);
    }
    if (!owner) return reply("Only the owner can use this.");

    // Reports about the bot stay out of groups and other people's chats.
    const secret = async text => {
        if (!isGroup && mine.includes(jid.replace(/:\d+(?=@)/, ""))) return reply(text);
        await alert(text);
        return reply("Sent to your own chat.");
    };
    if (name === "health") return secret(await health());
    if (name === "settings") return secret(await settings());
    if (name === "why") {
        const last = errors.at(-1);
        if (!last) return reply("Nothing has failed since the last restart.");
        const minutes = Math.floor((Date.now() - last.at) / 60000);
        return secret(`🔎 *Last problem* (${minutes}m ago)\n${explain(last.line)}\n\n_${last.line}_`);
    }
    if (name === "top") {
        const stats = Object.entries(await store.getJson("cmdstats", {})).sort((a, b) => b[1] - a[1]);
        const unused = [...helpdesk.table.keys()].filter(c => !stats.some(([n]) => n === c));
        return reply(`📈 *MOST USED*\n${stats.slice(0, 10).map(([n, c], i) => `${i + 1}. ${p}${n}: ${c}`).join("\n") || "Nothing yet."}\n\n*Never used (${unused.length}):* ${unused.slice(0, 25).join(", ")}${unused.length > 25 ? "…" : ""}`);
    }
    if (name === "pause" || name === "resume") {
        await store.set("paused", name === "pause" ? "on" : "off");
        return reply(name === "pause"
            ? `⏸️ *Paused.* I'll ignore everyone but you: no auto replies, greetings, alerts or guards. ${p}resume to continue.`
            : "▶️ Back on.");
    }
    if (name === "delete") {
        if (!context?.stanzaId || !mine.includes(String(context.participant).replace(/:\d+(?=@)/, ""))) {
            return reply(`Reply to one of my messages with ${p}delete`);
        }
        return sock.sendMessage(jid, { delete: { remoteJid: jid, id: context.stanzaId, fromMe: true, ...(isGroup ? { participant: context.participant } : {}) } });
    }

    const [first = "", level = ""] = arg.toLowerCase().split(/\s+/);
    const command = helpdesk.canonical(first.replace(/^\W+/, ""));
    if (PROTECTED.has(command)) return reply(`${p}${command} can't be changed, or you could lock yourself out.`);
    if (!helpdesk.table.has(command)) return reply(`Use ${p}${name} followed by a command name, e.g. ${p}${name} joke${name === "permit" ? " admins" : ""}`);
    if (name === "permit" && !["owner", "admins", "everyone"].includes(level)) return reply(`Use ${p}permit ${command} owner, admins or everyone`);
    const rule = name === "disable" ? "off" : name === "permit" && level !== "everyone" ? level : null;
    await update("rules:commands", {}, rules => { if (rule) rules[command] = rule; else delete rules[command]; });
    if (name === "disable" && command === "rage") rage.stopAll();
    if (name === "disable") return reply(`🚫 ${p}${command} is off. ${p}enable ${command} brings it back.`);
    if (name === "enable") return reply(`✅ ${p}${command} is on.`);
    return reply(level === "everyone"
        ? `${p}${command} is back to its normal rule (${helpdesk.whoCan(command)}).`
        : `🔐 ${p}${command} is now ${level === "owner" ? "only for you" : "for group admins and you"}.`);
}

module.exports = { run, NAMES, gate, paused, explain };
