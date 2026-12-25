const { TelegramClient } = require('telegram');
const { StringSession } = require('telegram/sessions');
const config = require('./config');

let client = null;

async function connectTelegram() {
  if (client) return client;

  client = new TelegramClient(new StringSession(config.session), config.apiId, config.apiHash, {
    connectionRetries: 5,
    useWSS: true
  });

  await client.connect();

  const me = await client.getMe();
  if (!me) {
    throw new Error('Telegram personal-account session is not authorized.');
  }
  if (me.className === 'User' && me.deleted) {
    throw new Error('Telegram personal-account session is deactivated.');
  }

  const label = me.username ? '@' + me.username : (me.firstName || 'account');
  console.log(`[telegram] Authenticated personal account: ${label}`);
  return client;
}

function getClient() {
  return client;
}

module.exports = { connectTelegram, getClient };
