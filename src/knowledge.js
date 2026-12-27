// Things Voltage Lord teaches it: how to behave, and notes it can look things up in.
const store = require("./store");

const rules = () => store.getJson("learnt", []);
const notes = () => store.getJson("kb", []);

async function addRule(rule) {
    const list = [...(await rules()), rule.slice(0, 200)].slice(-25);
    await store.setJson("learnt", list);
    return list.length;
}

async function dropRule(number) {
    const list = await rules();
    if (!list[number - 1]) return false;
    list.splice(number - 1, 1);
    await store.setJson("learnt", list);
    return true;
}

async function addNote(text, open) {
    const list = await notes();
    const title = text.split("\n")[0].slice(0, 60);
    list.push({ title, text: text.slice(0, 12000), open });
    await store.setJson("kb", list.slice(-40));
    return title;
}

async function dropNote(number) {
    const list = await notes();
    if (!list[number - 1]) return false;
    list.splice(number - 1, 1);
    await store.setJson("kb", list);
    return true;
}

const words = text => [...new Set(String(text).toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(w => w.length > 2))];

// The parts of the notes that share the most words with the question. Only notes marked
// public are ever shown to people other than the owner.
async function relevant(question, owner, limit = 2500) {
    const wanted = words(question);
    const pieces = (await notes()).filter(n => owner || n.open)
        .flatMap(n => (n.text.match(/[\s\S]{1,600}(?:\n|$)|[\s\S]{1,600}/g) || []).map(t => ({ title: n.title, text: t.trim() })));
    let out = "";
    const scored = pieces.map(x => ({ ...x, score: words(x.title + " " + x.text).filter(w => wanted.includes(w)).length }))
        .filter(x => x.score).sort((a, b) => b.score - a.score);
    for (const x of scored) {
        if (out.length + x.text.length > limit) break;
        out += `[${x.title}] ${x.text}\n`;
    }
    return out.trim();
}

module.exports = { rules, notes, addRule, dropRule, addNote, dropNote, relevant };
