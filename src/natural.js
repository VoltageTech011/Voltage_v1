// Turns "Voltage ping" or "Voltage what's the weather in Lagos" into a command line (without the prefix).
const menus = require("./menus");
const moderation = require("./moderation");
const games = require("./games");

const ALL = new Set([...menus.usage.map(u => u[0]), ...menus.MENU_COMMANDS, ...moderation.NAMES, ...games.NAMES,
    "help", "afk", "back", "ask", "ai", "chat", "gpt", "rps"]);

// Safe to run from a bare "voltage <word>".
const PLAIN = new Set([...menus.MENU_COMMANDS, "help", "ping", "status", "about", "owner", "whoami", "mode",
    "privacy", "permissions", "afk", "trivia", "riddle", "guess", "hangman", "tictactoe", "coinflip", "dice",
    "joke", "fact", "quote", "dare", "wyr", "daily", "balance", "profile", "leaderboard", "sticker", "scan",
    "checklink", "analyze", "ocr", "summarize", "transcribe", "contacts", "streak", "vault", "capsule", "judge",
    "rules", "staff", "warnings", "audit", "blacklist", "tagall", "groupopen", "groupclose", "lock", "unlock"]);

const NAMES_OF = { analyse: "analyze", summarise: "summarize", stats: "status", uptime: "status", coins: "balance" };

// Whole-message phrasings only, so ordinary chat is never mistaken for a command.
const RULES = [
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

function toCommand(text) {
    const called = /^(?:(?:hey|yo|oya|ok|okay)[\s,]+)?voltage\b[\s,:!-]*(.*)$/is.exec(String(text).trim());
    if (!called) return null;
    const body = called[1].trim()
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
        return build(original).trim();
    }
    return null;
}

module.exports = { toCommand, ALL };
