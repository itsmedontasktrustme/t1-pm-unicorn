const app = require("./server");
const { port } = require("./config");

const server = app.listen(port, () => {
  console.log(`Audit backend listening on ${port}`);
});

function shutdown() {
  server.close((err) => {
    if (err) {
      console.error(err);
      process.exit(1);
    }
    process.exit(0);
  });
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
