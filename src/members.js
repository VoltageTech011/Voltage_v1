// Group members who introduced themselves, what Voltage remembers about them, and how close they are.
const store = require("./store");
const contacts = require("./contacts");
const { parseDate } = require("./when");

const bare = jid => String(jid || "").replace(/:\d+(?=@)/, "");
const overlap = (a, b) => a.some(x => b.includes(x));
// Only plain words reach the AI, so nobody can smuggle instructions in through their name.
const clean = (text, max) => String(text || "").replace(/[^\p{L}\p{M}\p{N} '.-]/gu, " ").replace(/\s+/g, " ").trim().slice(0, max);
const FAMILY = /cousin|brother|sister|bro|sis|mum|mom|mother|dad|father|uncle|aunt|nephew|niece|son|daughter|grand|wife|husband|fiance|girlfriend|boyfriend|partner/i;
const CLOSE = /friend|padi|guy|classmate|roommate|mentor/i;

let queue = Promise.resolve();
function update(change) {
    const job = queue.then(async () => {
        const list = await store.getJson("members", []);
        const result = await change(list);
        await store.setJson("members", list.slice(-1000));
        return result;
    });
    queue = job.catch(() => {});
    return job;
}

const all = () => store.getJson("members", []);
const find = async ids => {
    const wanted = ids.filter(Boolean).map(bare);
    return (await all()).find(m => overlap(m.ids, wanted)) || null;
};

// "Daniel, his cousin, 14 May"
function parse(text) {
    const parts = String(text).split(/[,\n|;]+/).map(x => x.trim()).filter(Boolean);
    if (parts.length < 2) return null;
    const name = clean(parts[0].replace(/^(?:\.?iam\s+)?(?:(?:hi|hello|hey)\s+)?(?:(?:i am|i'm|im|my name is|name is|name)\s*:?\s*)?/i, ""), 30);
    const relation = clean(parts[1].replace(/^(?:and\s+)?(?:(?:i am|i'm|im)\s+)?(?:(?:his|her|voltage'?s|vl'?s|a|an|the)\s+)?/i, ""), 40);
    const birthday = parts[2] ? parseDate(parts[2].replace(/^(?:my\s+)?(?:birthday|bday)\s*(?:is|:)?\s*/i, "")) : null;
    return name && relation ? { name, relation, birthday } : null;
}

async function save(person, ids, group) {
    const known = ids.filter(Boolean).map(bare);
    return update(list => {
        let member = list.find(m => overlap(m.ids, known));
        if (!member) list.push(member = { ids: [], notes: [], groups: [] });
        member.ids = [...new Set([...member.ids, ...known])];
        member.name = person.name;
        member.relation = person.relation;
        if (person.birthday) member.birthday = person.birthday;
        if (group && !member.groups.includes(group)) member.groups.push(group);
    });
}

const addNote = (ids, note) => update(list => {
    const member = list.find(m => overlap(m.ids, ids.filter(Boolean).map(bare)));
    const text = String(note).replace(/\s+/g, " ").trim().slice(0, 100);
    if (member && text && !member.notes.includes(text)) member.notes = [...member.notes, text].slice(-8);
});

// Removes what was saved about the person who asks.
async function forgetMe(ids) {
    const mine = ids.filter(Boolean).map(bare);
    const removed = await update(list => {
        const before = list.length;
        for (let i = list.length - 1; i >= 0; i--) if (overlap(list[i].ids, mine)) list.splice(i, 1);
        return before > list.length;
    });
    const contact = await contacts.find(mine);
    if (contact) await contacts.forget(contact.name);
    return removed || Boolean(contact);
}

// Who is speaking: the name to call them and what the AI should know.
async function identity(ids, pushName) {
    const [contact, member] = [await contacts.find(ids), await find(ids)];
    const name = contact?.name || member?.name || clean(pushName, 30) || "Someone";
    let about = "";
    if (contact) {
        const closeness = FAMILY.test(contact.relation) ? "family, so be warm and protective" : CLOSE.test(contact.relation) ? "close, so banter freely" : "known, so be friendly";
        about = `${name} is Voltage Lord's ${contact.relation} (he told you): ${closeness}.`;
    } else if (member) {
        about = `${name} introduced themselves as "${member.relation}" of Voltage Lord. Be friendly; it isn't verified, so share nothing private.`;
    } else {
        about = `You don't know ${name} well yet. Be polite and playful, not too familiar.`;
    }
    if (member?.notes?.length) about += ` Things ${name} said before: ${member.notes.join("; ")}.`;
    return { name, about, known: Boolean(contact || member) };
}

module.exports = { parse, save, all, find, addNote, forgetMe, identity, update };
