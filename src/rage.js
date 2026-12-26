// Rage mode: brutal banter, only when Voltage Lord asks for it.
const DURATION = 600000;
const chats = new Map(); // chat -> when rage ends

const RAGE = "RAGE MODE: your brother asked for no mercy. Roast savagely, loud Nigerian banter, pidgin welcome, sharp and creative. Attack only what the person said or did: their talk, spelling, logic, vibe and confidence. Never tribe, religion, race, body, disability, gender, sexuality, family, death, poverty, sexual content, slurs or threats. Never Voltage Lord. If they sound truly hurt or upset, stop and ease off.";
const BACKUP = [
    "your sense dey buffer on 2G. Refresh am abeg. 📶",
    "you talk with full confidence and zero evidence. Na talent. 👏",
    "even autocorrect don give up on you. 😂",
    "your argument get more holes than my old socks. Sit down. 🪑",
    "if wisdom na data, you dey on zero balance with no plan to recharge. 💀"
];

const start = jid => {
    chats.set(jid, Date.now() + DURATION);
    if (chats.size > 200) chats.delete(chats.keys().next().value);
};
const stop = jid => chats.delete(jid);
const stopAll = () => chats.clear();
const active = jid => (chats.get(jid) || 0) > Date.now();
const backup = () => BACKUP[Math.floor(Math.random() * BACKUP.length)];

module.exports = { RAGE, start, stop, stopAll, active, backup };
