const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
function setup() {
  const target = path.join(__dirname, '..', '.env');
  if (fs.existsSync(target)) {
    console.log('.env already exists; its keys were preserved.');
    return;
  }
  const content = `NODE_ENV=development\nPORT=3000\nMONGODB_URI=mongodb://127.0.0.1:27017/inventra?replicaSet=rs0\nSESSION_SECRET=${crypto.randomBytes(48).toString('hex')}\nENCRYPTION_KEY=${crypto.randomBytes(32).toString('hex')}\nSHOW_DEMO_ACCOUNTS=false\n`;
  fs.writeFileSync(target, content, { flag: 'wx', mode: 0o600 });
  console.log(
    'Created an ignored .env with random secrets. Configure MONGODB_URI for Atlas, or run npm run demo.'
  );
}
if (require.main === module) setup();
module.exports = setup;
