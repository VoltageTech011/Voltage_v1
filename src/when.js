// Reads times like "in 2h", "8pm", "tomorrow 7:30am" or "25/12 12am" in Lagos time (UTC+1).
const OFFSET = 3600000;
const PATTERN = /^(?:in (\d{1,4}) ?(m|h|d)(?:ins?|inutes?|rs?|ours?|ays?)?|(?:(today|tomorrow|\d{1,2}\/\d{1,2})(?: at)? )?(\d{1,2})(?::(\d{2}))? ?(am|pm)?)(?=\s|$)/i;

// Returns { at, length } for a time at the start of the text, or null.
function parseWhen(text, now = Date.now()) {
    const m = PATTERN.exec(text);
    if (!m) return null;
    if (m[1]) return { at: now + Number(m[1]) * { m: 60000, h: 3600000, d: 86400000 }[m[2].toLowerCase()], length: m[0].length };

    // A bare number isn't a time: it needs am/pm or minutes.
    if (!m[6] && !m[5]) return null;
    let hour = Number(m[4]);
    const minute = Number(m[5] || 0);
    if (m[6]) {
        if (hour < 1 || hour > 12) return null;
        hour = (hour % 12) + (m[6].toLowerCase() === "pm" ? 12 : 0);
    }
    if (hour > 23 || minute > 59) return null;

    const local = new Date(now + OFFSET);
    let year = local.getUTCFullYear(), month = local.getUTCMonth(), day = local.getUTCDate();
    const dated = m[3]?.includes("/");
    if (dated) {
        [day, month] = m[3].split("/").map(Number);
        month -= 1;
        const check = new Date(Date.UTC(year, month, day));
        if (check.getUTCMonth() !== month || check.getUTCDate() !== day) return null;
    }
    let at = Date.UTC(year, month, day, hour, minute) - OFFSET;
    if (m[3]?.toLowerCase() === "tomorrow") at += 86400000;
    else if (at <= now) {
        if (dated) at = Date.UTC(year + 1, month, day, hour, minute) - OFFSET;
        else if (!m[3]) at += 86400000;
        else return null;
    }
    return { at, length: m[0].length };
}

const show = at => new Date(at + OFFSET).toISOString().slice(0, 16).replace("T", " ");

module.exports = { parseWhen, show, OFFSET };
