// Coins, games and fun.
const store = require("./store");

const pick = list => list[Math.floor(Math.random() * list.length)];
const lagosDay = () => new Date(Date.now() + 3600000).toISOString().slice(0, 10);
const hash = text => [...text.toLowerCase()].reduce((h, c) => (h * 31 + c.codePointAt(0)) % 100003, 7);
const active = new Map(); // one running game per chat

const TRIVIA = [
    ["Which club has won the most Champions League titles?", ["Real Madrid", "AC Milan", "Liverpool", "Barcelona"]],
    ["Which country won the 2022 FIFA World Cup?", ["Argentina", "France", "Brazil", "Croatia"]],
    ["Which country did Cristiano Ronaldo captain to Euro 2016 glory?", ["Portugal", "Spain", "Italy", "Brazil"]],
    ["What is Real Madrid's home stadium?", ["Santiago Bernabéu", "Camp Nou", "Old Trafford", "San Siro"]],
    ["Who created the Linux kernel?", ["Linus Torvalds", "Bill Gates", "Steve Jobs", "Dennis Ritchie"]],
    ["What does HTML stand for?", ["HyperText Markup Language", "High Tech Modern Language", "Home Tool Markup Language", "HyperText Machine Logic"]],
    ["Which runtime runs JavaScript outside a browser?", ["Node.js", "Django", "Laravel", "Flask"]],
    ["What HTTP status code means Not Found?", ["404", "200", "500", "301"]],
    ["Which artist released the song 'Essence' featuring Tems?", ["Wizkid", "Davido", "Burna Boy", "Rema"]],
    ["Which Nigerian artist is known for the song 'Calm Down'?", ["Rema", "Asake", "Omah Lay", "Fireboy DML"]],
    ["Burna Boy won a Grammy for which album?", ["Twice as Tall", "Outside", "African Giant", "Love, Damini"]],
    ["What is the capital of Lagos State?", ["Ikeja", "Lekki", "Ibadan", "Abeokuta"]],
    ["How many sides does a hexagon have?", ["6", "5", "7", "8"]],
    ["Which planet is known as the Red Planet?", ["Mars", "Venus", "Jupiter", "Saturn"]]
];
const RIDDLES = [
    ["What has keys but can't open locks?", ["piano", "keyboard"]], ["What gets wetter the more it dries?", ["towel"]],
    ["What has hands but can't clap?", ["clock", "watch"]], ["What can you catch but not throw?", ["cold", "a cold"]],
    ["What has a neck but no head?", ["bottle", "shirt"]], ["The more you take, the more you leave behind. What?", ["footsteps", "steps"]],
    ["What goes up but never comes down?", ["age", "your age"]], ["What has many teeth but can't bite?", ["comb", "a comb", "saw"]]
];
const WORDS = ["voltage", "lagos", "capsule", "lightning", "javascript", "madrid", "afrobeats", "keyboard", "builder", "diamond", "network", "galaxy"];
const LINES = {
    joke: ["Why do programmers prefer dark mode? Because light attracts bugs.", "I told my phone I needed space. It said delete some videos.", "Why was the JavaScript developer sad? He didn't know how to null his feelings.", "My data plan and my salary have something in common: they finish without warning."],
    fact: ["Honey can stay edible for thousands of years if sealed.", "Octopuses have three hearts.", "Bananas are berries, but strawberries are not.", "A day on Venus is longer than its year.", "The first computer bug ever logged was a real moth."],
    quote: ["Learn by building.", "Done is better than perfect.", "Small steps every day beat big plans someday.", "You don't need permission to start.", "The bug you fix today teaches you what no tutorial will."],
    dare: ["Send your last emoji 10 times.", "Change your status to 'I love debugging' for one hour.", "Send a voice note singing any chorus.", "Compliment the last person who texted you.", "Type your next 3 messages with your eyes closed."],
    wyr: ["Would you rather have unlimited data or unlimited battery?", "Would you rather never have NEPA take light or never have traffic?", "Would you rather score a World Cup winner or drop a Grammy album?", "Would you rather code without Google or without sleep?"],
    compliment: ["you dey try, no cap.", "your energy is rare.", "you make hard things look easy.", "the group is better with you in it."],
    roast: ["your typing is so slow your messages arrive as history.", "your battery and your plans have one thing in common: both die early.", "you reply so late people think you're using pigeons.", "your 'I'm on my way' means you just woke up."]
};

// Wallet changes run one at a time so coins can't be lost or doubled.
let queue = Promise.resolve();
function wallet(change) {
    const task = queue.then(async () => {
        const book = await store.getJson("wallets", {});
        const result = await change(book);
        await store.setJson("wallets", book);
        return result;
    });
    queue = task.catch(() => {});
    return task;
}

function account(book, who, name) {
    const a = (book[who] ||= { coins: 0, earned: 0, wins: 0, daily: "" });
    if (name) a.name = name.slice(0, 24);
    return a;
}

const reward = (who, name, amount) => wallet(book => {
    const a = account(book, who, name);
    a.coins += amount;
    a.earned += amount;
    a.wins += 1;
});

const rankOf = earned => earned >= 5000 ? "👑 Voltage Lord" : earned >= 2000 ? "💎 Diamond" :
    earned >= 800 ? "🥇 Gold" : earned >= 300 ? "🥈 Silver" : "🥉 Rookie";

const board = cells => [0, 3, 6].map(i => cells.slice(i, i + 3).map((c, j) => c || `${i + j + 1}️⃣`)
    .map(c => c === "X" ? "❌" : c === "O" ? "⭕" : c).join(" ")).join("\n");
const winner = c => [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]]
    .find(l => c[l[0]] && l.every(i => c[i] === c[l[0]]));

// Bot takes a win, then blocks, then picks centre or anything.
function botMove(cells) {
    const free = cells.map((c, i) => c ? null : i).filter(i => i !== null);
    for (const mark of ["O", "X"]) {
        const found = free.find(i => winner(cells.map((c, j) => j === i ? mark : c)));
        if (found !== undefined && Math.random() > 0.15) return found;
    }
    return !cells[4] ? 4 : pick(free);
}

const masked = g => [...g.word].map(l => g.tried.has(l) ? l.toUpperCase() : "_").join(" ");

async function answer(input, ctx) {
    const { jid, who, pushName, p } = ctx;
    const game = active.get(jid);
    if (!game || Date.now() - game.at > 600000) return `No game running. Try ${p}trivia, ${p}riddle, ${p}guess, ${p}hangman or ${p}tictactoe`;
    const say = input.trim().toLowerCase();
    if (!say) return `Use ${p}answer followed by your answer`;
    const win = async (coins, text) => {
        active.delete(jid);
        await reward(who, pushName, coins);
        return `${text}\n*+${coins} coins* 🪙`;
    };

    if (game.type === "trivia") {
        const chosen = game.options[Number(say) - 1] || say;
        active.delete(jid);
        if (chosen.toLowerCase() !== game.answer.toLowerCase()) return `❌ Nope. It's *${game.answer}*.`;
        await reward(who, pushName, 30);
        return "✅ Correct!\n*+30 coins* 🪙";
    }
    if (game.type === "riddle") {
        return game.answers.includes(say) ? win(30, "✅ You got it!") : "❌ Not that. Try again.";
    }
    if (game.type === "guess") {
        const n = Number(say);
        if (!Number.isInteger(n)) return "Send a number from 1 to 100.";
        game.tries++;
        if (n === game.number) return win(Math.max(10, 60 - game.tries * 5), `🎯 ${n} it is, in ${game.tries} tries!`);
        return n < game.number ? "⬆️ Higher." : "⬇️ Lower.";
    }
    if (game.type === "hangman") {
        if (say === game.word) return win(50, `🎉 The word was *${game.word.toUpperCase()}*!`);
        if (!/^[a-z]$/.test(say)) return "Send one letter, or the whole word.";
        if (!game.tried.has(say) && !game.word.includes(say)) game.lives--;
        game.tried.add(say);
        if ([...game.word].every(l => game.tried.has(l))) return win(50, `🎉 The word was *${game.word.toUpperCase()}*!`);
        if (game.lives <= 0) {
            active.delete(jid);
            return `💀 Game over. It was *${game.word.toUpperCase()}*.`;
        }
        return `\`${masked(game)}\`\nLives: ${"❤️".repeat(game.lives)}`;
    }
    const move = Number(say) - 1;
    if (who !== game.player) return "This board belongs to someone else.";
    if (!Number.isInteger(move) || move < 0 || move > 8 || game.cells[move]) return "Pick a free number from 1 to 9.";
    game.cells[move] = "X";
    if (winner(game.cells)) return win(40, `${board(game.cells)}\n\nYou win!`);
    if (game.cells.every(Boolean)) { active.delete(jid); return `${board(game.cells)}\n\nDraw.`; }
    game.cells[botMove(game.cells)] = "O";
    if (winner(game.cells)) { active.delete(jid); return `${board(game.cells)}\n\nI win. 😎`; }
    if (game.cells.every(Boolean)) { active.delete(jid); return `${board(game.cells)}\n\nDraw.`; }
    return `${board(game.cells)}\n\n${p}answer 1-9`;
}

// Returns reply text, an object to send as-is, or null.
async function run(name, ctx) {
    const { jid, who, pushName, arg, p, target } = ctx;
    const start = game => active.set(jid, { ...game, at: Date.now() });

    if (LINES[name]) {
        if (name === "compliment" || name === "roast") {
            const to = target ? "@" + target.split("@")[0] : arg || pushName || "you";
            const text = `${to}, ${pick(LINES[name])}`;
            return target ? { text, mentions: [target] } : text;
        }
        return pick(LINES[name]);
    }
    switch (name) {
        case "answer": return answer(arg, ctx);
        case "coinflip": return pick(["🪙 Heads", "🪙 Tails"]);
        case "dice": return `🎲 You rolled *${1 + Math.floor(Math.random() * 6)}*`;
        case "rate": return arg ? `I rate *${arg.slice(0, 60)}* ${hash(arg) % 11}/10` : `Use ${p}rate jollof rice`;
        case "ship": {
            const [a, b] = arg.split(/\s*(?:\+|&|,|\band\b)\s*|\s+/i).filter(Boolean);
            if (!b) return `Use ${p}ship Ada + Tunde`;
            const score = hash([a, b].map(x => x.toLowerCase()).sort().join("|")) % 101;
            return `💘 ${a} + ${b}\n${"█".repeat(Math.round(score / 10))}${"░".repeat(10 - Math.round(score / 10))} ${score}%`;
        }
        case "trivia": {
            const [question, choices] = pick(TRIVIA);
            const options = [...choices].sort(() => Math.random() - 0.5);
            start({ type: "trivia", options, answer: choices[0] });
            const body = `*TRIVIA* 🧠\n${question}\n\n${options.map((o, i) => `${i + 1}. ${o}`).join("\n")}`;
            return {
                replyButtons: { body, footer: `Tap, or type ${p}answer 1-4`, buttons: options.map((o, i) => ({ id: `${p}answer ${i + 1}`, text: String(i + 1) })) },
                fallback: `${body}\n\n${p}answer 1-4`
            };
        }
        case "riddle": {
            const [question, answers] = pick(RIDDLES);
            start({ type: "riddle", answers });
            return `*RIDDLE* 🤔\n${question}\n\n${p}answer your guess`;
        }
        case "guess":
            start({ type: "guess", number: 1 + Math.floor(Math.random() * 100), tries: 0 });
            return `I picked a number from 1 to 100.\n${p}answer 50`;
        case "hangman": {
            const game = { type: "hangman", word: pick(WORDS), tried: new Set(), lives: 6 };
            start(game);
            return `*HANGMAN* 🪢\n\`${masked(game)}\`\nLives: ${"❤️".repeat(6)}\n\n${p}answer a letter`;
        }
        case "tictactoe": {
            const cells = Array(9).fill(null);
            start({ type: "tictactoe", cells, player: who });
            return `*TIC TAC TOE*\nYou're ❌\n\n${board(cells)}\n\n${p}answer 1-9`;
        }
        case "daily": return wallet(book => {
            const a = account(book, who, pushName);
            if (a.daily === lagosDay()) return "You already collected today. Come back tomorrow.";
            a.daily = lagosDay();
            a.coins += 100;
            a.earned += 100;
            return `Daily reward: *+100 coins* 🪙\nBalance: ${a.coins}`;
        });
        case "balance":
        case "profile": {
            const a = (await store.getJson("wallets", {}))[who] || { coins: 0, earned: 0, wins: 0 };
            if (name === "balance") return `🪙 *${a.coins} coins*`;
            return `*${pushName || "Player"}*\nRank: ${rankOf(a.earned)}\nCoins: ${a.coins}\nTotal earned: ${a.earned}\nGames won: ${a.wins}`;
        }
        case "gift": {
            const amount = Number(arg.replace(/@\d+/g, "").trim());
            if (!target || !Number.isInteger(amount) || amount < 1) return `Tag or reply to someone: ${p}gift 50`;
            const to = ctx.targetWho;
            if (to === who) return "You can't gift yourself.";
            return wallet(book => {
                const from = account(book, who, pushName);
                if (from.coins < amount) return `You only have ${from.coins} coins.`;
                from.coins -= amount;
                account(book, to).coins += amount;
                return { text: `🎁 Sent ${amount} coins to @${target.split("@")[0]}`, mentions: [target] };
            });
        }
        case "leaderboard": {
            const book = await store.getJson("wallets", {});
            const top = Object.values(book).sort((a, b) => b.coins - a.coins).slice(0, 10);
            return top.length ? "*🏆 LEADERBOARD*\n" + top.map((a, i) => `${i + 1}. ${a.name || "Player"} - ${a.coins}`).join("\n") : "No players yet.";
        }
    }
    return null;
}

const NAMES = [...Object.keys(LINES), "answer", "coinflip", "dice", "rate", "ship", "trivia", "riddle", "guess", "hangman", "tictactoe", "daily", "balance", "profile", "gift", "leaderboard"];

module.exports = { run, NAMES };
