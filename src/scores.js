// .score shows live football scores and today's fixtures, from ESPN's public scoreboard.
const NAMES = ["score"];
const LEAGUES = [
    ["eng.1", "Premier League", /^(epl|premier( league)?|england)$/],
    ["uefa.champions", "Champions League", /^(ucl|champions( league)?)$/],
    ["esp.1", "La Liga", /^(la ?liga|spain)$/],
    ["ita.1", "Serie A", /^(serie a|italy)$/],
    ["ger.1", "Bundesliga", /^(bundesliga|germany)$/],
    ["fra.1", "Ligue 1", /^(ligue ?1|france)$/],
    ["uefa.europa", "Europa League", /^(uel|europa( league)?)$/],
    ["nga.1", "Nigeria Premier League", /^(npfl|nigeria)$/]
];
// A few short names people use for clubs.
const SHORT = { "man u": "manchester united", "man utd": "manchester united", "man city": "manchester city", barca: "barcelona", psg: "paris saint-germain", spurs: "tottenham" };

async function board([code, title]) {
    const response = await fetch(`https://site.api.espn.com/apis/site/v2/sports/soccer/${code}/scoreboard`, { signal: AbortSignal.timeout(15000) });
    if (!response.ok) throw new Error("no answer");
    const { events = [] } = await response.json();
    return { title, events };
}

// Lagos time.
const when = at => new Date(new Date(at).getTime() + 3600000).toISOString().slice(5, 16).replace("-", "/").replace("T", " ");

function line(event) {
    const teams = event.competitions?.[0]?.competitors || [];
    const home = teams.find(t => t.homeAway === "home"), away = teams.find(t => t.homeAway === "away");
    if (!home || !away) return null;
    const a = home.team?.displayName, b = away.team?.displayName;
    const { state, shortDetail = "" } = event.status?.type || {};
    if (state === "pre") return `🕒 ${a} vs ${b} (${when(event.date)})`;
    return `${state === "in" ? "🔴" : "✅"} ${a} *${home.score} - ${away.score}* ${b} (${shortDetail})`;
}

async function run(name, { p, arg, reply }) {
    let wanted = arg.trim().toLowerCase().slice(0, 40);
    wanted = SHORT[wanted] || wanted;
    const league = LEAGUES.find(l => l[2].test(wanted));
    const team = league ? "" : wanted;
    // Nothing named: the three most watched. A team: look everywhere.
    const chosen = league ? [league] : team ? LEAGUES : LEAGUES.slice(0, 3);
    const boards = (await Promise.allSettled(chosen.map(board))).filter(r => r.status === "fulfilled").map(r => r.value);
    if (!boards.length) return reply("I couldn't reach the scores right now. Try again shortly.");
    const sections = boards.map(({ title, events }) => {
        const rows = events.filter(e => !team || (e.competitions?.[0]?.competitors || []).some(c => String(c.team?.displayName).toLowerCase().includes(team)))
            .slice(0, 10).map(line).filter(Boolean);
        return rows.length ? `*${title}*\n${rows.join("\n")}` : null;
    }).filter(Boolean);
    if (!sections.length) return reply(`No match listed for ${team || league[1]} right now. Try ${p}score or ${p}score epl`);
    return reply(`⚽ *SCORES*\n\n${sections.join("\n\n")}\n\n_Lagos time. ${p}score epl, ucl, laliga or a team name._`);
}

module.exports = { NAMES, run };
