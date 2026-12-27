// ".tourl": a photo or file of yours, kept here and given a link.
const crypto = require("crypto");
const store = require("./store");

// Only types a browser shows without running anything.
const TYPES = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/gif": "gif", "video/mp4": "mp4", "audio/mpeg": "mp3", "audio/ogg": "ogg", "application/pdf": "pdf", "text/html": "html" };
const MAX_SIZE = 5 * 1024 * 1024;
const MAX_FILES = 30;

let queue = Promise.resolve();
// Changes to the list happen one at a time.
const inTurn = job => {
    const done = queue.then(job);
    queue = done.catch(() => {});
    return done;
};

async function save(file, type, { page } = {}) {
    if (!TYPES[type] || (type === "text/html" && !page)) throw new Error("I can link photos, stickers, MP4 videos, MP3 or voice notes and PDFs.");
    if (file.length > MAX_SIZE) throw new Error("Keep it under 5 MB.");
    const id = crypto.randomBytes(9).toString("base64url");
    return inTurn(async () => {
        const list = await store.getJson("files", []);
        await store.set("file:" + id, JSON.stringify({ type, data: file.toString("base64") }));
        list.push({ id, type, size: file.length, at: Date.now() });
        // The oldest links make room for new ones.
        while (list.length > MAX_FILES) await store.del("file:" + list.shift().id);
        await store.setJson("files", list);
        return { id, path: `/f/${id}.${TYPES[type]}` };
    });
}

async function read(name) {
    const id = /^([\w-]{12})(\.[a-z0-9]{2,4})?$/.exec(name)?.[1];
    const saved = id && await store.getJson("file:" + id, null);
    return saved ? { type: saved.type, data: Buffer.from(saved.data, "base64") } : null;
}

const list = async () => (await store.getJson("files", [])).map(f => ({ ...f, path: `/f/${f.id}.${TYPES[f.type]}` }));

const remove = id => inTurn(async () => {
    const all = await store.getJson("files", []);
    const kept = all.filter(f => f.id !== id);
    if (kept.length === all.length) return false;
    await store.del("file:" + id);
    await store.setJson("files", kept);
    return true;
});

module.exports = { save, read, list, remove };
