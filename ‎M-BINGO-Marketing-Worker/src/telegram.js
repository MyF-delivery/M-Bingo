const { TelegramClient } = require('telegram');
const { StringSession } = require('telegram/sessions');
const config = require('./config');

let client;

async function connectTelegram() {
  if (client) return client;
  client = new TelegramClient(new StringSession(config.session), config.apiId, config.apiHash, {
    connectionRetries: 5,
    useWSS: true
  });
  await client.connect();
  const me = await client.getMe();
  if (!me || me.deleted) throw new Error('Telegram personal-account session is not authorized.');
  console.log(`[telegram] Authenticated personal account: ${me.username ? '@' + me.username : me.firstName || 'account'}`);
  return client;
}

module.exports = { connectTelegram };
