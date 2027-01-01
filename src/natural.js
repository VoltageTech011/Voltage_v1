// Turns "Voltage ping" or "Voltage what's the weather in Lagos" into a command line (without the prefix).
const menus = require("./menus");
const moderation = require("./moderation");
const games = require("./games");
const helpdesk = require("./helpdesk");
const { parseWhen } = require("./when");
// Listed here so this file doesn't pull in the AI modules.
const SOCIAL = ["tell", "schedule", "scheduled", "unschedule", "birthday", "birthdays", "creategc", "catchup", "watch",
    "unwatch", "watching", "autotyping", "find", "changelog", "new", "tutorial", "health", "settings", "why", "top", "disable", "enable", "permit", "pause", "resume", "delete", "pdf", "merge", "split", "compress", "qr", "fx", "wa", "cv", "short", "links", "page", "pages", "delpage", "monitor", "form", "forms", "fill", "results", "render", "git", "hook", "downalert", "fix", "q", "pick", "countdown", "wrapped", "handle", "handles", "niche", "stats", "ideas", "tracker", "where", "phonelocate", "phonelink", "setmode", "shorturl", "currency", "crypto", "qrcode", "npmsearch",
    "encrypt", "decrypt", "passgen", "passwordcheck", "hashfile", "fileinfo", "metaclean", "hash", "uuid", "wiki", "news", "movie", "anime", "lyrics", "ip", "dns", "whois", "defineurl",
    "github", "repo", "githubuser", "npm", "npmview", "json", "base64", "regex", "html", "js", "api", "http", "uptime", "expandurl", "logs", "diagnostics", "sessions", "logout", "blocklist", "tsticker", "addsticker", "stickers", "clearstickers", "toimg", "tomp3", "usage", "backup", "restore", "dmwelcome", "rage", "calm", "introduce", "members", "iam", "forgetme", "autoslow", "say", "vn", "translate", "giveaway", "join", "draw", "gcstats"];

const ALL = new Set([...menus.usage.map(u => u[0]), ...menus.MENU_COMMANDS, ...moderation.NAMES, ...games.NAMES,
    "help", "afk", "back", "ask", "ai", "chat", "gpt", "rps", ...SOCIAL]);

// Safe to run from a bare "voltage <word>".
const PLAIN = new Set([...menus.MENU_COMMANDS, "premium", "score", "help", "ping", "status", "about", "owner", "whoami", "mode",
    "privacy", "permissions", "afk", "trivia", "riddle", "guess", "hangman", "tictactoe", "coinflip", "dice",
    "joke", "fact", "quote", "dare", "wyr", "daily", "balance", "profile", "leaderboard", "sticker", "scan",
    "checklink", "analyze", "ocr", "summarize", "transcribe", "contacts", "streak", "vault", "capsule", "judge",
    "rules", "staff", "warnings", "audit", "blacklist", "tagall", "groupopen", "groupclose", "lock", "unlock",
    "wrapped", "handles", "news", "logs", "diagnostics", "uuid", "passgen", "sessions", "compress", "pdf", "cv", "links", "forms", "pages", "changelog", "tutorial", "health", "settings", "pause", "resume", "blocklist", "block", "unblock", "usage", "backup", "toimg", "tomp3", "catchup", "scheduled", "birthdays", "watching", "gcstats", "join", "draw", "introduce", "members", "forgetme"]);

const NAMES_OF = { analyse: "analyze", summarise: "summarize", stats: "status", uptime: "status", coins: "balance" };

// Whole-message phrasings only, so ordinary chat is never mistaken for a command.
const RULES = [
    [/^(?:what are |show )?my (?:handles|socials)$/, () => "handles"],
    [/^(?:check |show )?my (tiktok|github|x|twitter|instagram|youtube) (?:stats|analytics)$/, m => "stats " + m[1]],
    [/^(?:suggest|give me) (?:some )?(?:content|post|video)(?: ideas)?(?: (?:for|about) (.{2,60}))?$/, m => "ideas " + (m[1] || "")],
    [/^(?:pick|choose)(?: one)?[: ]+(.{1,200}(?:,| or ).{1,200})$/, m => "pick " + m[1]],
    [/^(?:generate|create|make|draw|imagine) (?:me )?(?:an? )?(?:ai )?(?:image|picture|pic|photo|art|drawing) (?:of |showing )?(.{3,400})$/, m => "imagine " + m[1]],
    [/^(?:save|download) (?:this|that|the) status$/, () => "save"],
    [/^(?:search )?wiki(?:pedia)? (?:for )?(.{2,80})$/, m => "wiki " + m[1]],
    [/^(?:latest )?news (?:about|on) (.{2,60})$/, m => "news " + m[1]],
    [/^is (\S+\.[a-z]{2,}) (?:up|down|working)$/, m => "uptime " + m[1]],
    [/^(?:make |create )?(?:a )?qr(?: code)? (?:for|of) (.{2,300})$/, m => "qr " + m[1]],
    [/^(?:read|scan) (?:this |the )?qr(?: code)?$/, () => "qr"],
    [/^(?:make|turn|convert) (?:this|these|it) (?:into |to )?(?:a )?pdf$/, () => "pdf"],
    [/^compress (?:this|it|that)(?: video| photo| image)?$/, () => "compress"],
    [/^(?:convert )?([\d,.]+ ?(?:usd|ngn|gbp|eur|ghs|btc|eth|usdt|naira|dollars?|pounds?|euros?)) (?:to|in) (usd|ngn|gbp|eur|ghs|btc|eth|usdt|naira|dollars?|pounds?|euros?)$/, m => `fx ${m[1]} ${m[2]}`],
    [/^(?:make|build|create|write) (?:me )?(?:a |my )cv$/, () => "cv"],
    [/^shorten (?:this )?(?:link |url )?(\S+\.\S+)$/, m => "short " + m[1]],
    [/^how (?:do|can) (?:i|you|we) (.{3,60})$/, m => helpdesk.about(m[1]) ? "find " + m[1] : ""],
    [/^(?:help (?:me )?with|explain|what does) \.?([a-z0-9]+)(?: command| do)?$/, m => ALL.has(m[1]) ? "help " + m[1] : ""],
    [/^what(?:'?s| is) new$/, () => "new"],
    [/^what(?:'?s| is) (?:on|turned on|switched on)$|^show settings$/, () => "settings"],
    [/^why (?:did|does) (?:that|it|this) fail(?:ed)?$|^what went wrong$/, () => "why"],
    [/^(?:health|status) check$/, () => "health"],
    [/^delete (?:this|that|it)(?: message)?$/, () => "delete"],
    [/^(disable|enable) (?:the )?\.?([a-z0-9]+)(?: command)?$/, m => ALL.has(m[2]) ? `${m[1]} ${m[2]}` : ""],
    [/^(?:(?:show|list|check) )?(?:me )?(?:my )?(?:block ?list|blocked (?:chats|contacts|numbers|list|people))$|^who (?:have i|did i) block(?:ed)?$/, () => "blocklist"],
    [/^(?:add|save|keep) (?:this|that) sticker$/, () => "addsticker"],
    [/^(?:make|turn|convert) (?:this|it|that)?\s*(?:sticker )?(?:back )?(?:to|into) (?:a |an )?(?:photo|image|picture)$/, () => "toimg"],
    [/^(?:convert (?:this|it|that)?\s*to mp3|extract (?:the )?audio|to mp3)$/, () => "tomp3"],
    [/^(?:make )?(?:a )?sticker (?:that says|saying) (.+)$/, m => "tsticker " + m[1]],
    [/^(?:turn )?auto ?reply (on|off)$/, m => "autoreply " + m[1]],
    [/^(?:turn )?(?:dm )?welcome (?:for (?:new chats|dms?) )?(on|off)$|^dm ?welcome (on|off)$/, m => "dmwelcome " + (m[1] || m[2])],
    [/^(block|unblock) (.{2,30})$/, m => `${m[1]} ${m[2]}`],
    [/^(?:forget me|delete my (?:data|info|details))$/, () => "forgetme"],
    [/^(?:list|show|send|give)(?: me)?(?: all)?(?: of)?(?: the| your)? (?:cmds?|commands?)(?: list)?$|^(?:all )?(?:cmds|commands)$/, () => "menu"],
    [/^what (?:did|have) i miss(?:ed)?(?: here)?$|^catch me up$/, () => "catchup"],
    [/^(?:show )?(?:group|gc) stats$/, () => "gcstats"],
    [/^translate (?:this |it |that )?(?:to|into) ([a-z-]{2,20})$/, m => "translate " + m[1]],
    [/^translate (.+) (?:to|into) ([a-z-]{2,20})$/, m => `translate ${m[2]} ${m[1]}`],
    [/^(?:(?:what(?:'?s| is)|check|test|show) )?(?:the |your |my )?(?:bot'?s? )?(?:ping|speed|latency)(?: speed)?$/, () => "ping"],
    [/^(?:how long (?:have you|you) been (?:up|online|on)|are you (?:online|alive|on|there)|you (?:dey|there|alive|online))$/, () => "status"],
    [/^(?:show |open |send |bring )?(?:me )?(?:the |your )?(?:menu|commands?|command list)$|^what can you do$/, () => "menu"],
    [/^(?:what(?:'?s| is) )?(?:the )?weather (?:like )?(?:in|for|at) ([\p{L} .'-]{2,40}?)(?: today| now)?$/u, m => "weather " + m[1]],
    [/^(?:calculate|calc|solve|what(?:'?s| is)) ([\d\s+\-*/().%^]*\d[\d\s+\-*/().%^]*[+\-*/%^][\d\s+\-*/().%^]+)$/, m => "calc " + m[1]],
    [/^remind me (?:in )?(\d{1,4}) ?(m|h|d)(?:ins?|inutes?|rs?|ours?|ays?)? (?:to )?(.+)$/, m => `remind ${m[1]}${m[2]} ${m[3]}`],
    [/^(?:tell|give) (?:me|us) (?:a |another )?(joke|fact|quote|riddle|dare)$/, m => m[1]],
    [/^(?:flip|toss) (?:a )?coin$/, () => "coinflip"],
    [/^roll (?:a |the )?(?:dice|die)$/, () => "dice"],
    [/^(?:let'?s |make we )?play (trivia|hangman|tic ?tac ?toe|riddle|guess)$/, m => m[1].replace(/ /g, "")],
    [/^(?:what(?:'?s| is) |check |show )?my (balance|coins|profile|rank)$/, m => m[1] === "coins" ? "balance" : m[1] === "rank" ? "profile" : m[1]],
    [/^(?:make|turn) (?:this|it|that) (?:a |into (?:a )?)sticker$|^sticker this$/, () => "sticker"],
    [/^scan (?:this|it|the) ?(?:file)?$/, () => "scan"],
    [/^(?:is (?:this|that) (?:link )?(?:safe|legit|a scam)|check (?:this|that|the) link)$/, () => "checklink"],
    [/^(?:what(?:'?s| is) (?:in )?this (?:picture|photo|image|pic)|(?:analy[sz]e|describe) (?:this|it)(?: picture| photo| image)?)$/, () => "analyze"],
    [/^(?:read|extract) (?:the )?text(?: from this| on this)?$/, () => "ocr"],
    [/^(?:summari[sz]e) (?:this|it|that)$/, () => "summarize"],
    [/^transcribe (?:this|it|that)$|^what (?:did|does) (?:this|the) voice ?note (?:say|said)$/, () => "transcribe"],
    [/^(?:i(?:'?m| am) )?(?:going |gone )?(?:afk|away|brb)(?:[ ,:-]+(.+))?$/, m => "afk " + (m[1] || "")],
    [/^(?:i(?:'?m| am) back)$/, () => "back"],
    [/^(?:go |switch to |turn )?(private|public)(?: mode)?$/, m => m[1]],
    [/^tag (?:all|everyone|everybody)(?: (.+))?$/, m => "tagall " + (m[1] || "")],
    [/^(open|close) (?:the |this )?group$/, m => "group" + m[1]],
    [/^(kick|remove|promote|demote|warn|ban) (@\d+)$/, m => `${m[1] === "remove" ? "kick" : m[1]} ${m[2]}`],
    [/^leave (?:the|this) group$/, () => "leave"],
    [/^ship (.{2,30}?) (?:and|&|\+) (.{2,30})$/, m => `ship ${m[1]} + ${m[2]}`],
    [/^rate (.{2,50})$/, m => "rate " + m[1]],
    [/^(roast|compliment) (@\d+)$/, m => `${m[1]} ${m[2]}`],
    [/^add (\+?[\d ]{8,18})$/, m => "add " + m[1].replace(/\D/g, "")],
    [/^(pidgin|tldr|caption|build|claude) (.{2,})$/, m => `${m[1]} ${m[2]}`],
    [/^(checklink|web) (\S+\.\S+)$/, m => `${m[1]} ${m[2]}`]
];

// Anything whose wording must reach the command untouched.
function worded(body, owner) {
    let m;
    if ((m = /^say (.+)$/is.exec(body))) return "say " + m[1];
    if (owner && (m = /^(?:send )?(?:a )?(?:voice ?note|vn) (?:to|for) (?!me\b)(.+)$/is.exec(body))) return "vnto " + m[1];
    if ((m = /^(?:(?:send (?:me )?)?(?:a )?(?:voice ?note|vn)|(?:reply|answer|talk) (?:me )?(?:with|in) (?:a )?(?:voice|vn)(?: ?note)?)[\s:,]+(.+)$/is.exec(body))) return "vn " + m[1];
    // "Voltage write a leave letter" or "Voltage code a calculator" comes back as a file.
    if (!/^(?:write (?:down|to)\b|(?:write|draft|make|create)(?: me)?(?: an?| my)? (?:cv|resume)\b|(?:make|create) (?:a )?(?:new )?(?:group|gc)\b)/i.test(body)) {
        if ((m = /^(?:code|script|program)(?: me)?(?: an?| the)? (.{3,})$/is.exec(body))) return "code " + m[1];
        if ((m = /^(?:write|draft|compose|create|make|build|generate)(?: me)?(?: an?| the| some)? (.{0,80}?\b(?:script|code|program|website|web ?page|html|css|javascript|python|function)\b.*)$/is.exec(body))) return "code " + m[1];
        if ((m = /^(?:write|draft|compose)(?: me)?(?: an?| the| some)? (.{3,})$/is.exec(body))) return "write " + m[1];
    }
    if (!owner) return null;
    if ((m = /^(?:video )?call (?!me\b|it\b|this\b|that\b)(.{2,300}?)(?: for me)?[.!]*$/i.exec(body))) return `call ${/^video/i.test(body) ? "video " : ""}${m[1]}`;
    if ((m = /^(?:send )?(?:a )?(?:voice ?note|vn) (?:to|for) (.+)$/is.exec(body)) || (m = /^send (.+?) a (?:voice ?note|vn)(?: saying| that)? (.+)$/is.exec(body))) return "vnto " + [m[1], m[2]].filter(Boolean).join(" ");
    if (/^(?!never ?mind)(?:from now on|never|always|don'?t (?:say|talk|call|use|reply|send|type)|stop (?:saying|calling|using|typing))\b.{4,}/i.test(body)) return "learn " + body;
    if (/^(?:where am i(?: now| right now)?|where i dey|where(?:'?s| is| dey) my phone|(?:find|locate|track) my phone|my location)\s*[?!.]*$/i.test(body)) return "phonelocate";
    if (/^(?:go |enter )?(?:rage|insult|savage) mode(?: on)?$/i.test(body)) return "rage on";
    if (/^(?:calm down|chill|rage mode off)$/i.test(body)) return "calm";
    if ((m = /^(?:(?:insult|destroy|violate|finish) (.+)|roast (.+?) (?:very )?(?:deeply|deep|hard|badly|savagely|well well)|roast ((?:this|that) (?:nigga|guy|boy|girl|person|fool|one).*))$/i.exec(body))) {
        const who = (m[1] || m[2] || m[3]).replace(/^(?:(?:this|that) (?:nigga|guy|boy|girl|person|fool|one)|him|her|them)\b/i, "").replace(/\b(?:very )?(?:deeply|hard|badly|savagely|well well)\b/i, "").trim();
        return "rage " + who;
    }
    if ((m = /^(?:create|make|open) (?:a |new |a new )?(?:group|gc)(?: chat)?(?: called| named)? (.+?)(?: with (.+))?$/i.exec(body))) {
        return `creategc ${m[1]} | ${m[2] || ""}`;
    }
    if ((m = /^(?:remember (?:that )?)?(.{1,30}?)(?:'s|’s) birthday is (?:on )?(.+?)$/i.exec(body))) return `birthday ${m[1]} ${m[2]}`;
    if ((m = /^(?:tell|text|message|wish|send) (?!me\b|us\b)(.+)$/is.exec(body))) {
        // "... at 8pm" turns it into a scheduled message.
        const later = /^(.+?) (?:by|at) ((?:tomorrow (?:at )?)?\d{1,2}(?::\d{2})? ?(?:am|pm)?)( tomorrow)?$/is.exec(m[1]);
        const when = later && (later[3] ? "tomorrow " + later[2] : later[2]);
        if (later && parseWhen(when)) return `schedule ${when} ${later[1]}`;
        return "tell " + m[1];
    }
    if ((m = /^schedule (.+)$/is.exec(body))) return "schedule " + m[1];
    return null;
}

function toCommand(text, owner) {
    const called = /^(?:(?:hey|yo|oya|ok|okay)[\s,]+)?voltage\b[\s,:!-]*(.*)$/is.exec(String(text).trim());
    if (!called) return null;
    const raw = called[1].trim().replace(/^(?:(?:abeg|pls|plz|please|can you|could you|help me)[\s,]+)+/i, "");
    if (/^reply for me\b/i.test(raw)) return null;
    const relayed = worded(raw, owner);
    if (relayed) return relayed.trim();
    const body = raw
        .replace(/^(?:(?:abeg|pls|plz|please|can you|could you|help me)[\s,]+)+/i, "")
        .replace(/[\s,]+(?:abeg|pls|plz|please|for me)\b/gi, "")
        .replace(/[?!.\s]+$/, "");
    if (!body || /^reply\b|^(?:stop|off)$/i.test(body)) return null;

    // "voltage .cmd args" or "voltage run cmd args" works for every command.
    const forced = /^(?:\.|(?:run|execute) \.?)(\w+)\s*(.*)$/is.exec(body);
    if (forced && ALL.has(forced[1].toLowerCase())) return `${forced[1].toLowerCase()} ${forced[2]}`.trim();

    const word = body.toLowerCase();
    const plain = NAMES_OF[word] || word;
    if (PLAIN.has(plain)) return plain;

    const lower = body.toLowerCase().replace(/’/g, "'");
    for (const [pattern, build] of RULES) {
        const match = pattern.exec(lower);
        if (!match) continue;
        // Keep the original capitals in the arguments.
        const original = match.map(part => {
            const at = part ? lower.indexOf(part) : -1;
            return at < 0 ? part : body.slice(at, at + part.length);
        });
        original[0] = body;
        original.forEach((part, i) => { if (i && /^(private|public|open|close|kick|remove|promote|demote|warn|ban|roast|compliment|joke|fact|quote|riddle|dare|balance|coins|profile|rank|m|h|d|trivia|hangman|pidgin|tldr|caption|build|claude|checklink|web)$/i.test(part || "")) original[i] = part.toLowerCase(); });
        const line = build(original).trim();
        if (line) return line;
    }
    return null;
}

module.exports = { toCommand, ALL };
