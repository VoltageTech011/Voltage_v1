// What Voltage knows about its own commands: what they do, how to use them and when they arrived.
const fs = require("fs");
const path = require("path");
const menus = require("./menus");
const moderation = require("./moderation");

const history = JSON.parse(fs.readFileSync(path.join(__dirname, "../data/history.json"), "utf8"));
const ALIASES = { scores: "score", livescore: "score", image: "imagine", img: "imagine", gen: "imagine", mystatus: "poststatus", where: "phonelocate", tracker: "phonelink", shorturl: "short", currency: "fx", crypto: "fx", qrcode: "qr", npmsearch: "npm", ask: "voltage", ai: "voltage", chat: "voltage", gpt: "voltage", menu1: "menu", menu2: "menu", menu3: "menu", menu4: "menu" };
const canonical = name => ALIASES[name] || name;

const OWNER_ONLY = new Set([...moderation.OWNER, "private", "public", "setprefix", "vault", "afk", "contacts", "forget", "usage",
    "backup", "restore", "addsticker", "stickers", "clearstickers", "tell", "schedule", "scheduled", "unschedule", "birthday",
    "birthdays", "creategc", "catchup", "watch", "unwatch", "watching", "autotyping", "blocklist", "rage", "calm", "sharehistory", "autoreply", "dmwelcome",
    "introduce", "members", "health", "settings", "why", "top", "disable", "enable", "permit", "pause", "resume", "delete",
    "short", "links", "page", "pages", "monitor", "form", "forms", "results",
    "setmode", "logs", "diagnostics", "sessions", "logout",
    "setpp", "setbio", "setname", "getpp", "check", "lastseen", "ppprivacy", "readreceipts", "poststatus", "statuses", "save", "channel", "anticall", "autoreact", "joingc", "linkinfo", "tourl", "learn", "learnt", "teach", "kb", "memory", "task", "call", "vnto", "book", "answercalls", "awake", "mystyle",
    "grant", "ungrant", "premiumlist", "render", "git", "hook", "downalert", "countdown", "wrapped", "handle", "niche", "stats", "ideas", "phonelocate", "phonelink"]);
const ADMIN_ONLY = new Set([...moderation.ADMIN, "giveaway", "draw", "autoslow", "gcstats", "requests", "approve", "gcpp", "addmode", "hidetag"]);
const whoCan = name => OWNER_ONLY.has(name) ? "owner" : ADMIN_ONLY.has(name) ? "admins" : "everyone";

// Example and the other words people use when looking for it.
const MORE = {
    imagine: ["a lion wearing a crown", "generate image picture draw art photo"], setpp: ["(reply to a photo)", "profile picture dp"],
    getpp: ["@user", "profile picture dp"], poststatus: ["good morning", "upload status story post"], save: ["(reply to a status)", "download status story"],
    statuses: ["", "view status story list"], anticall: ["on", "block reject calls"], autoreact: ["on", "emoji reaction automatic"],
    hidetag: ["meeting at 8", "tag everyone silent mention"], joingc: ["https://chat.whatsapp.com/...", "join group link"],
    requests: ["", "pending join approval"], check: ["2348012345678", "number on whatsapp exists"], channel: ["create Voltage News", "newsletter follow"],
    code: ["a python calculator", "program script file copy"], write: ["a leave letter to my manager", "essay letter document file copy"],
    tourl: ["(reply to a photo)", "image upload link url host"], device: ["(reply to a message)", "android ios iphone pc phone type"],
    awake: ["day", "stay online sleep keep alive"], mystyle: ["", "writing style learn sound like me"],
    search: ["dollar to naira today", "live web news price latest"], think: ["a hard maths question", "reason carefully"], look: ["(reply to a file)", "read pdf video voice screenshot error fix"],
    call: ["Daniel", "phone voice video link"], vnto: ["Mum I'm on my way", "voice note send"], teach: ["(reply to a PDF)", "knowledge notes save"], book: ["sync", "contacts saved names"],
    help: ["schedule", "explain command"], find: ["group", "search commands"], disable: ["rage", "turn off command"],
    enable: ["rage", "turn on command"], permit: ["joke admins", "restrict permission who can"], pause: ["", "stop everything quiet emergency"],
    delete: ["(reply to my message)", "remove unsend"], schedule: ["8pm Daniel good evening", "send message later time remind someone"],
    tell: ["Daniel I'm on my way", "send message someone by name"], remind: ["10m call mum", "reminder alarm later"],
    say: ["good night", "voice note speak audio"], vn: ["who is CR7", "voice answer audio"], translate: ["French good morning", "language"],
    sticker: ["(reply to photo or video)", "make sticker"], tsticker: ["no wahala", "text words sticker"],
    addsticker: ["(reply to a sticker)", "save sticker"], toimg: ["(reply to sticker)", "sticker to photo image picture"],
    tomp3: ["(reply to video)", "audio music extract convert"], weather: ["Lagos", "rain temperature"], calc: ["25*4", "math maths"],
    block: ["(reply or number)", "stop someone messaging"], unblock: ["08012345678", "allow again"], kick: ["@user", "remove member"],
    add: ["08012345678", "add member group"], creategc: ["Squad | Daniel", "new group create gc"], introduce: ["", "members know names"],
    iam: ["Daniel, his cousin, 14 May", "introduce myself"], birthday: ["Daniel 14 May", "date"], afk: ["sleeping", "away busy"],
    catchup: ["", "missed summary"], gcstats: ["", "activity active members"], watch: ["giveaway", "alert keyword notify"],
    giveaway: ["1k airtime", "raffle winner"], antilink: ["on", "links spam"], slowmode: ["30", "flood fast"],
    answercalls: ["on", "answer pick up calls when busy away afk"],
    sharehistory: ["on", "group message history new members invite"],
    play: ["turbulence by asake", "song music audio"], tkdl: ["(tiktok link)", "tiktok video download save"],
    premium: ["", "pay price unlock subscribe opay"], paid: ["", "payment confirm"], grant: ["VT1A2B3C", "give premium"],
    ungrant: ["08012345678", "remove premium"], premiumlist: ["", "subscribers"],
    score: ["arsenal", "football live match result fixtures epl ucl"],
    autoreply: ["on", "auto reply unsaved new chats"], dmwelcome: ["on", "greet new chats strangers"], backup: ["", "save data export"], restore: ["(reply to backup)", "import data"],
    scan: ["(reply to file)", "virus malware"], checklink: ["bit.ly/x", "scam phishing safe"], analyze: ["(reply to photo)", "image picture what"],
    ocr: ["(reply to photo)", "read text image"], summarize: ["(reply to file)", "shorten document"], transcribe: ["(reply to voice note)", "voice to text"],
    pdf: ["(reply to a photo)", "scanner images document convert photos"], merge: ["", "combine join pdf documents"],
    split: ["1-3,5", "pdf pages extract"], compress: ["(reply to a video)", "shrink reduce size smaller video photo"],
    qr: ["https://example.com", "code barcode scan"], fx: ["100 usd ngn", "exchange currency crypto price dollar naira convert"],
    wa: ["2348012345678 Hello", "chat link number without saving"], cv: ["", "resume job curriculum vitae"],
    short: ["https://example.com/long", "url shortener link"], page: ["My Links | Hi | TikTok tiktok.com/@me", "website site landing bio invite"],
    monitor: ["example.com/results admission", "watch website change alert"], form: ["RSVP | Name? | Coming?", "survey questions google collect"],
    fill: ["a1b2c3", "answer form"], results: ["a1b2c3", "responses spreadsheet csv"],
    encrypt: ["mypass | secret text", "secret hide protect message"], decrypt: ["mypass (reply)", "read secret"],
    metaclean: ["(reply to a photo)", "remove location exif metadata privacy photo"], passgen: ["20", "generate password"],
    regex: ["/\\d+/g order 45", "regular expression test"], base64: ["encode hello", "encode decode"],
    repo: ["VoltageTech011/Voltage_v1", "github repository"], uptime: ["example.com", "website down check online"],
    expandurl: ["bit.ly/abc", "short link destination reveal"], ip: ["8.8.8.8", "address location network"],
    logout: ["confirm", "unlink disconnect session"],
    render: ["status Voltage_v1", "deploy server logs hosting"], git: ["read src/menus.js", "github repo code commit file"],
    hook: ["new GitHub", "webhook notification receive"], downalert: ["mysite.com", "website down monitor alert"],
    fix: ["(reply to an error)", "bug error debug solve"], handle: ["tiktok yourname", "set social username"],
    handles: ["", "socials tiktok twitter links"], stats: ["tiktok (reply to screenshot)", "analytics followers growth"],
    ideas: ["tiktok", "content post suggest"], phonelocate: ["", "where am i phone location address find track"], phonelink: ["vp_your_device_key", "link phone tracker"],
    q: ["(reply to a message)", "quote sticker"], pick: ["rice, beans or shawarma", "choose decide spin wheel random"],
    countdown: ["Exam | 14 May", "days left until date"], wrapped: ["", "monthly recap summary"],
    rage: ["(reply to someone)", "insult roast hard"], roast: ["@user", "joke tease"], tagall: ["meeting now", "mention everyone"],
    poll: ["Food? | Rice | Beans", "vote"], welcome: ["on", "greet joiners group"], usage: ["", "ai limit quota"]
};

const table = new Map();
for (const [, category, list] of menus.CATEGORIES) {
    for (const [name, args, desc] of list) table.set(name, { name, category, args, desc });
}

function info(raw, p = ".", guest = false) {
    const name = canonical(String(raw).toLowerCase().replace(/^\W+/, ""));
    const entry = table.get(name);
    if (!entry || (guest && menus.HIDDEN.has(name))) return null;
    const example = MORE[name]?.[0] ?? (entry.args || "");
    return `📘 *${p}${name}*: ${entry.desc}\n\n*Example:* \`${p}${name}${example ? " " + example : ""}\`\n*Or say:* _Voltage .${name}_\n*Who:* ${whoCan(name)}\n*Group:* ${entry.category}\n*Added:* ${history.added[name] || "recently"}`;
}

const STOP = new Set(["a", "an", "the", "to", "do", "i", "can", "my", "me", "how", "with", "for", "of", "is", "it", "on", "in", "command", "cmd"]);
function keywords(query) {
    return String(query).toLowerCase().split(/[^a-z0-9]+/).filter(w => w.length > 1 && !STOP.has(w))
        .map(w => w.length > 3 ? w.replace(/(ing|s)$/, "") : w);
}

function search(query, guest = false) {
    const words = keywords(query);
    const scored = [...table.values()].map(e => {
        const text = `${e.desc} ${e.category} ${MORE[e.name]?.[1] || ""}`.toLowerCase().split(/[^a-z0-9]+/);
        const points = words.map(w => e.name === w ? 5 : e.name.includes(w) ? 3 : text.some(t => t.startsWith(w)) ? 2 : 0);
        return { ...e, score: points.reduce((a, b) => a + b, 0), hits: points.filter(Boolean).length };
    });
    return scored.filter(e => e.score && !(guest && menus.HIDDEN.has(e.name))).sort((a, b) => b.score - a.score).slice(0, 6);
}

// True when a spoken "how do I ..." is clearly about one of the commands, not general chat.
function about(query) {
    const [best] = search(query);
    return Boolean(best) && best.score >= 4 && best.hits * 2 >= keywords(query).length;
}

// Edit distance, counting two swapped letters as one mistake.
function distance(a, b) {
    const rows = [Array.from({ length: b.length + 1 }, (_, i) => i)];
    for (let i = 1; i <= a.length; i++) {
        rows[i] = [i];
        for (let j = 1; j <= b.length; j++) {
            rows[i][j] = Math.min(rows[i - 1][j] + 1, rows[i][j - 1] + 1, rows[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
            if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) rows[i][j] = Math.min(rows[i][j], rows[i - 2][j - 2] + 1);
        }
    }
    return rows[a.length][b.length];
}

function suggest(typed, guest = false) {
    if (!/^[a-z]{3,20}$/.test(typed)) return null;
    const [best] = [...table.keys()].filter(n => !guest || !menus.HIDDEN.has(n)).map(name => [name, distance(typed, name)]).sort((a, b) => a[1] - b[1]);
    return best && best[1] > 0 && best[1] <= (typed.length <= 4 ? 1 : 2) ? best[0] : null;
}

// Guests don't hear about the call features.
const changelog = (count = 10, guest = false) => history.changelog
    .map(c => ({ date: c.date, items: guest ? c.items.split("\n").filter(line => !/\bcall/i.test(line)).join("\n") : c.items }))
    .filter(c => c.items.trim()).slice(-count).reverse().map(c => `*${c.date}*\n${c.items}`).join("\n\n");
const latest = () => history.changelog.at(-1);

const tutorial = p => `👋 *VOLTAGE IN 6 STEPS*
1. *${p}menu* shows everything. *${p}help schedule* explains one command.
2. Talk normally: _Voltage what's the weather in Lagos_.
3. Reply to a photo with *${p}sticker*, or to a sticker with *${p}toimg*.
4. In groups, try *${p}trivia*, *${p}daily* and *${p}giveaway*.
5. Owner: _Voltage reply for me_ starts auto-chat, _Voltage stop_ ends it.
6. Owner: *${p}pause* stops every automatic reply. *${p}health* shows how things are.`;

module.exports = { info, search, about, suggest, changelog, latest, tutorial, whoCan, canonical, table, history };
