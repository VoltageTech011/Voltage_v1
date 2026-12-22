// One command list, several looks. Add a style to STYLES and it gets its own command.
const CATEGORIES = [
    ["GENERAL", "System Control", [
        ["ping", "", "Network response test"], ["status", "", "Live system information"],
        ["mode", "", "Private or public"], ["private", "", "Only you (owner)"],
        ["public", "", "Open to all (owner)"], ["about", "", "About this system"], ["owner", "", "Creator information"],
        ["whoami", "", "User identification"]]],
    ["AI", "Intelligence", [
        ["voltage", "question", "Ask Voltage AI (also .ask .ai .chat .gpt)"],
        ["claude", "question", "Second AI engine"], ["web", "link", "Summarise a web page"]]],
    ["GROUP", "Group Operations", [
        ["add", "number", "Add a member"], ["kick", "@user", "Remove a member"],
        ["promote", "@user", "Grant admin"], ["demote", "@user", "Revoke admin"],
        ["tagall", "", "Mention everyone"], ["mute", "", "Admins-only chat"],
        ["unmute", "", "Open the chat"], ["welcome", "on/off", "Greet new members"],
        ["antilink", "on/off", "Delete links"]]],
    ["TOOLS", "Utilities", [
        ["setprefix", "symbol", "Change prefix (owner)"], ["calc", "sum", "Calculator"],
        ["weather", "city", "Current weather"], ["sticker", "", "Photo to sticker"],
        ["remind", "10m text", "Set a reminder"]]],
    ["LAB", "Voltage Exclusives", [
        ["tldr", "reply", "Shorten a long message"], ["judge", "argument", "Settle a fight"],
        ["caption", "topic", "Savage TikTok captions"], ["pidgin", "text", "Turn it to Pidgin"],
        ["capsule", "30d text", "Message the future"], ["build", "text", "Log what you built"],
        ["streak", "", "Your build streak"], ["lineup", "4-3-3", "Draw a formation"],
        ["vault", "save/get", "Locked notes (owner)"]]],
    ["BUSINESS", "Voltage Media", [
        ["shop", "", "Packages"], ["order", "number", "Place an order"],
        ["orders", "", "Recent orders (owner)"]]],
    ["FUN", "Entertainment", [["rps", "rock", "Rock Paper Scissors"]]]
];

const map = fn => CATEGORIES.map(fn);

const ICONS = { GENERAL: "⚙️", AI: "🧠", GROUP: "👥", TOOLS: "🛠️", LAB: "🧪", BUSINESS: "💼", FUN: "🎮" };
const owner = m => m.realName ? `${m.realName} (${m.owner})` : m.owner;

const STYLES = {
    1: m => [
        "╭━━━〔 *⚡ VOLTAGE SYSTEM* 〕", "┃", `┃ Welcome, *${m.user}*`, "┃",
        `┃ *BOT:* VOLTAGE`, `┃ *OWNER:* ${owner(m)}`, `┃ *VERSION:* ${m.version}`,
        `┃ *PREFIX:* ${m.p}`, `┃ *MODE:* ${m.mode}`, `┃ *STATUS:* ${m.status} 🟢`, "┃",
        ...map(([title, , list]) => `┣━━〔 ${ICONS[title]} *${title}* 〕\n` +
            list.map(([c, , d]) => `┃ ▸ \`${m.p}${c}\`\n┃    _${d}_`).join("\n")),
        "╰━━━━━━━━━━━━━━━━━━"
    ].join("\n"),
    2: m => [
        "*V O L T A G E* ⚡", "", `Hello, *${m.user}*.`, "",
        ...map(([title, , list]) => `${ICONS[title]} *${title}*\n` + list.map(([c]) => `\`${m.p}${c}\``).join("  ") + "\n"),
        `_${owner(m)}_`, `_Prefix ${m.p} · v${m.version} · ${m.mode} · ${m.status}_`
    ].join("\n"),
    3: m => [
        "```", "┌──[ VOLTAGE@WHATSAPP ]", "│", "├─$ SYSTEM_INITIALIZED", "│",
        `├─ USER: ${m.user}`, `├─ OWNER: ${owner(m)}`, `├─ VERSION: ${m.version}`,
        `├─ PREFIX: ${m.p}`, `├─ MODE: ${m.mode}`, `├─ CONNECTION: ${m.status}`, "│",
        ...map(([title, , list]) => `├──[ ${title}_MODULE ]\n` +
            list.map(([c, , d]) => `├─ ${(m.p + c).padEnd(11)}:: ${d.toLowerCase().replace(/[^a-z]+/g, "_").replace(/_$/, "")}`).join("\n") + "\n│"),
        "└──[ END_OF_MENU ]", "```"
    ].join("\n"),
    4: m => [
        "╔════════════════════╗", "     ⚡ *V O L T A G E* ⚡", " _PERSONAL AUTOMATION SYSTEM_",
        "╚════════════════════╝", "", `Welcome back, *${m.user}*.`, "",
        "┌─ *SYSTEM INFORMATION*", "│  *Name:* VOLTAGE", `│  *Version:* ${m.version}`,
        `│  *Creator:* ${owner(m)}`, `│  *Prefix:* ${m.p}`, `│  *Mode:* ${m.mode}`,
        `│  *Status:* ${m.status} 🟢`, "└──────────────", "",
        ...map(([key, title, list], i) => `┌─ ${ICONS[key]} *0${i + 1} / ${title.toUpperCase()}*\n` +
            list.map(([c, a, d]) => `│  \`${m.p}${c}\`${a ? "  _" + a + "_" : ""}\n│  ${d}`).join("\n") +
            "\n└──────────────\n"),
        "*SYSTEM: READY*"
    ].join("\n")
};

const render = (style, info) => STYLES[style](info);
const MENU_COMMANDS = ["menu", ...Object.keys(STYLES).map(n => "menu" + n)];
const usage = CATEGORIES.flatMap(c => c[2]);

module.exports = { render, MENU_COMMANDS, usage };
