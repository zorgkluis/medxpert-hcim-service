// The processing service of the medxpert PGO (story PGO-61, piece 1).
//
// SRS E73: loads @minvws/mgo-hcim unchanged and offers it over the internal
// interface agreed in contracts/hcim-service-api.yaml of zorgkluis/medxpert-pgo.
// SRS E164: every answer names the exact version of the package.
//
// Placeholder: the tests are written first and must fail on this version.

import http from 'node:http';

export function createServer({ log } = {}) {
    return http.createServer((req, res) => {
        res.writeHead(501, { 'content-type': 'application/json' });
        res.end(JSON.stringify({ error: 'not_implemented' }));
    });
}
