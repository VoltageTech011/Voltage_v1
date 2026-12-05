const fs = require("fs");
const path = require("path");

const DB_DIR = path.join(process.cwd(), "database");
const SETTINGS_FILE = path.join(DB_DIR, "settings.json");

const config = {
    name: process.env.VOLTAGE_NAME || "Voltage",
    owner: process.env.VOLTAGE_OWNER || "Thereal_VoltageLord",
    ownerNumber: String(process.env.VOLTAGE_OWNER_NUMBER || "").replace(/\D/g, ""),
    prefix: process.env.VOLTAGE_PREFIX || ".",
    mode: process.env.VOLTAGE_MODE || "private",
    version: process.env.VOLTAGE_VERSION || "1.0.0"
};

/* settings changed from WhatsApp (.setprefix / .mode) survive restarts when the disk allows it */
try {
    const saved = JSON.parse(fs.readFileSync(SETTINGS_FILE, "utf8"));
    if (typeof saved.prefix === "string" && saved.prefix.length <= 3) config.prefix = saved.prefix;
    if (saved.mode === "private" || saved.mode === "public") config.mode = saved.mode;
} catch {}

function saveSettings() {
    try {
        fs.mkdirSync(DB_DIR, { recursive: true });
        fs.writeFileSync(SETTINGS_FILE, JSON.stringify({ prefix: config.prefix, mode: config.mode }));
    } catch (error) {
        console.error("[Voltage] Could not save settings:", error.message);
    }
}

module.exports = { config, saveSettings, DB_DIR };
