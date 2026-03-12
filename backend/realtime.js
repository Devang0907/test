const { WebSocketServer } = require("ws");

function setupRealtime(server) {
  const wss = new WebSocketServer({ server, path: "/ws" });

  function broadcast(obj) {
    const data = JSON.stringify(obj);
    for (const client of wss.clients) {
      if (client.readyState === 1) client.send(data);
    }
  }

  wss.on("connection", (socket) => {
    socket.send(JSON.stringify({ type: "hello", ts: Date.now() }));
  });

  return { wss, broadcast };
}

module.exports = { setupRealtime };

