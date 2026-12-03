import { createApp } from './app';

const DEFAULT_PORT = 3000;

const port = Number.parseInt(process.env.PORT ?? String(DEFAULT_PORT), 10);

const app = createApp();

app.listen(port, () => {
    console.info(`HTTP server listening on port ${port}`);
});