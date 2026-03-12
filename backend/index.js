require("dotenv").config();

const http = require("http");
const { setupRealtime } = require("./realtime");
const { prisma } = require("./prismaClient");
const { enqueueCriticalAlert } = require("./queue");
const { createApp } = require("./app");

const PORT = Number(process.env.PORT || 4000);

async function main() {
  const server = http.createServer();
  const realtime = setupRealtime(server);
  const app = createApp({ prisma, realtime, enqueueCriticalAlert });
  server.on("request", app);

  server.listen(PORT, () => {
    // eslint-disable-next-line no-console
    console.log(`Backend listening on http://localhost:${PORT}`);
    // eslint-disable-next-line no-console
    console.log(`WebSocket on ws://localhost:${PORT}/ws`);
  });
}

main().catch((e) => {
  console.error(e);
  prisma
    .$disconnect()
    .catch((err) => console.error(err));
  process.exitCode = 1;
});
