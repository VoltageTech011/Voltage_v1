// WhatsApp session saved through store.js, so it can survive restarts.
const store = require("./store");

// Logging out starts a new generation, so a socket that is closing can't save the old login back.
let generation = 0;
const writing = new Set();

async function useStoreAuthState(baileys) {
    const born = generation;
    // Skips writes from an old session, and remembers the ones still on their way.
    const track = work => {
        if (born !== generation) return Promise.resolve();
        const job = work();
        writing.add(job);
        return job.finally(() => writing.delete(job));
    };
    const { initAuthCreds, BufferJSON, proto } = baileys;
    const read = async key => {
        const raw = await store.get("auth:" + key);
        return raw === null ? null : JSON.parse(raw, BufferJSON.reviver);
    };
    const write = (key, value) =>
        track(() => store.set("auth:" + key, JSON.stringify(value, BufferJSON.replacer)));

    const creds = (await read("creds")) || initAuthCreds();
    const used = new Set(await store.getJson("auth-index", []));

    const keys = {
        async get(type, ids) {
            const result = {};
            await Promise.all(ids.map(async id => {
                let value = await read(`${type}-${id}`);
                if (value && type === "app-state-sync-key") {
                    value = proto.Message.AppStateSyncKeyData.create(value);
                }
                if (value) result[id] = value;
            }));
            return result;
        },
        async set(data) {
            for (const type in data) {
                for (const id in data[type]) {
                    const key = `${type}-${id}`;
                    const value = data[type][id];
                    if (value) {
                        await write(key, value);
                        used.add(key);
                    } else {
                        await track(() => store.del("auth:" + key));
                        used.delete(key);
                    }
                }
            }
            await track(() => store.setJson("auth-index", [...used]));
        }
    };

    return {
        state: { creds, keys },
        saveCreds: () => write("creds", creds)
    };
}

async function hasSession() {
    const raw = await store.get("auth:creds");
    if (raw === null) return false;
    const creds = JSON.parse(raw);
    return Boolean(creds.registered || creds.account);
}

async function clearSession() {
    generation++;
    await Promise.allSettled([...writing]);
    // Everything under "auth:", including keys an earlier logout left behind.
    await store.delPrefix("auth:");
    await store.del("auth-index");
}

module.exports = { useStoreAuthState, hasSession, clearSession };
