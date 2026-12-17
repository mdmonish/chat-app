// Sends email through Resend (https://resend.com). Enabled when RESEND_API_KEY and EMAIL_FROM are set.
const isEnabled = () => Boolean(process.env.RESEND_API_KEY && process.env.EMAIL_FROM);

const sendEmail = async ({ to, subject, html, text }) => {
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ from: process.env.EMAIL_FROM, to: [to], subject, html, text }),
  });
  if (!res.ok) throw new Error(`Email failed (${res.status}): ${await res.text()}`);
};

module.exports = { isEnabled, sendEmail };
