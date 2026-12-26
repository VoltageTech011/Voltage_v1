// Where Voltage Lord's phone is. VoltPulse passes on the linked phone's location and it is kept here,
// because the tracker's own free server forgets everything when it restarts.
const crypto = require("crypto");
const store = require("./store");

const sha256 = text => crypto.createHash("sha256").update(String(text)).digest("hex");
const linked = async hash => Boolean(hash) && await store.get("phonekey") === hash;

async function link(arg, p) {
    if (arg === "remove") {
        await store.del("phonekey");
        await store.del("phonepoint");
        return "Phone unlinked and its saved location removed.";
    }
    const key = arg.trim();
    if (!/^vp_[\w-]{20,60}$/.test(key)) return `Send your phone's device key from VoltPulse (it starts with vp_):\n${p}phonelink vp_...\n\n${p}phonelink remove unlinks it.`;
    // Only a fingerprint is saved, never the key itself.
    await store.set("phonekey", sha256(key));
    await store.del("phonepoint");
    return `📱 Phone linked. Delete your message with the key, keep tracking on in the VoltPulse app for a minute, then try ${p}phonelocate`;
}

// Saves a position sent by the tracker. Returns true when it was accepted.
async function receive(key, body) {
    if (!key || !await linked(sha256(key))) return false;
    const lat = Number(body?.lat ?? NaN), lng = Number(body?.lng ?? NaN);
    if (Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180) {
        const ts = Number(body.ts);
        const number = value => value !== null && value !== undefined && Number.isFinite(Number(value)) ? Number(value) : null;
        const saved = await store.getJson("phonepoint", null);
        const at = ts > 0 && ts <= Date.now() + 60000 ? ts : Date.now();
        // Late, queued positions never replace newer ones.
        if (!saved || at >= saved.ts) await store.setJson("phonepoint", { lat, lng, ts: at, acc: number(body.acc), batt: number(body.batt) });
    }
    return true;
}

// Street address from OpenStreetMap. Returns null if it can't say.
async function address(lat, lng) {
    try {
        const response = await fetch(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=18&addressdetails=1&lat=${lat}&lon=${lng}`, {
            headers: { "User-Agent": "VoltageBot/1.0 (personal assistant)", "Accept-Language": "en" }, signal: AbortSignal.timeout(12000)
        });
        if (!response.ok) return null;
        const a = (await response.json()).address;
        if (!a) return null;
        const street = [a.house_number, a.road || a.pedestrian || a.footway].filter(Boolean).join(" ");
        const parts = [street, a.neighbourhood || a.quarter || a.hamlet, a.suburb || a.village, a.city || a.town || a.county, a.state];
        return [...new Set(parts.filter(Boolean))].join(", ") || null;
    } catch {
        return null;
    }
}

async function locate(p) {
    if (!await store.get("phonekey")) return `Link your phone first: ${p}phonelink <device key>`;
    const point = await store.getJson("phonepoint", null);
    if (!point) return "No location has arrived yet. Open the VoltPulse app, make sure tracking is on, and try again in a minute.";
    const minutes = Math.max(0, Math.round((Date.now() - point.ts) / 60000));
    const ago = minutes < 2 ? "Just now" : minutes < 120 ? `${minutes} minutes ago` : minutes < 2880 ? `${Math.round(minutes / 60)} hours ago` : `${Math.round(minutes / 1440)} days ago`;
    const place = await address(point.lat, point.lng);
    return `📍 *${place || "Address not available"}*\n${ago}${point.batt === null ? "" : ` · 🔋 ${Math.round(point.batt)}%`}${point.acc === null ? "" : ` · within about ${Math.round(point.acc)}m`}${minutes >= 30 ? "\n⚠️ This is old. Check that tracking is on." : ""}\nhttps://maps.google.com/?q=${point.lat},${point.lng}`;
}

module.exports = { link, receive, linked, locate, address, sha256 };
