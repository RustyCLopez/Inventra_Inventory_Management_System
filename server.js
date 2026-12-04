const mongoose = require('mongoose');
const { initialize } = require('./services/runtime');
async function start() {
  let server;
  try {
    const app = await initialize();
    const port = app.locals.config.port;
    server = await new Promise((resolve, reject) => {
      const listener = app.listen(port, '127.0.0.1', (error) => {
        if (error) {
          if (error.code === 'EADDRINUSE')
            error.message = `Port ${port} is already in use. Stop the running server or change PORT in .env.`;
          reject(error);
          return;
        }
        resolve(listener);
      });
    });
  } catch (error) {
    await mongoose.disconnect();
    throw error;
  }
  console.log(`Inventra is running at http://localhost:${server.address().port}`);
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
