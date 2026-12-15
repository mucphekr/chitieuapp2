const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function createWalletsFixture() {
    let settingsData = {
        categories: ['Ăn uống', 'Lương'],
        sources: ['Tiền mặt'],
        wallets: [{ id: 'w1', name: 'Ví 1', icon: '🏠' }, { id: 'w2', name: 'Ví 2', icon: '💰' }],
        recurring: [{ id: 'r1', description: 'Tiền nhà', category: 'Ăn uống', source: 'Tiền mặt' }]
    };
    const txDocs = new Map([
        ['t1', { id: 't1', category: 'Ăn uống', source: 'Tiền mặt', amount: 10000 }],
        ['t2', { id: 't2', category: 'Lương', source: 'Tiền mặt', amount: 500000 }]
    ]);
    let offline = false;
    const statusEl = { hidden: true, dataset: {}, textContent: '', classList: { toggle() {} } };

    const db = {
        async runTransaction(fn) {
            await fn({
                get: async () => ({ exists: true, data: () => JSON.parse(JSON.stringify(settingsData)) }),
                update: (_ref, patch) => { settingsData = { ...settingsData, ...patch }; }
            });
        },
        batch() {
            const ops = [];
            return {
                update(ref, patch) { ops.push(() => txDocs.set(ref.id, { ...txDocs.get(ref.id), ...patch })); },
                delete(ref) { ops.push(() => txDocs.delete(ref.id)); },
                async commit() { ops.forEach(op => op()); }
            };
        }
    };

    const context = {
        Map, Set, Array, String, Boolean, Promise, Error, Object, Math, setTimeout, clearTimeout,
        get navigator() { return { onLine: !offline }; },
        document: {
            activeElement: null,
            getElementById: id => id === 'app-status' ? statusEl : null,
            querySelectorAll: () => [],
            addEventListener() {},
            removeEventListener() {},
            createElement: () => ({ style: {}, dataset: {}, setAttribute() {} })
        },
        db,
        settingsReady: true,
        transactionsReady: true,
        get transactions() { return Array.from(txDocs.values()); },
        get categories() { return settingsData.categories; },
        get sources() { return settingsData.sources; },
        get wallets() { return settingsData.wallets; },
        walletTabsContainer: { children: [], querySelectorAll: () => [] },
        getSessionToken: () => ({ uid: 'u1', epoch: 1 }),
        isSessionCurrent: token => token && token.uid === 'u1' && token.epoch === 1,
        getUserSettingsDoc: () => ({
            async set(patch) { settingsData = { ...settingsData, ...patch }; }
        }),
        getUserTransactionsCol: () => ({
            doc: id => ({ id })
        }),
        updateAppReadiness() {},
        showAppToast() {}
    };

    vm.createContext(context);
    vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'wallets.js'), 'utf8'), context);

    return {
        context,
        get settings() { return settingsData; },
        get txDocs() { return txDocs; },
        setOffline(val) { offline = val; }
    };
}

test('addSettingValue rejects case-insensitive duplicates and adds distinct tags cleanly', async () => {
    const f = createWalletsFixture();
    const dupOk = await f.context.addSettingValue('categories', '  ăn uống  ', null);
    assert.equal(dupOk, false);
    assert.deepEqual(Array.from(f.settings.categories), ['Ăn uống', 'Lương']);

    const newOk = await f.context.addSettingValue('categories', '  Du lịch  ', null);
    assert.equal(newOk, true);
    assert.deepEqual(Array.from(f.settings.categories), ['Ăn uống', 'Lương', 'Du lịch']);
});

test('renameSettingValue updates settings, recurring templates, and historical transactions in batch', async () => {
    const f = createWalletsFixture();
    const ok = await f.context.renameSettingValue('categories', 'category', 'Ăn uống', 'Ăn uống & Cafe', true, null);
    assert.equal(ok, true);
    assert.deepEqual(Array.from(f.settings.categories), ['Ăn uống & Cafe', 'Lương']);
    assert.equal(f.settings.recurring[0].category, 'Ăn uống & Cafe');
    assert.equal(f.txDocs.get('t1').category, 'Ăn uống & Cafe');
    assert.equal(f.txDocs.get('t2').category, 'Lương');
});

test('offline awaitWithOfflineQueue resolves without hanging when network is unavailable', async () => {
    const f = createWalletsFixture();
    f.setOffline(true);
    const neverSettlingPromise = new Promise(() => {});
    const result = await f.context.awaitWithOfflineQueue(neverSettlingPromise, 30);
    assert.equal(result.queuedOffline, true);
});
