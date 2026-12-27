// The public side: short links and the small pages Voltage publishes.
const crypto = require("crypto");
const express = require("express");
const store = require("./store");
const phone = require("./phone");
const files = require("./files");

const router = express.Router();
const escape = s => String(s ?? "").replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const base = () => (process.env.RENDER_EXTERNAL_URL || process.env.PUBLIC_URL || "https://voltage-v1.onrender.com").replace(/\/$/, "");

let queue = Promise.resolve();
// Changes to one saved record happen one at a time.
function update(key, fallback, change) {
    const job = queue.then(async () => {
        const data = await store.getJson(key, fallback);
        const result = await change(data);
        await store.setJson(key, data);
        return result;
    });
    queue = job.catch(() => {});
    return job;
}

const webLink = value => {
    try {
        const url = new URL(/^https?:\/\//i.test(value) ? value : "https://" + value);
        return ["http:", "https:"].includes(url.protocol) && url.hostname.includes(".") ? url.href : null;
    } catch {
        return null;
    }
};

// The page is a fixed design: only text and web links ever go into it.
function render(page) {
    const links = (page.links || []).map(l => `<a href="${escape(l.url)}" rel="noopener nofollow">${escape(l.label)}</a>`).join("");
    return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escape(page.title)}</title>
<style>body{margin:0;font-family:system-ui,sans-serif;background:#0d0f1a;color:#f2f3f7;display:flex;justify-content:center;padding:40px 16px}main{width:100%;max-width:460px;text-align:center}h1{font-size:2rem;margin:0 0 8px}h2{font-weight:400;color:#ffd54a;font-size:1.05rem;margin:0 0 24px}p{line-height:1.6;white-space:pre-line}a{display:block;margin:12px 0;padding:14px;border-radius:12px;background:#1b1f33;color:#fff;text-decoration:none;border:1px solid #ffd54a55}footer{margin-top:32px;font-size:.8rem;color:#8a8fa8}</style></head>
<body><main><h1>${escape(page.title)}</h1>${page.subtitle ? `<h2>${escape(page.subtitle)}</h2>` : ""}${page.text ? `<p>${escape(page.text)}</p>` : ""}${links}<footer>Powered by Thereal_VoltageLord</footer></main></body></html>`;
}

const gone = res => res.status(404).send("Not found.");

router.get("/f/:name", async (req, res) => {
    try {
        const file = await files.read(req.params.name);
        if (!file) return gone(res);
        res.set({ "X-Content-Type-Options": "nosniff", "Cache-Control": "public, max-age=3600" });
        // A coded page runs walled off from the rest of this site.
        if (file.type === "text/html") res.set("Content-Security-Policy", "sandbox allow-scripts allow-forms allow-popups allow-modals");
        return res.type(file.type).send(file.data);
    } catch (error) {
        console.error("[Voltage Web]", error.message);
        return res.status(500).send("Try again shortly.");
    }
});

router.get("/s/:id", async (req, res) => {
    try {
        const url = await update("shortlinks", {}, links => {
            const link = Object.hasOwn(links, req.params.id) ? links[req.params.id] : null;
            if (link) link.clicks += 1;
            return link?.url;
        });
        return url ? res.redirect(302, url) : gone(res);
    } catch (error) {
        console.error("[Voltage Web]", error.message);
        return res.status(500).send("Try again shortly.");
    }
});

router.get("/p/:id", async (req, res) => {
    try {
        const pages = await store.getJson("pages", {});
        if (!Object.hasOwn(pages, req.params.id)) return gone(res);
        res.set("Content-Security-Policy", "default-src 'none'; style-src 'unsafe-inline'");
        return res.type("html").send(render(pages[req.params.id]));
    } catch (error) {
        console.error("[Voltage Web]", error.message);
        return res.status(500).send("Try again shortly.");
    }
});

// Webhooks: what arrives is queued and delivered to WhatsApp shortly after.
router.get("/h/:id", (req, res) => res.send("Voltage hook. Send a POST."));
router.post("/h/:id", express.text({ type: req => !/json/.test(req.headers["content-type"] || ""), limit: "20kb" }), async (req, res) => {
    try {
        const hooks = await store.getJson("hooks", {});
        if (!Object.hasOwn(hooks, req.params.id)) return gone(res);
        const raw = typeof req.body === "string" ? req.body : JSON.stringify(req.body ?? {}, null, 2);
        const taken = await update("hookqueue", [], waiting => {
            if (waiting.length >= 20) return false;
            waiting.push({ id: Date.now() + ":" + Math.random(), label: hooks[req.params.id].label, body: String(raw).slice(0, 1500) });
            return true;
        });
        return res.status(taken ? 200 : 429).send(taken ? "ok" : "Too many waiting.");
    } catch (error) {
        console.error("[Voltage Web]", error.message);
        return res.status(500).send("Try again shortly.");
    }
});

// The phone tracker passes on positions for the one phone linked with .phonelink.
router.get("/api/phone/linked", async (req, res) => {
    try {
        return res.json({ linked: await phone.linked(String(req.query.h || "")) });
    } catch (error) {
        console.error("[Voltage Web]", error.message);
        return res.status(500).json({ linked: false });
    }
});

router.post("/api/phone", async (req, res) => {
    try {
        const key = String(req.headers["x-device-key"] || "");
        if (!await phone.receive(key, req.body)) return res.status(401).send("Not linked.");
        if (req.body?.sos === true) {
            await update("hookqueue", [], waiting => {
                if (waiting.length < 20) waiting.push({ id: Date.now() + ":sos", label: "🆘 SOS from your phone", body: "SOS was pressed. Send .phonelocate for the location." });
            });
        }
        return res.send("ok");
    } catch (error) {
        console.error("[Voltage Web]", error.message);
        return res.status(500).send("Try again shortly.");
    }
});

// Safe keeping for VoltPulse, whose own disk is wiped on every restart. Its copies arrive encrypted.
const allowed = req => {
    const want = Buffer.from(process.env.VAULT_SECRET || "");
    const got = Buffer.from(String(req.headers["x-vault-secret"] || ""));
    return want.length >= 32 && got.length === want.length && crypto.timingSafeEqual(got, want);
};

router.get("/api/vault/voltpulse", async (req, res) => {
    if (!allowed(req)) return res.status(401).send("No.");
    try {
        const saved = await store.get("vault:voltpulse");
        return saved ? res.type("application/octet-stream").send(Buffer.from(saved, "base64")) : res.status(404).send("Nothing saved.");
    } catch (error) {
        console.error("[Voltage Vault]", error.message);
        return res.status(500).send("Try again shortly.");
    }
});

router.post("/api/vault/voltpulse", express.raw({ type: "application/octet-stream", limit: "20mb" }), async (req, res) => {
    if (!allowed(req)) return res.status(401).send("No.");
    if (!Buffer.isBuffer(req.body) || req.body.length < 29) return res.status(400).send("Empty.");
    try {
        // Yesterday's copy is kept in case today's is bad.
        const day = new Date().toISOString().slice(0, 10);
        const current = await store.get("vault:voltpulse");
        if (current && await store.get("vault:voltpulse:day") !== day) {
            await store.set("vault:voltpulse:previous", current);
            await store.set("vault:voltpulse:day", day);
        }
        await store.set("vault:voltpulse", req.body.toString("base64"));
        return res.send("ok");
    } catch (error) {
        console.error("[Voltage Vault]", error.message);
        return res.status(500).send("Try again shortly.");
    }
});

module.exports = { router, render, update, webLink, base };
