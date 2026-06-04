const nodemailer = require('nodemailer');

let transporter = null;
let transporterReady = false;

const getTransporter = async () => {
  if (transporterReady) return transporter;

  const isDev = process.env.NODE_ENV !== 'production';

  if (!process.env.EMAIL_HOST) {
    if (isDev) {
      const testAccount = await nodemailer.createTestAccount();
      transporter = nodemailer.createTransport({
        host: 'smtp.ethereal.email',
        port: 587,
        secure: false,
        auth: {
          user: testAccount.user,
          pass: testAccount.pass,
        },
      });
      console.log('\n📧  Ethereal test account created:', testAccount.user);
    } else {
      // In production without an EMAIL_HOST configured, we cannot send emails.
      // We will create a dummy transporter that just logs to console to prevent hanging.
      transporter = {
        sendMail: async (info) => {
          console.log('\n📧 [MOCK EMAIL] Verification Email intercept:\n', info);
          return { messageId: 'mock-id' };
        }
      };
    }
  } else {
    transporter = nodemailer.createTransport({
      host: process.env.EMAIL_HOST,
      port: parseInt(process.env.EMAIL_PORT || '587'),
      secure: process.env.EMAIL_SECURE === 'true',
      auth: {
        user: process.env.EMAIL_USER,
        pass: process.env.EMAIL_PASS,
      },
    });
  }

  transporterReady = true;
  return transporter;
};

const sendVerificationEmail = async (email, token) => {
  const frontendUrl = process.env.FRONTEND_URL || 'http://localhost:5174';
  const verifyUrl = `${frontendUrl}/verify-email?token=${token}`;

  const t = await getTransporter();

  const info = await t.sendMail({
    from: `"DocuParse AI" <noreply@docuparse.ai>`,
    to: email,
    subject: 'Verify your DocuParse AI account',
    html: `
      <div style="font-family: Inter, -apple-system, sans-serif; max-width: 520px; margin: 0 auto; padding: 48px 32px; background: #ffffff;">
        <div style="margin-bottom: 36px; display:flex; align-items:center; gap:10px;">
          <div style="width:32px;height:32px;background:#4F46E5;border-radius:8px;display:inline-block;vertical-align:middle;"></div>
          <span style="font-size:18px;font-weight:800;color:#0D0F1C;vertical-align:middle;margin-left:10px;">DocuParse AI</span>
        </div>
        <h2 style="font-size:22px;font-weight:700;color:#0D0F1C;margin:0 0 12px;">Verify your email address</h2>
        <p style="color:#5A6172;font-size:15px;line-height:1.65;margin:0 0 32px;">
          Thanks for signing up! Click the button below to verify your email address and activate your account.
        </p>
        <a href="${verifyUrl}" style="display:inline-block;background:#4F46E5;color:#ffffff;padding:14px 32px;border-radius:8px;text-decoration:none;font-weight:600;font-size:15px;letter-spacing:-0.01em;">
          Verify Email Address
        </a>
        <p style="color:#9AA0B0;font-size:13px;margin-top:40px;line-height:1.6;border-top:1px solid #E4E7EE;padding-top:24px;">
          If you didn't create this account, you can safely ignore this email.<br/>
          This link expires in 24 hours.
        </p>
      </div>
    `,
  });

  const previewUrl = nodemailer.getTestMessageUrl(info);
  if (previewUrl) {
    console.log('\n========================================');
    console.log('📧  Email preview URL (click to view):');
    console.log(previewUrl);
    console.log('========================================\n');
  }

  return previewUrl || null;
};

module.exports = { sendVerificationEmail };
