// One command list, several looks. Add a style to STYLES and it gets its own command.
const CATEGORIES = [
    ["GENERAL", "System Control", [
        ["ping", "", "Network response test"], ["status", "", "Live system information"],
        ["about", "", "About this system"], ["owner", "", "Creator information"],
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
    ["BUSINESS", "Voltage Media", [
        ["shop", "", "Packages"], ["order", "number", "Place an order"],
        ["orders", "", "Recent orders (owner)"]]],
    ["FUN", "Entertainment", [["rps", "rock", "Rock Paper Scissors"]]]
];

const map = fn => CATEGORIES.map(fn);

const STYLES = {
    1: m => [
        "╭━━━〔 VOLTAGE SYSTEM 〕", "┃", `┃ Welcome, ${m.user}`, "┃",
        "┃ BOT: VOLTAGE", `┃ OWNER: ${m.owner}`, `┃ VERSION: ${m.version}`,
        `┃ PREFIX: ${m.p}`, `┃ STATUS: ${m.status}`, "┃",
        ...map(([title, , list]) => `┣━━〔 ${title} 〕\n` +
            list.map(([c, , d]) => `┃ • ${m.p}${c}\n┃   ${d}`).join("\n")),
        "╰━━━━━━━━━━━━━━━━━━"
    ].join("\n"),
    2: m => [
        "V O L T A G E", "", `Hello, ${m.user}.`, "",
        ...map(([title, , list]) => `[ ${title} ]\n` + list.map(([c]) => `• ${m.p}${c}`).join("\n") + "\n"),
        `OWNER: ${m.owner}`, `PREFIX: ${m.p}`, `VERSION: ${m.version}`, `STATUS: ${m.status}`
    ].join("\n"),
    3: m => [
        "```", "┌──[ VOLTAGE@WHATSAPP ]", "│", "├─$ SYSTEM_INITIALIZED", "│",
        `├─ USER: ${m.user}`, `├─ OWNER: ${m.owner}`, `├─ VERSION: ${m.version}`,
        `├─ PREFIX: ${m.p}`, `├─ CONNECTION: ${m.status}`, "│",
        ...map(([title, , list]) => `├──[ ${title}_MODULE ]\n` +
            list.map(([c, , d]) => `├─ ${(m.p + c).padEnd(11)}:: ${d.toLowerCase().replace(/[^a-z]+/g, "_").replace(/_$/, "")}`).join("\n") + "\n│"),
        "└──[ END_OF_MENU ]", "```"
    ].join("\n"),
    4: m => [
        "╔════════════════════╗", "       V O L T A G E", " PERSONAL AUTOMATION SYSTEM",
        "╚════════════════════╝", "", `Welcome back, ${m.user}.`, "",
        "┌─ SYSTEM INFORMATION", "│  Name    : VOLTAGE", `│  Version : ${m.version}`,
        `│  Creator : ${m.owner}`, `│  Prefix  : ${m.p}`, `│  Status  : ${m.status}`, "└──────────────", "",
        ...map(([, title, list], i) => `┌─ 0${i + 1} / ${title.toUpperCase()}\n` +
            list.map(([c, a, d]) => `│  *${m.p}${c}*${a ? " " + a : ""}\n│  ${d}`).join("\n") +
            "\n└──────────────\n"),
        "SYSTEM: READY"
    ].join("\n")
};

const render = (style, info) => STYLES[style](info);
const MENU_COMMANDS = ["menu", ...Object.keys(STYLES).map(n => "menu" + n)];
const usage = CATEGORIES.flatMap(c => c[2]);

module.exports = { render, MENU_COMMANDS, usage };
