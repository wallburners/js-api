import mail from '../utils/mail.js';

mail.send({
  from: mail.SUPPORT_EMAIL,
  to: 'antoine@wallburners.art',
  subject: `This is a test mail  at ${Date()}`,
  html: '<p>Test body is in <strong>HTML</strong></p>',
});
