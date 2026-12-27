// "Voltage code/write ..." comes back as a file, with a button that copies the whole thing.
const brains = require("./brains");

const NAMES = ["code", "write"];
const COPY_LIMIT = 20000;
const made = new Map();

const SYSTEM = {
    code: "You write code for the user. Your first line must be exactly 'FILENAME: <short-name.ext>' with the right extension. For a website or web page, write one self-contained .html file with its CSS and JavaScript inside. After it, output only the file's contents: complete, working code with brief comments. No markdown fences, no explanation before or after. Do not write malware, phishing pages or tools to break into accounts or devices; if asked, reply only 'REFUSE'.",
    write: "You write documents for the user. Your first line must be exactly 'FILENAME: <short-name.txt>'. After it, output only the finished piece in plain text, ready to send, with no markdown symbols and no comments about it. Do not invent facts about real people; use [brackets] for details you were not given."
};

function parse(answer, kind) {
    let body = String(answer).trim();
    let name = "";
    const head = /^[\s*`#]*FILENAME:\s*([^\n]+)\n/i.exec(body);
    if (head) {
        name = head[1];
        body = body.slice(head[0].length).trim();
    }
    const fenced = /^```[\w+-]*\n([\s\S]*?)\n?```$/.exec(body);
    if (fenced) body = fenced[1];
    else if (kind === "code") {
        // Some models add a sentence around the block anyway.
        const block = /```[\w+-]*\n([\s\S]*?)\n```/.exec(body);
        if (block) body = block[1];
    }
    name = name.replace(/[^\w .-]/g, "").trim().replace(/\s+/g, "-").replace(/^[.-]+/, "").slice(-60);
    if (!/\.[a-z0-9]{1,8}$/i.test(name)) name = (name || (kind === "code" ? "voltage-code" : "voltage-writing")) + ".txt";
    return { name, body: body.trim() };
}

async function make(kind, request, context, who, owner) {
    if (!request && !context) throw new Error(kind === "code" ? "Use .code a python calculator" : "Use .write a leave letter to my manager");
    const recent = (made.get(who) || []).filter(t => Date.now() - t < 3600000);
    if (!owner && recent.length >= 5) throw new Error("That's 5 files this hour. Try again later.");
    made.set(who, [...recent, Date.now()]);
    if (made.size > 500) made.delete(made.keys().next().value);
    const question = [request || "Improve or fix this.", context && `\nMaterial to work from:\n${context.slice(0, 8000)}`].filter(Boolean).join("\n");
    const answer = await brains.ask("make", () => SYSTEM[kind], question);
    if (!answer) throw new Error("The AI is busy. Try again in a minute.");
    if (/^REFUSE\b/.test(answer.trim())) throw new Error("I won't write that.");
    const file = parse(answer, kind);
    if (!file.body) throw new Error("That came out empty. Try asking again.");
    return file;
}

// The file first, then the copy button.
async function deliver({ name, body }, { send, footer }) {
    await send({ document: Buffer.from(body), mimetype: "text/plain", fileName: name, caption: `📄 ${name}\n\n${footer}` });
    if (body.length > COPY_LIMIT) return send({ text: "It's too long for a copy button. Open the file to copy it." });
    try {
        await send({ interactive: { body: `📋 ${name}`, footer: "Powered by Thereal_VoltageLord", nativeFlow: { buttons: [{ type: "cta_copy", text: "Copy", code: body }] } } });
    } catch (error) {
        console.error("[Voltage Maker] Copy button failed:", error.message);
        await send({ text: "```\n" + body.slice(0, 4000) + "\n```" });
    }
}

module.exports = { NAMES, make, deliver, parse };
