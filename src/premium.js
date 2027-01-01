// Paid commands. People pay into OPay, send a code, and the owner unlocks them after seeing the money.
const crypto = require("crypto");
const store = require("./store");

const LOCKED = new Set(["imagine", "say", "vn", "think", "search", "look", "cv", "pdf"]);
const NAMES = ["premium", "paid", "grant", "ungrant", "premiumlist"];
const AI_DAILY = 20;
const DAY = 86400000;

const digits = value => String(value || "").replace(/\D/g, "");
const bare = id => String(id || "").replace(/:\d+(?=@)/, "");
const price = () => Number(process.env.VOLTAGE_PREMIUM_PRICE) || 1000;
const today = () => new Date(Date.now() + 3600000).toISOString().slice(0, 10);
const date = at => new Date(at + 3600000).toISOString().slice(0, 10);

const members = () => store.getJson("premium", {});
const requests = () => store.getJson("premiumrequests", {});

// Every way WhatsApp names one person, so a grant follows them across ids.
const keys = ids => [...new Set(ids.filter(Boolean).map(bare))];

async function until(ids) {
    const all = await members();
    return Math.max(0, ...keys(ids).map(id => all[id]?.until || 0));
}
const has = async ids => await until(ids) > Date.now();

const locked = p => `🔒 *Premium*\nThat one is locked. ₦${price().toLocaleString("en-NG")} opens it for 30 days.\nSend *${p}premium* to see how.`;

// False once someone without premium has used up today's free AI chat. Kept in the database,
// so a restart doesn't hand out a fresh twenty.
async function freeChat(who) {
    const day = today();
    const saved = await store.getJson("aiused", {});
    const counts = saved.day === day ? saved.counts : {};
    if ((counts[who] || 0) >= AI_DAILY) return false;
    counts[who] = (counts[who] || 0) + 1;
    await store.setJson("aiused", { day, counts });
    return true;
}
const usedUp = p => `That's your ${AI_DAILY} free AI chats for today. *${p}premium* removes the limit.`;

// One code per person, so a payment can be matched to a chat.
async function codeFor(ids, name) {
    const list = await requests();
    const mine = keys(ids);
    let code = Object.keys(list).find(c => list[c].ids.some(id => mine.includes(id)));
    if (!code) {
        code = "VT" + crypto.randomBytes(3).toString("hex").toUpperCase();
        list[code] = { ids: mine, name: String(name || "friend").slice(0, 40), at: Date.now() };
        const extra = Object.keys(list).slice(0, -500);
        for (const old of extra) delete list[old];
        await store.setJson("premiumrequests", list);
    }
    return code;
}

async function offer(p, ids, name) {
    const paidTill = await until(ids);
    const what = [...LOCKED].map(c => p + c).join(", ");
    const head = `⭐ *VOLTAGE PREMIUM*\n₦${price().toLocaleString("en-NG")} for 30 days\n\n*Opens:* ${what}\n*Plus:* AI chat without the daily limit`;
    const status = paidTill > Date.now() ? `\n\n✅ You're premium till *${date(paidTill)}*. Pay again to add 30 days.` : "";
    const account = digits(process.env.VOLTAGE_OPAY_NUMBER);
    if (!account) return `${head}${status}\n\nPayment isn't set up yet. Message the owner.`;
    const holder = process.env.VOLTAGE_OPAY_NAME ? ` (${process.env.VOLTAGE_OPAY_NAME})` : "";
    return `${head}${status}\n\n*Pay with OPay*\n1. Send ₦${price().toLocaleString("en-NG")} to *${account}*${holder}\n2. Put *${await codeFor(ids, name)}* in the narration\n3. Come back and send *${p}paid*\n\nIt opens once the payment is confirmed.`;
}

const asked = new Map();
async function paid(p, ids, name, alert) {
    const code = await codeFor(ids, name);
    if (Date.now() - (asked.get(code) || 0) < 3600000) return "I've already told the owner. Give him a little time.";
    asked.set(code, Date.now());
    const phone = keys(ids).find(id => id.endsWith("@s.whatsapp.net"));
    await alert(`💰 *Premium payment to check*\n${name || "Someone"}${phone ? " (+" + phone.split("@")[0] + ")" : ""}\nCode: *${code}*\n\nConfirm ₦${price().toLocaleString("en-NG")} in your OPay app first (never from a screenshot), then send:\n${p}grant ${code}`);
    return `Noted. Your code is *${code}*. You'll get a message once the payment is confirmed.`;
}

// Returns the ids behind a code or a phone number.
async function find(target) {
    const code = String(target).trim().toUpperCase();
    const list = await requests();
    if (Object.hasOwn(list, code)) return { ids: list[code].ids, name: list[code].name };
    let number = digits(target);
    if (number.length === 11 && number.startsWith("0")) number = "234" + number.slice(1);
    if (number.length < 8) return null;
    const id = number + "@s.whatsapp.net";
    const known = Object.values(list).find(r => r.ids.includes(id));
    return { ids: known?.ids || [id], name: known?.name || "+" + number };
}

async function grant(ids, name, days = 30) {
    const all = await members();
    // Paying early adds to what's left.
    const end = Math.max(Date.now(), await until(ids)) + days * DAY;
    for (const id of keys(ids)) all[id] = { until: end, name };
    await store.setJson("premium", all);
    return end;
}

async function revoke(ids) {
    const all = await members();
    const found = keys(ids).filter(id => all[id]);
    const names = new Set(found.map(id => all[id].name));
    for (const [id, entry] of Object.entries(all)) if (found.includes(id) || names.has(entry.name)) delete all[id];
    await store.setJson("premium", all);
    return found.length > 0;
}

async function run(name, { p, owner, ids, pushName, arg, reply, alert, notify }) {
    if (name === "premium") return reply(owner ? `You own me, so everything is open.\n\n${p}grant code or number [days]\n${p}ungrant number\n${p}premiumlist` : await offer(p, ids, pushName));
    if (name === "paid") return reply(owner ? "Nothing to pay. It's all yours." : await paid(p, ids, pushName, alert));
    if (!owner) return reply("Only the owner can use this.");

    if (name === "premiumlist") {
        const seen = new Set();
        const lines = Object.entries(await members()).filter(([, m]) => m.until > Date.now())
            .filter(([, m]) => !seen.has(m.name + m.until) && seen.add(m.name + m.until))
            .map(([, m]) => `• ${m.name}: till ${date(m.until)}`);
        return reply(lines.length ? `⭐ *Premium (${lines.length})*\n${lines.join("\n")}` : "Nobody has premium yet.");
    }
    const [target = "", extra] = arg.trim().split(/\s+/);
    const found = target && await find(name === "grant" ? target : arg);
    if (!found) return reply(`Use ${p}${name} with their code or number, e.g. ${p}${name} 08012345678`);
    if (name === "ungrant") return reply(await revoke(found.ids) ? `Premium removed from ${found.name}.` : `${found.name} doesn't have premium.`);
    const days = Math.min(Math.max(parseInt(extra, 10) || 30, 1), 366);
    const end = await grant(found.ids, found.name, days);
    const to = found.ids.find(id => id.endsWith("@s.whatsapp.net")) || found.ids[0];
    await notify(to, `⭐ Your Voltage premium is on till *${date(end)}*. Enjoy!`).catch(() => {});
    return reply(`Done. ${found.name} is premium till ${date(end)}.`);
}

module.exports = { LOCKED, NAMES, has, locked, freeChat, usedUp, run, grant, until, AI_DAILY };
