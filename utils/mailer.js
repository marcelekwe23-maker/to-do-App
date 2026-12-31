const nodemailer = require('nodemailer');

const transporter = nodemailer.createTransport({
  service: 'gmail',
  auth: {
    user: process.env.EMAIL_USER,
    pass: process.env.EMAIL_PASS
    // 💡 Uses your Gmail + 16-character Google App Password from .env / Netlify Env Vars
  }
});

async function sendVerificationEmail(toEmail, verifyUrl) {
  await transporter.sendMail({
    from: `"Neon Todo App" <${process.env.EMAIL_USER}>`,
    to: toEmail,
    subject: 'Verify your Neon Todo account',
    html: `<h2>Welcome!</h2><p>Click below to verify your email:</p><a href="${verifyUrl}">Verify My Account</a>`
  });
}

module.exports = { sendVerificationEmail };