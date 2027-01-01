// One command list, several looks. Add a style to STYLES and it gets its own command.
// Descriptions stay short so no menu line wraps on a phone.
const CATEGORIES = [
    ["GENERAL", "System", [
        ["ping", "", "Speed test"], ["status", "", "Uptime"], ["mode", "", "Current mode"],
        ["afk", "reason", "Away mode"], ["private", "", "Owner only"], ["public", "", "Open to all"], ["about", "", "About Voltage"],
        ["owner", "", "My brother"], ["whoami", "", "Your ID"]]],
    ["AI", "Intelligence", [
        ["voltage", "text", "Ask Voltage"], ["analyze", "", "Read a photo"], ["ocr", "", "Get the text"],
        ["summarize", "", "Shorten a file"], ["transcribe", "", "Voice to text"], ["claude", "text", "Second AI"], ["web", "link", "Summarise page"], ["imagine", "text", "Make a picture"]]],
    ["PREMIUM", "Premium", [
        ["premium", "", "Unlock extras"], ["paid", "", "I've paid"], ["grant", "code", "Unlock someone"],
        ["ungrant", "number", "Lock again"], ["premiumlist", "", "Who has it"]]],
    ["SAFETY", "Safety", [
        ["checklink", "link", "Scam check"], ["scan", "", "Virus scan"],
        ["privacy", "", "Your data"], ["permissions", "", "Who can what"]]],
    ["GROUP", "Group Control", [
        ["add", "number", "Add member"], ["kick", "@user", "Remove member"], ["promote", "@user", "Make admin"],
        ["demote", "@user", "Remove admin"], ["tagall", "", "Mention all"], ["groupopen", "", "All can chat"],
        ["groupclose", "", "Admins only"], ["lock", "", "Lock group info"], ["unlock", "", "Unlock info"]]],
    ["INFO", "Group Info", [
        ["groupname", "text", "Rename group"], ["groupdesc", "text", "New description"], ["invite", "", "Invite link"],
        ["revoke", "", "Reset link"], ["staff", "", "List admins"], ["rules", "", "Show rules"],
        ["setrules", "text", "Set rules"], ["poll", "a|b", "Create poll"], ["quoted", "", "Message info"]]],
    ["MODERATE", "Moderation", [
        ["warn", "@user", "Warn member"], ["warnings", "@user", "Warn history"], ["resetwarn", "@user", "Clear warns"],
        ["ban", "@user", "Remove for good"], ["unban", "@user", "Lift a ban"], ["audit", "", "Activity log"]]],
    ["GUARD", "Auto Guard", [
        ["antilink", "on/off", "Delete links"], ["linkguard", "on/off", "Scam warning"], ["antispam", "on/off", "Stop repeats"],
        ["antiflood", "on/off", "Stop floods"], ["slowmode", "30", "Cooldown"], ["autoclean", "media", "Auto delete"]]],
    ["PEOPLE", "People", [
        ["contacts", "", "People I know"], ["forget", "name", "Remove a person"], ["block", "@user", "Block from bot"],
        ["unblock", "@user", "Unblock"], ["blocklist", "", "Who I blocked"], ["blacklist", "", "Blocked list"], ["whitelist", "add", "Trusted users"]]],
    ["WELCOME", "Welcome", [
        ["welcome", "on/off", "Greet joiners"], ["autowelcome", "text", "Custom welcome"],
        ["goodbye", "on/off", "Farewell note"], ["leave", "", "Exit group"]]],
    ["TOOLS", "Utilities", [
        ["code", "what", "Code as a file"], ["write", "what", "Writing as a file"], ["tourl", "", "Photo to link"], ["device", "", "Android or iOS?"], ["setprefix", "!", "Change prefix"], ["calc", "2+2", "Calculator"], ["weather", "city", "Weather"],
        ["sticker", "", "Photo or video"], ["remind", "10m", "Reminder"]]],
    ["LAB", "Exclusives", [
        ["tldr", "", "Shorten text"], ["judge", "", "Settle a fight"], ["caption", "topic", "TikTok captions"],
        ["pidgin", "text", "To Pidgin"], ["capsule", "3d", "Time capsule"], ["build", "text", "Log your work"],
        ["streak", "", "Build streak"], ["lineup", "4-3-3", "Formation"], ["vault", "", "Secret notes"]]],
    ["SEND", "Send & Schedule", [
        ["tell", "name", "Message someone"], ["schedule", "8pm", "Send later"], ["scheduled", "", "Waiting list"],
        ["unschedule", "1", "Cancel one"], ["birthday", "name", "Save a date"], ["birthdays", "", "All dates"],
        ["say", "text", "Voice note"], ["vn", "question", "Voice answer"], ["translate", "lang", "Any language"]]],
    ["WATCH", "Group Tools", [
        ["catchup", "", "What I missed"], ["gcstats", "", "Group stats"], ["giveaway", "prize", "Start one"],
        ["join", "", "Enter it"], ["draw", "", "Pick winner"], ["watch", "word", "Keyword alert"],
        ["unwatch", "word", "Stop alert"], ["watching", "", "Alert list"], ["autotyping", "on/off", "Show typing"]]],
    ["CREW", "Crew", [
        ["creategc", "name", "New group"],
        ["introduce", "", "Ask the group"], ["iam", "name", "Introduce self"], ["members", "", "Who's who"],
        ["forgetme", "", "Delete my info"], ["autoslow", "on/off", "Flood control"], ["rage", "@user", "No mercy roast"],
        ["calm", "", "End rage mode"], ["dmwelcome", "on/off", "Greet new chats"]]],
    ["MEDIA", "Media & Data", [
        ["tsticker", "text", "Words sticker"], ["addsticker", "", "Save a sticker"], ["stickers", "", "My collection"],
        ["clearstickers", "", "Empty it"], ["toimg", "", "Sticker to photo"], ["tomp3", "", "Video to MP3"],
        ["usage", "", "AI limits"], ["backup", "", "Save my data"], ["restore", "", "Load a backup"]]],
    ["HELP", "Help", [
        ["help", "cmd", "Explain one"], ["find", "words", "Search commands"], ["tutorial", "", "Quick start"],
        ["changelog", "", "History"], ["new", "", "Latest features"], ["health", "", "Bot checkup"],
        ["settings", "", "What is on"], ["why", "", "Last error"], ["top", "", "Most used"]]],
    ["CONTROL", "Control", [["awake", "day", "Stay online"], ["mystyle", "", "Your typing style"], 
        ["autoreply", "on/off", "Unsaved chats"], ["pause", "", "Stop auto replies"], ["resume", "", "Start again"], ["disable", "cmd", "Turn one off"],
        ["enable", "cmd", "Turn it on"], ["permit", "cmd", "Who may use it"], ["delete", "", "Unsend mine"]]],
    ["WEB", "Web Tools", [
        ["pdf", "", "Photos to PDF"], ["merge", "", "Join PDFs"], ["split", "1-3", "Take PDF pages"],
        ["compress", "", "Shrink media"], ["qr", "text", "Make or read QR"], ["fx", "usd ngn", "Live rates"],
        ["wa", "number", "Chat link"], ["cv", "", "Build a CV"]]],
    ["LINKS", "Links & Forms", [
        ["short", "link", "Short link"], ["links", "", "Click counts"], ["page", "words", "Make a web page"],
        ["pages", "", "My pages"], ["monitor", "link", "Watch a page"], ["form", "a|b", "New form"],
        ["fill", "code", "Answer a form"], ["forms", "", "My forms"], ["results", "code", "Form answers"]]],
    ["SECURE", "Privacy Tools", [
        ["encrypt", "pass", "Lock a message"], ["decrypt", "pass", "Unlock a message"], ["passgen", "16", "Strong password"], ["passwordcheck", "text", "Check strength"], ["hashfile", "", "File fingerprint"], ["fileinfo", "", "File details"], ["metaclean", "", "Strip hidden data"], ["hash", "text", "Text hashes"], ["uuid", "", "Random ID"]]],
    ["LOOKUP", "Lookups", [
        ["wiki", "topic", "Wikipedia"], ["news", "topic", "Headlines"], ["movie", "title", "Film info"], ["anime", "title", "Anime info"], ["lyrics", "song", "Song and link"], ["ip", "address", "IP details"], ["dns", "domain", "DNS records"], ["whois", "domain", "Who registered"], ["defineurl", "link", "About a site"]]],
    ["DEV", "Developer", [
        ["github", "words", "Find repos"], ["repo", "o/name", "Repo details"], ["githubuser", "name", "User details"], ["npm", "words", "Find packages"], ["npmview", "name", "Package details"], ["json", "text", "Check JSON"], ["base64", "encode", "Base64"], ["regex", "/x/ text", "Test a pattern"], ["html", "code", "Tidy HTML"]]],
    ["WEBTEST", "Web Tests", [
        ["js", "code", "Explain code"], ["api", "link", "Call an API"], ["http", "link", "Inspect response"], ["uptime", "link", "Is it up?"], ["expandurl", "link", "Reveal short link"]]],
    ["ADMINBOT", "Bot Admin", [
        ["setmode", "public", "Private or public"], ["logs", "", "Recent logs"], ["diagnostics", "", "Deep checkup"], ["sessions", "", "Link status"], ["logout", "confirm", "Unlink the bot"]]],
    ["REMOTE", "Dev Remote", [
        ["render", "list", "Your servers"], ["git", "files", "Your code"], ["hook", "new", "Webhook to chat"], ["downalert", "link", "Site down alert"], ["fix", "", "Explain an error"]]],
    ["CREATOR", "Creator", [
        ["handles", "", "My links"], ["handle", "app name", "Save a handle"], ["stats", "tiktok", "Analytics"], ["ideas", "topic", "Post ideas"], ["niche", "text", "What I post"], ["phonelocate", "", "Where am I"], ["phonelink", "key", "Link my phone"]]],
    ["EXTRAS", "Extras", [
        ["q", "", "Quote sticker"], ["pick", "a, b", "Let it spin"], ["countdown", "a|date", "Days left"], ["wrapped", "", "Month recap"], ["score", "team", "Football scores"]]],
    ["PROFILE", "My WhatsApp", [
        ["setpp", "", "Profile photo"], ["setbio", "text", "Change bio"], ["setname", "text", "Change name"], ["getpp", "@user", "See a photo"],
        ["check", "number", "On WhatsApp?"], ["lastseen", "nobody", "Last seen"], ["ppprivacy", "contacts", "Photo privacy"], ["readreceipts", "off", "Blue ticks"]]],
    ["STATUS", "Status & Calls", [
        ["poststatus", "text", "Post a status"], ["statuses", "", "Recent statuses"], ["save", "1", "Save a status"],
        ["channel", "", "Channels"], ["anticall", "on/off", "Reject calls"], ["autoreact", "on/off", "React to chats"]]],
    ["GROUPPLUS", "Group Extras", [
        ["requests", "", "Join requests"], ["approve", "all", "Let them in"], ["joingc", "link", "Join a group"], ["linkinfo", "link", "Preview a group"],
        ["gcpp", "", "Group photo"], ["addmode", "admins", "Who can add"], ["hidetag", "text", "Silent tag all"], ["sharehistory", "on/off", "History to new members"]]],
    ["SMART", "Smart", [
        ["search", "question", "Live web answer"], ["think", "question", "Think twice"], ["look", "", "Read any file"], ["learn", "rule", "Teach a habit"],
        ["learnt", "", "What I've learnt"], ["teach", "notes", "Save knowledge"], ["kb", "question", "Ask your notes"], ["memory", "", "What I remember"], ["task", "steps", "Do several steps"]]],
    ["REACH", "Reach People", [["call", "name message", "Ring and speak it"], ["vnto", "name text", "Voice note them"], ["answercalls", "on/off", "Answer when AFK"], ["book", "name", "Your contacts"]]],
    ["MUSIC", "Music & TikTok", [["play", "song", "Find a song"], ["tkdl", "link", "Save a TikTok"]]],
    ["GAMES", "Games", [
        ["trivia", "", "Quiz"], ["riddle", "", "Brain teaser"], ["guess", "", "Find the number"],
        ["hangman", "", "Word game"], ["tictactoe", "", "X and O"], ["answer", "x", "Play your move"],
        ["rps", "rock", "Rock paper"], ["coinflip", "", "Heads or tails"], ["dice", "", "Roll a die"]]],
    ["FUN", "Fun", [
        ["joke", "", "Random joke"], ["fact", "", "Random fact"], ["quote", "", "Motivation"],
        ["dare", "", "Get a dare"], ["wyr", "", "Would you rather"], ["ship", "a+b", "Love meter"],
        ["rate", "thing", "Rate it"], ["roast", "@user", "Friendly roast"], ["compliment", "@user", "Say nice"]]],
    ["COINS", "Coins", [
        ["daily", "", "Free coins"], ["balance", "", "Your coins"], ["profile", "", "Your rank"],
        ["gift", "50", "Send coins"], ["leaderboard", "", "Top players"]]]
];

const premium = require("./premium");

// What one person sees: others never see call features, and paid commands show a lock.
const OWNER_ROWS = new Set(["grant", "ungrant", "premiumlist", "anticall"]);
const HIDDEN = new Set(["call", "vnto", "answercalls", "book", "anticall"]);
function view({ guest, unlocked } = {}) {
    if (!guest) return CATEGORIES;
    return CATEGORIES.filter(([key]) => key !== "REACH").map(([key, title, list]) => [key, title,
        list.filter(([c]) => !OWNER_ROWS.has(c))
            .map(([c, a, d]) => [c, a, !unlocked && premium.LOCKED.has(c) ? "🔒 " + d : d])]);
}

const ICONS = { PREMIUM: "⭐", MUSIC: "🎵", GENERAL: "⚙️", AI: "🧠", SAFETY: "🛡️", GROUP: "👥", SMART: "🧠", REACH: "📞", PROFILE: "🪪", STATUS: "📸", GROUPPLUS: "🧩", INFO: "📋", MODERATE: "⚖️", GUARD: "🚧", PEOPLE: "🤝", WELCOME: "👋", GAMES: "🎮", FUN: "🎉", COINS: "🪙", TOOLS: "🛠️", LAB: "🧪", SEND: "📨", WATCH: "📡", HELP: "📘", CONTROL: "🎛️", WEB: "🧰", LINKS: "🔗", SECURE: "🔐", LOOKUP: "🔎", DEV: "💻", WEBTEST: "📶", ADMINBOT: "🧰", REMOTE: "🖥️", CREATOR: "🚀", EXTRAS: "✨", MEDIA: "🎞️", CREW: "👨‍👩‍👦" };
const owner = m => m.realName ? `${m.realName} (${m.owner})` : m.owner;

const STYLES = {
    1: m => [
        "╭───〔 ⚡ *VOLTAGE* ⚡ 〕", `│ 👤 *User:* ${m.user}`, `│ 👑 *Owner:* ${owner(m)}`,
        `│ 🔑 *Prefix:* ${m.p}`, `│ 🔒 *Mode:* ${m.mode}`, `│ 🟢 *Status:* ${m.status}`, `│ 📦 *Version:* ${m.version}`,
        "╰────────────", "",
        ...view(m).map(([title, , list]) => [`╭───〔 ${ICONS[title]} *${title}* 〕`,
            ...list.map(([c, , d]) => `│ \`${m.p}${c}\` ${d}`), "╰────────────", ""].join("\n"))
    ].join("\n"),
    2: m => [
        "⚡ *VOLTAGE* ⚡", `_${m.user} · ${m.mode}_`, "",
        ...view(m).map(([title, , list]) => [`${ICONS[title]} *${title}*`,
            ...list.map(([c]) => `  ▫️ \`${m.p}${c}\``), ""].join("\n")),
        `_${owner(m)}_`
    ].join("\n"),
    3: m => [
        "```", "root@voltage:~$ menu", "", `user   : ${m.user}`, `owner  : ${m.owner}`,
        `mode   : ${m.mode.toLowerCase()}`, `status : ${m.status.toLowerCase()}`, `ver    : ${m.version}`, "",
        ...view(m).map(([title, , list]) => [`[${title}]`,
            ...list.map(([c, , d]) => ` ${(m.p + c).padEnd(11)} ${d.toLowerCase()}`), ""].join("\n")),
        "root@voltage:~$ _", "```"
    ].join("\n"),
    4: m => [
        "╔═══════════════╗", "   ⚡ *V O L T A G E* ⚡", "╚═══════════════╝", "",
        "◆ *SYSTEM PROFILE*", `  ┊ *User:* ${m.user}`, `  ┊ *Creator:* ${owner(m)}`, `  ┊ *Prefix:* ${m.p}`,
        `  ┊ *Mode:* ${m.mode}`, `  ┊ *Status:* ${m.status} 🟢`, `  ┊ *Version:* ${m.version}`, "",
        ...view(m).map(([key, title, list], i) => [`◆ ${ICONS[key]} *${String(i + 1).padStart(2, "0")} · ${title.toUpperCase()}*`,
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

function buttonMenu(p, user, footer, more, who) {
    const rows = view(who).map(([key, title, list]) => ({
        id: `${p}cat ${key.toLowerCase()}`,
        title: `${ICONS[key]} ${title}`,
        description: `${list.length} command(s)`
    }));
    // Nine categories a page; the last row moves to the next one.
    const at = Number(more) || 0;
    const page = rows.slice(at * 9, at * 9 + 9);
    page.push(rows.length > (at + 1) * 9
        ? { id: `${p}cat more${at ? at + 1 : ""}`, title: "➡️ More", description: "More categories" }
        : { id: `${p}menu`, title: "⬅️ Back", description: "First page" });
    return listMessage(`Welcome, ${user}. Pick a category.`, "Open menu", "Categories", page, footer);
}

function categoryMenu(p, wanted, footer, who) {
    const found = view(who).find(([key]) => key === String(wanted).toUpperCase());
    if (!found) return null;
    const [key, title, list] = found;
    const rows = list.map(([c, a, d]) => ({ id: p + c, title: p + c, description: a ? `${d} (${a})` : d }));
    rows.push({ id: `${p}menu`, title: "⬅️ Main menu", description: "All categories" });
    return listMessage(`${ICONS[key]} ${title}: tap a command.`, "Show commands", title, rows, footer);
}

module.exports = { HIDDEN, CATEGORIES, render, MENU_COMMANDS, usage, buttonMenu, categoryMenu };
