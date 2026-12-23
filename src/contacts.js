// People the owner introduces: name, relationship and number.
const store = require("./store");

const bare = jid => String(jid || "").replace(/:\d+(?=@)/, "");
const RELATION = "((?:(?:best|close|big|small|little|elder|younger|baby|step) )?(?:cousin|brother|sister|bro|sis|mum|mom|mother|dad|father|friend|padi|guy|girlfriend|boyfriend|wife|husband|fiancee?|uncle|aunt|auntie|nephew|niece|son|daughter|grandma|grandpa|boss|colleague|client|customer|classmate|roommate|teacher|mentor|neighbou?r|partner))";
const NAME = "([\\p{L}][\\p{L}'-]{1,24}(?: [\\p{Lu}][\\p{L}'-]{1,24})?)";
const START = "^(?:voltage[\\s,:]+)?(?:(?:hey|yo|oya)[\\s,]+)?(?:this is|meet|say hi to)\\s+";
const PATTERNS = [
    [new RegExp(`${START}my ${RELATION}[\\s,]+(?:and )?(?:(?:his|her|their) name is|name(?:d)?|called) ${NAME}`, "iu"), 1, 2],
    [new RegExp(`${START}${NAME}[\\s,]+(?:and )?(?:(?:he|she)(?:'s| is) )?my ${RELATION}\\b`, "iu"), 2, 1],
    [new RegExp(`${START}my ${RELATION}[\\s,]+${NAME}`, "iu"), 1, 2]
];
const NOT_NAMES = ["is", "and", "he", "she", "from", "the", "who", "number", "phone", "house", "place", "here", "now", "too", "request"];

function parseIntro(text) {
    const clean = String(text).replace(/@\d+/g, "").replace(/\+?\d[\d\s-]{7,}\d/g, "").replace(/\s+/g, " ").trim();
    for (const [pattern, relationAt, nameAt] of PATTERNS) {
        const match = pattern.exec(clean);
        if (!match) continue;
        const name = match[nameAt].trim();
        if (NOT_NAMES.includes(name.split(" ")[0].toLowerCase())) continue;
        return { relation: match[relationAt].toLowerCase(), name: name.replace(/^\p{Ll}/u, c => c.toUpperCase()) };
    }
    return null;
}

const all = () => store.getJson("contacts", []);

async function save(person, ids) {
    const list = (await all()).filter(c => !c.ids.some(id => ids.includes(id)));
    list.push({ ...person, ids, at: new Date().toISOString().slice(0, 10) });
    await store.setJson("contacts", list.slice(-500));
}

async function find(ids) {
    const wanted = ids.filter(Boolean).map(bare);
    return (await all()).find(c => c.ids.some(id => wanted.includes(id))) || null;
}

const numberOf = c => {
    const phone = c.ids.find(id => id.endsWith("@s.whatsapp.net"));
    return phone ? "+" + phone.split("@")[0] : "number hidden by WhatsApp";
};

// Contacts relevant to what the owner asked, for the AI.
async function mentionedIn(question) {
    const text = String(question).toLowerCase();
    return (await all())
        .filter(c => text.includes(c.name.toLowerCase()) || text.includes(c.relation.split(" ").at(-1)))
        .slice(0, 8)
        .map(c => `${c.name} is Voltage Lord's ${c.relation}, ${numberOf(c)}`)
        .join("; ");
}

async function forget(name) {
    const list = await all();
    const left = list.filter(c => c.name.toLowerCase() !== name.toLowerCase());
    if (left.length === list.length) return false;
    await store.setJson("contacts", left);
    return true;
}

// Owner says "this is my cousin Daniel". Works out whose number that is.
async function learn({ text, content, jid, isGroup, altJid, selfIds, loadGroup, findMember }) {
    const person = parseIntro(text);
    if (!person) return null;
    const info = content.extendedTextMessage?.contextInfo;
    const card = info?.quotedMessage?.contactMessage?.vcard;
    const typed = (text.replace(/@\d+/g, "").match(/\+?\d[\d\s-]{7,}\d/) || [""])[0].replace(/\D/g, "");
    let target = info?.mentionedJid?.[0] || null;
    const waid = card && /waid=(\d+)/.exec(card)?.[1];
    if (!target && waid) target = waid + "@s.whatsapp.net";
    if (!target && typed.length >= 8) {
        target = (typed.length === 11 && typed.startsWith("0") ? "234" + typed.slice(1) : typed) + "@s.whatsapp.net";
    }
    if (!target) target = info?.participant || (isGroup ? null : jid);
    if (!target || selfIds.includes(bare(target))) {
        return `I'd love to save ${person.name}. Reply to their message, tag them, or add their number, like: _this is my ${person.relation} ${person.name} 08012345678_`;
    }
    const ids = [bare(target)];
    if (isGroup) {
        const member = findMember((await loadGroup()).participants, [target]);
        for (const id of [member?.id, member?.lid, member?.phoneNumber]) if (id) ids.push(bare(id));
    } else if (bare(target) === bare(jid) && altJid) {
        ids.push(bare(altJid));
    }
    await save(person, [...new Set(ids)]);
    return `Got it. *${person.name}*, your ${person.relation}. Saved. 🤝`;
}

module.exports = { parseIntro, learn, find, all, forget, mentionedIn, numberOf };
