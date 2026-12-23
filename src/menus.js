// One command list, several looks. Add a style to STYLES and it gets its own command.
// Descriptions stay short so no menu line wraps on a phone.
const CATEGORIES = [
    ["GENERAL", "System", [
        ["ping", "", "Speed test"], ["status", "", "Uptime"], ["mode", "", "Current mode"],
        ["private", "", "Owner only"], ["public", "", "Open to all"], ["about", "", "About Voltage"],
        ["owner", "", "The creator"], ["whoami", "", "Your ID"]]],
    ["AI", "Intelligence", [
        ["voltage", "text", "Ask Voltage"], ["analyze", "", "Read a photo"], ["ocr", "", "Get the text"],
        ["summarize", "", "Shorten a file"], ["transcribe", "", "Voice to text"], ["claude", "text", "Second AI"], ["web", "link", "Summarise page"]]],
    ["SAFETY", "Safety", [
        ["checklink", "link", "Scam check"], ["scan", "", "Virus scan"], ["linkguard", "on/off", "Group link watch"]]],
    ["GROUP", "Group", [
        ["add", "number", "Add member"], ["kick", "@user", "Remove member"], ["promote", "@user", "Make admin"],
        ["demote", "@user", "Remove admin"], ["tagall", "", "Mention all"], ["mute", "", "Admins only"],
        ["unmute", "", "Open chat"], ["welcome", "on/off", "Greet joiners"], ["antilink", "on/off", "Block links"]]],
    ["TOOLS", "Utilities", [
        ["setprefix", "!", "Change prefix"], ["calc", "2+2", "Calculator"], ["weather", "city", "Weather"],
        ["sticker", "", "Photo or video"], ["remind", "10m", "Reminder"]]],
    ["LAB", "Exclusives", [
        ["tldr", "", "Shorten text"], ["judge", "", "Settle a fight"], ["caption", "topic", "TikTok captions"],
        ["pidgin", "text", "To Pidgin"], ["capsule", "3d", "Time capsule"], ["build", "text", "Log your work"],
        ["streak", "", "Build streak"], ["lineup", "4-3-3", "Formation"], ["vault", "", "Secret notes"]]],
    ["FUN", "Games", [["rps", "rock", "Rock paper"]]]
];

const map = fn => CATEGORIES.map(fn);

const ICONS = { SAFETY: "🛡️", GENERAL: "⚙️", AI: "🧠", GROUP: "👥", TOOLS: "🛠️", LAB: "🧪", FUN: "🎮" };
const owner = m => m.realName ? `${m.realName} (${m.owner})` : m.owner;

const STYLES = {
    1: m => [
        "╭───〔 ⚡ *VOLTAGE* ⚡ 〕", `│ 👤 *User:* ${m.user}`, `│ 👑 *Owner:* ${owner(m)}`,
        `│ 🔑 *Prefix:* ${m.p}`, `│ 🔒 *Mode:* ${m.mode}`, `│ 🟢 *Status:* ${m.status}`, `│ 📦 *Version:* ${m.version}`,
        "╰────────────", "",
        ...map(([title, , list]) => [`╭───〔 ${ICONS[title]} *${title}* 〕`,
            ...list.map(([c, , d]) => `│ \`${m.p}${c}\` ${d}`), "╰────────────", ""].join("\n"))
    ].join("\n"),
    2: m => [
        "⚡ *VOLTAGE* ⚡", `_${m.user} · ${m.mode}_`, "",
        ...map(([title, , list]) => [`${ICONS[title]} *${title}*`,
            ...list.map(([c]) => `  ▫️ \`${m.p}${c}\``), ""].join("\n")),
        `_${owner(m)}_`
    ].join("\n"),
    3: m => [
        "```", "root@voltage:~$ menu", "", `user   : ${m.user}`, `owner  : ${m.owner}`,
        `mode   : ${m.mode.toLowerCase()}`, `status : ${m.status.toLowerCase()}`, `ver    : ${m.version}`, "",
        ...map(([title, , list]) => [`[${title}]`,
            ...list.map(([c, , d]) => ` ${(m.p + c).padEnd(11)} ${d.toLowerCase()}`), ""].join("\n")),
        "root@voltage:~$ _", "```"
    ].join("\n"),
    4: m => [
        "╔═══════════════╗", "   ⚡ *V O L T A G E* ⚡", "╚═══════════════╝", "",
        "◆ *SYSTEM PROFILE*", `  ┊ *User:* ${m.user}`, `  ┊ *Creator:* ${owner(m)}`, `  ┊ *Prefix:* ${m.p}`,
        `  ┊ *Mode:* ${m.mode}`, `  ┊ *Status:* ${m.status} 🟢`, `  ┊ *Version:* ${m.version}`, "",
        ...map(([key, title, list], i) => [`◆ ${ICONS[key]} *0${i + 1} · ${title.toUpperCase()}*`,
            ...list.map(([c, a, d]) => `  ┊ \`${m.p}${c}\`${a ? " _" + a + "_" : ""}\n  ┊   ↳ ${d}`), ""].join("\n")),
        "▰▰▰▰▰▰▰▰▰▰ *READY*"
    ].join("\n")
};

const render = (style, info) => STYLES[style](info);
const MENU_COMMANDS = ["menu", ...Object.keys(STYLES).map(n => "menu" + n)];
const usage = CATEGORIES.flatMap(c => c[2]);

// Tappable lists. Each row's id is the command it runs.
const listMessage = (body, buttonText, title, rows, footer) => ({
    list: { title: "⚡ VOLTAGE", body, footer, buttonText, sections: [{ title, rows }] }
});

function buttonMenu(p, user, footer) {
    const rows = CATEGORIES.map(([key, title, list]) => ({
        id: `${p}cat ${key.toLowerCase()}`,
        title: `${ICONS[key]} ${title}`,
        description: `${list.length} command(s)`
    }));
    return listMessage(`Welcome, ${user}. Pick a category.`, "Open menu", "Categories", rows, footer);
}

function categoryMenu(p, wanted, footer) {
    const found = CATEGORIES.find(([key]) => key === String(wanted).toUpperCase());
    if (!found) return null;
    const [key, title, list] = found;
    const rows = list.map(([c, a, d]) => ({ id: p + c, title: p + c, description: a ? `${d} (${a})` : d }));
    rows.push({ id: `${p}menu`, title: "⬅️ Main menu", description: "All categories" });
    return listMessage(`${ICONS[key]} ${title}: tap a command.`, "Show commands", title, rows, footer);
}

module.exports = { render, MENU_COMMANDS, usage, buttonMenu, categoryMenu };
