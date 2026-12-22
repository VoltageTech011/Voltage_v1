// WhatsApp session saved through store.js, so it can survive restarts.
const store = require("./store");

async function useStoreAuthState(baileys) {
    const { initAuthCreds, BufferJSON, proto } = baileys;
    const read = async key => {
        const raw = await store.get("auth:" + key);
        return raw === null ? null : JSON.parse(raw, BufferJSON.reviver);
    };
    const write = (key, value) =>
        store.set("auth:" + key, JSON.stringify(value, BufferJSON.replacer));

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
                        await store.del("auth:" + key);
                        used.delete(key);
                    }
                }
            }
            await store.setJson("auth-index", [...used]);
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
    for (const key of await store.getJson("auth-index", [])) await store.del("auth:" + key);
    await store.del("auth-index");
    await store.del("auth:creds");
}

module.exports = { useStoreAuthState, hasSession, clearSession };
