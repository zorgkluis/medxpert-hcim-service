// Tests for the processing service around @minvws/mgo-hcim (story PGO-61,
// piece 1).
//
// Derived from the agreed interface, contracts/hcim-service-api.yaml in
// zorgkluis/medxpert-pgo (settled on 1 December 2026), and from acceptance
// criteria 20 and 24 of US-P03 v1.1 chapter 7, not from the code:
//
// SRS E73   the package of the ministry runs unchanged, as its own process
//           behind our own interface; the service passes its output through.
// SRS E164  the display schema can be made again from the bundle, and the
//           version of the package that made it is recorded; same version and
//           same input give the same schema.
// SRS E72, SRS E100  the exact versions of the packages of the ministry are
//           known, for the register of components.
// SRS E162  nothing is dropped silently: an entry the package cannot process
//           still has an item in the answer.
// SRS E195  a time is shown in Dutch time, with the summer or winter time
//           that applied on that date.
//
// No real personal data: the bundle in test/fixtures is made up for these
// tests and is not taken from any test set of a third party.

import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { getMgoResource, getSummary, getDetails } from '@minvws/mgo-hcim';

import { createServer } from '../src/service.js';

const EXPECTED_HCIM_VERSION = '0.1.3';
const bundle = JSON.parse(readFileSync(new URL('./fixtures/lab-bundle.json', import.meta.url), 'utf8'));

const logged = [];
const captureLog = {
    debug: (...a) => logged.push(a),
    info: (...a) => logged.push(a),
    warn: (...a) => logged.push(a),
    error: (...a) => logged.push(a),
};

let server;
let base;

before(async () => {
    server = createServer({ log: captureLog });
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    base = `http://127.0.0.1:${server.address().port}`;
});

after(() => new Promise((resolve) => server.close(resolve)));

function postSchemas(body) {
    return fetch(`${base}/v1/schemas`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: typeof body === 'string' ? body : JSON.stringify(body),
    });
}

const EXPECTED_PACKAGES = [
    { name: '@minvws/mgo-fhir', version: '0.1.3' },
    { name: '@minvws/mgo-hcim', version: EXPECTED_HCIM_VERSION },
    { name: '@minvws/mgo-hcim-parse', version: '0.1.3' },
    { name: '@minvws/mgo-hcim-ui', version: '0.1.3' },
    { name: '@minvws/mgo-intl', version: '0.1.3' },
    { name: '@minvws/mgo-logging', version: '0.1.2' },
    { name: '@minvws/mgo-utils', version: '0.1.4' },
];

test('SRS E164: the answer names all seven packages of the ministry with their exact versions', async () => {
    const res = await postSchemas({ fhirVersion: 'R3', bundle });
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.deepEqual(body.packages, EXPECTED_PACKAGES);
});

test('SRS E162: every entry of the bundle has one item, in the same order', async () => {
    const body = await (await postSchemas({ fhirVersion: 'R3', bundle })).json();
    assert.equal(body.items.length, bundle.entry.length);
    body.items.forEach((item, i) => {
        assert.equal(item.index, i);
        assert.equal(item.resourceType, bundle.entry[i].resource.resourceType);
        assert.equal(item.resourceId, bundle.entry[i].resource.id);
    });
});

test('SRS E73: a known resource gets the summary and detail of the package, unchanged', async () => {
    const body = await (await postSchemas({ fhirVersion: 'R3', bundle })).json();
    const item = body.items[0];
    assert.equal(item.outcome, 'ok');

    // What the package itself makes from the same resource, called directly.
    const silent = { debug() {}, info() {}, warn() {}, error() {}, log() {} };
    const mgo = getMgoResource(bundle.entry[0].resource, { fhirVersion: 'R3', log: silent });
    const resources = [mgo];
    assert.deepEqual(item.summary, JSON.parse(JSON.stringify(getSummary(mgo, { resources }))));
    assert.deepEqual(item.detail, JSON.parse(JSON.stringify(getDetails(mgo, { resources }))));
    assert.equal(item.reason, undefined);
});

test('SRS E162: an entry the package does not know is reported, not dropped', async () => {
    const body = await (await postSchemas({ fhirVersion: 'R3', bundle })).json();
    const item = body.items[1];
    assert.equal(item.resourceType, 'Basic');
    assert.equal(item.outcome, 'unsupported');
    assert.equal(item.summary, undefined);
    assert.equal(item.detail, undefined);
});

test('SRS E164: the same bundle twice gives exactly the same answer', async () => {
    const firstResponse = await postSchemas({ fhirVersion: 'R3', bundle });
    const secondResponse = await postSchemas({ fhirVersion: 'R3', bundle });
    assert.equal(firstResponse.status, 200);
    assert.equal(secondResponse.status, 200);
    const first = await firstResponse.text();
    const second = await secondResponse.text();
    assert.equal(first, second);
    assert.equal(JSON.parse(first).items[0].outcome, 'ok');
});

test('contract: a request that is not a bundle is refused as a whole', async () => {
    const res = await postSchemas({ fhirVersion: 'R3', bundle: { resourceType: 'Observation' } });
    assert.equal(res.status, 400);
    assert.deepEqual(await res.json(), { error: 'not_a_bundle' });
});

test('contract: an unknown FHIR version is refused as a whole', async () => {
    const res = await postSchemas({ fhirVersion: 'R5', bundle });
    assert.equal(res.status, 400);
    assert.deepEqual(await res.json(), { error: 'unknown_fhir_version' });
});

test('contract: a body that is not JSON is refused', async () => {
    const res = await postSchemas('{ this is not json');
    assert.equal(res.status, 400);
    assert.deepEqual(await res.json(), { error: 'not_json' });
});

test('contract: a bundle larger than 10 MB is refused', async () => {
    const padding = 'x'.repeat(10 * 1024 * 1024 + 1);
    const res = await postSchemas({ fhirVersion: 'R3', bundle: { ...bundle, padding } });
    assert.equal(res.status, 413);
});

test('contract: the service logs no content of a bundle', async () => {
    logged.length = 0;
    await postSchemas({ fhirVersion: 'R3', bundle });
    await postSchemas({ fhirVersion: 'R3', bundle: { resourceType: 'Observation' } });
    const text = JSON.stringify(logged);
    for (const content of ['14957-5', 'Albumine', 'synthetic-patient-1', 'synthetic-albumin-1', '281302008']) {
        assert.ok(!text.includes(content), `log contains bundle content: ${content}`);
    }
});

test('SRS E72, SRS E100: the version route names every package of the ministry with its installed version', async () => {
    const res = await fetch(`${base}/v1/version`);
    assert.equal(res.status, 200);
    const { packages } = await res.json();
    assert.deepEqual(packages.map((p) => p.name), EXPECTED_PACKAGES.map((p) => p.name));
    for (const p of packages) {
        const installed = JSON.parse(
            readFileSync(new URL(`../node_modules/${p.name}/package.json`, import.meta.url), 'utf8'),
        ).version;
        assert.equal(p.version, installed, p.name);
    }
});

test('SRS E100: the lock file pins the packages of the ministry to the agreed versions', () => {
    const lock = JSON.parse(readFileSync(new URL('../package-lock.json', import.meta.url), 'utf8'));
    const pinned = Object.fromEntries(
        Object.entries(lock.packages)
            .filter(([path]) => path.startsWith('node_modules/@minvws/'))
            .map(([path, info]) => [path.replace('node_modules/', ''), info.version]),
    );
    assert.deepEqual(pinned, {
        '@minvws/mgo-fhir': '0.1.3',
        '@minvws/mgo-hcim': '0.1.3',
        '@minvws/mgo-hcim-parse': '0.1.3',
        '@minvws/mgo-hcim-ui': '0.1.3',
        '@minvws/mgo-intl': '0.1.3',
        '@minvws/mgo-logging': '0.1.2',
        '@minvws/mgo-utils': '0.1.4',
    });
});

test('contract: the health route answers ok', async () => {
    const res = await fetch(`${base}/health`);
    assert.equal(res.status, 200);
    assert.deepEqual(await res.json(), { status: 'ok' });
});

test('contract: a query string does not change the route', async () => {
    const res = await fetch(`${base}/health?probe=liveness`);
    assert.equal(res.status, 200);
    assert.deepEqual(await res.json(), { status: 'ok' });
});

test('SRS E73: every display value in the schema is text, also for a value with many digits', async () => {
    const precise = structuredClone(bundle);
    precise.entry[0].resource.valueQuantity.value = 12345678901234567890.123;
    const body = await (await postSchemas({ fhirVersion: 'R3', bundle: precise })).json();
    const values = [];
    const walk = (n) => {
        if (Array.isArray(n)) n.forEach(walk);
        else if (n && typeof n === 'object') {
            if (n.value && typeof n.value === 'object' && 'display' in n.value) values.push(n.value.display);
            Object.values(n).forEach(walk);
        }
    };
    walk([body.items[0].summary, body.items[0].detail]);
    assert.ok(values.length > 0);
    for (const v of values) assert.equal(typeof v, 'string', JSON.stringify(v));
});

// SRS E195: a time is shown in Dutch time, in summer
// and in winter and on the two days the clock changes. The package formats a
// time in the time zone of the process; the image sets Europe/Amsterdam. Until
// 1 December 2026 the image ran on UTC, and 10:00 in summer showed as 08:00.
const TIMES = [
    ['2026-07-15T10:00:00+02:00', '15 juli 2026 om 10:00', 'GMT+2'],
    ['2026-01-15T10:00:00+01:00', '15 januari 2026 om 10:00', 'GMT+1'],
    ['2026-03-29T01:30:00+01:00', '29 maart 2026 om 01:30', 'GMT+1'],
    ['2026-03-29T03:30:00+02:00', '29 maart 2026 om 03:30', 'GMT+2'],
    ['2026-10-25T02:30:00+02:00', '25 oktober 2026 om 02:30', 'GMT+2'],
    ['2026-10-25T02:30:00+01:00', '25 oktober 2026 om 02:30', 'GMT+1'],
    ['2026-07-15T08:00:00Z', '15 juli 2026 om 10:00', 'GMT+2'],
];

function measurementAt(id, when) {
    return {
        resource: {
            resourceType: 'Observation', id,
            meta: { profile: ['http://nictiz.nl/fhir/StructureDefinition/zib-BodyWeight'] },
            status: 'final',
            code: { coding: [{ system: 'http://loinc.org', code: '29463-7' }] },
            effectiveDateTime: when,
            valueQuantity: { value: 70, unit: 'kg', system: 'http://unitsofmeasure.org', code: 'kg' },
        },
    };
}

test('SRS E195: a time is shown in Dutch time, in summer, in winter and when the clock changes', async () => {
    const times = { resourceType: 'Bundle', type: 'searchset', entry: TIMES.map(([when], i) => measurementAt(`synthetic-time-${i}`, when)) };
    const body = await (await postSchemas({ fhirVersion: 'R3', bundle: times })).json();
    const shown = (n, out = []) => {
        if (Array.isArray(n)) n.forEach((c) => shown(c, out));
        else if (n && typeof n === 'object') {
            if (n.value && typeof n.value === 'object' && typeof n.value.display === 'string') out.push(n.value.display);
            Object.values(n).forEach((c) => shown(c, out));
        }
        return out;
    };
    TIMES.forEach(([when, summary, offset], i) => {
        const item = body.items[i];
        assert.equal(item.outcome, 'ok', when);
        assert.ok(shown(item.summary).includes(summary), `${when}: summary ${JSON.stringify(shown(item.summary))}`);
        assert.ok(shown(item.detail).includes(`${summary}:00 ${offset}`), `${when}: detail ${JSON.stringify(shown(item.detail))}`);
    });
});
