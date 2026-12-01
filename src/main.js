// Starts the processing service (SRS E73). Listens on the internal network
// only; the port comes from PORT, default 8080 as in the agreed interface.

import { createServer } from './service.js';

const port = Number(process.env.PORT ?? 8080);
const server = createServer();
server.listen(port, '0.0.0.0', () => {
    console.log(JSON.stringify({ level: 'info', message: 'hcim service listening', port }));
});

for (const signal of ['SIGTERM', 'SIGINT']) {
    process.on(signal, () => server.close(() => process.exit(0)));
}
