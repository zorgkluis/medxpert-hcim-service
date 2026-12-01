// The processing service of the medxpert PGO (story PGO-61, piece 1).
//
// SRS E73: loads @minvws/mgo-hcim unchanged and offers it over the internal
// interface agreed in contracts/hcim-service-api.yaml (version 0.2.0) of
// zorgkluis/medxpert-pgo. What the package returns is passed through as it is.
// SRS E164: every answer names the seven packages of the ministry with their
// exact versions; the service holds no state, so the same input gives the
// same answer.
// SRS E162: every entry of a bundle gets one item, also when the package
// cannot process it.
// SRS E72, SRS E100: the versions are read from the installed packages.
//
// The service stores nothing and logs no content of a bundle.

import http from 'node:http';
import { readFileSync } from 'node:fs';
import { getMgoResource, getSummary, getDetails } from '@minvws/mgo-hcim';

const MAX_BODY_BYTES = 10 * 1024 * 1024;
const FHIR_VERSIONS = new Set(['R3', 'R4']);
const MINISTRY_PACKAGES = [
    '@minvws/mgo-fhir',
    '@minvws/mgo-hcim',
    '@minvws/mgo-hcim-parse',
    '@minvws/mgo-hcim-ui',
    '@minvws/mgo-intl',
    '@minvws/mgo-logging',
    '@minvws/mgo-utils',
];

// The package logs through this object; it may print parts of a resource, so
// nothing it says reaches our log.
const SILENT = { debug() {}, info() {}, warn() {}, error() {}, log() {} };

const DEFAULT_LOG = {
    debug() {},
    info: (message, fields) => console.log(JSON.stringify({ level: 'info', message, ...fields })),
    warn: (message, fields) => console.warn(JSON.stringify({ level: 'warn', message, ...fields })),
    error: (message, fields) => console.error(JSON.stringify({ level: 'error', message, ...fields })),
};

export function installedPackages() {
    return MINISTRY_PACKAGES.map((name) => {
        const file = new URL(`../node_modules/${name}/package.json`, import.meta.url);
        return { name, version: JSON.parse(readFileSync(file, 'utf8')).version };
    });
}

class RequestError extends Error {
    constructor(status, code) {
        super(code);
        this.status = status;
        this.code = code;
    }
}

function readBody(req) {
    return new Promise((resolve, reject) => {
        const chunks = [];
        let size = 0;
        let tooLarge = false;
        req.on('data', (chunk) => {
            if (tooLarge) return;
            size += chunk.length;
            if (size > MAX_BODY_BYTES) {
                // Answer at once instead of reading the rest of the stream.
                tooLarge = true;
                chunks.length = 0;
                req.pause();
                reject(new RequestError(413, 'too_large'));
                return;
            }
            chunks.push(chunk);
        });
        req.on('end', () => {
            if (!tooLarge) resolve(Buffer.concat(chunks).toString('utf8'));
        });
        req.on('error', reject);
    });
}

function parseRequest(text) {
    let body;
    try {
        body = JSON.parse(text);
    } catch {
        throw new RequestError(400, 'not_json');
    }
    const bundle = body?.bundle;
    if (!bundle || bundle.resourceType !== 'Bundle' || !Array.isArray(bundle.entry)) {
        throw new RequestError(400, 'not_a_bundle');
    }
    if (!FHIR_VERSIONS.has(body.fhirVersion)) {
        throw new RequestError(400, 'unknown_fhir_version');
    }
    return { bundle, fhirVersion: body.fhirVersion };
}

export function makeSchemas(bundle, fhirVersion) {
    const parsed = bundle.entry.map((entry) => {
        const resource = entry?.resource;
        const base = {
            resourceType: typeof resource?.resourceType === 'string' ? resource.resourceType : 'unknown',
            ...(typeof resource?.id === 'string' ? { resourceId: resource.id } : {}),
        };
        try {
            const mgo = resource ? getMgoResource(resource, { fhirVersion, log: SILENT }) : undefined;
            return mgo ? { base, mgo } : { base, outcome: 'unsupported' };
        } catch (error) {
            return { base, outcome: 'failed', reason: describe(error) };
        }
    });
    const resources = parsed.filter((p) => p.mgo).map((p) => p.mgo);

    return parsed.map((p, index) => {
        if (!p.mgo) {
            return { index, ...p.base, outcome: p.outcome, ...(p.reason ? { reason: p.reason } : {}) };
        }
        try {
            const summary = getSummary(p.mgo, { resources });
            const detail = getDetails(p.mgo, { resources });
            return { index, ...p.base, outcome: 'ok', summary, detail };
        } catch (error) {
            return { index, ...p.base, outcome: 'failed', reason: describe(error) };
        }
    });
}

// Only the kind of error, never its message: a message of the package may
// quote a value from the bundle.
function describe(error) {
    return `${error?.name ?? 'Error'} in @minvws/mgo-hcim`;
}

function send(res, status, body, { close = false } = {}) {
    const text = JSON.stringify(body);
    const headers = { 'content-type': 'application/json', 'content-length': Buffer.byteLength(text) };
    if (close) headers.connection = 'close';
    res.writeHead(status, headers);
    res.end(text, () => { if (close) res.req.destroy(); });
}

export function createServer({ log = DEFAULT_LOG } = {}) {
    const packages = installedPackages();

    return http.createServer(async (req, res) => {
        try {
            const path = new URL(req.url, 'http://service').pathname;
            if (req.method === 'GET' && path === '/health') return send(res, 200, { status: 'ok' });
            if (req.method === 'GET' && path === '/v1/version') return send(res, 200, { packages });
            if (req.method !== 'POST' || path !== '/v1/schemas') return send(res, 404, { error: 'not_found' });

            const { bundle, fhirVersion } = parseRequest(await readBody(req));
            const items = makeSchemas(bundle, fhirVersion);
            const counts = { ok: 0, unsupported: 0, failed: 0 };
            items.forEach((item) => { counts[item.outcome] += 1; });
            log.info('schemas made', { fhirVersion, entries: items.length, ...counts });
            return send(res, 200, { packages, items });
        } catch (error) {
            if (error instanceof RequestError) {
                log.warn('request refused', { code: error.code });
                return send(res, error.status, { error: error.code }, { close: error.status === 413 });
            }
            log.error('unexpected error', { kind: error?.name ?? 'Error' });
            return send(res, 500, { error: 'internal' });
        }
    });
}
