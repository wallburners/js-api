import mail from '../utils/mail.js';

mail.send({
  from: process.argv[2] ?? 'support@wallburners.art',
  to: 'antoine@wallburners.art',
  subject: `This is a test mail  at ${Date()}`,
  html: '<p>Test body is in <strong>HTML</strong></p>',
});
