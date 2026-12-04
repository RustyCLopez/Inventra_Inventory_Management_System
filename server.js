const mongoose = require('mongoose');
const { initialize } = require('./services/runtime');
async function start() {
  const app = await initialize();
  const server = app.listen(app.locals.config.port, '127.0.0.1', () =>
    console.log(`Inventra is running at http://localhost:${server.address().port}`)
  );
  async function stop() {
    server.close(async () => {
      await mongoose.disconnect();
      process.exit(0);
    });
  }
  process.once('SIGINT', stop);
  process.once('SIGTERM', stop);
  return server;
}
if (require.main === module)
  start().catch((error) => {
    console.error(`Startup failed: ${error.message}`);
    process.exitCode = 1;
  });
module.exports = { start };
