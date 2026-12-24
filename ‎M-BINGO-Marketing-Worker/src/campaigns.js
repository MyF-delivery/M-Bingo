// Copy is intentionally conservative: no guaranteed winnings or income claims.
const campaigns = [
`🎉 ጨዋታው ደርሷል! ኤም ቢንጎን ይቀላቀሉ።

M-BINGO ይጫወቱ፣ ከጓደኞችዎ ጋር ይዝናኑ!
🎁 ለአዲስ ብቁ ምዝገባ 50 ETB ቦነስ እና ለተሳካ ብቁ ሪፈራል 20 ETB ቦነስ የሚመለከቱ የዘመቻ ሁኔታዎች አሉ።
ዝርዝሩንና ብቁነትን በቦቱ ያረጋግጡ።

👉 https://t.me/M_bingo_bot`,
`🎮 Enjoy your time with M-BINGO!

Join the Telegram game, register and check the current promotion.
🎁 Eligible new registrations may receive 50 ETB, and eligible successful referrals may receive 20 ETB, subject to the published campaign terms.

Check eligibility and conditions in the bot:
👉 https://t.me/M_bingo_bot`
];

function getCampaign(lastHash) {
  const crypto = require('crypto');
  const choices = campaigns.map(content => ({
    content,
    hash: crypto.createHash('sha256').update(content).digest('hex')
  })).filter(item => item.hash !== lastHash);
  const selected = choices[0] || {
    content: campaigns[0],
    hash: crypto.createHash('sha256').update(campaigns[0]).digest('hex')
  };
  return selected;
}

module.exports = { getCampaign };
