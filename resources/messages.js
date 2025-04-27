export default {
  connect: {
    'wallburners.art': {
      en: 'Please sign this unique string to connect to Wallburners.art',
      fr: 'Merci de signer cette chaine unique pour vous connecter à Wallburners.art',
    },
    'perrotin.com': {
      en: 'Please sign this unique string to connect to perrotin.com',
      fr: 'Merci de signer cette chaine unique pour vous connecter à perrotin.com',
    },
    '99cameras.club': {
      en: 'Please sign this unique string to connect to 99cameras.club',
    },
    'moonspace.io': {
      en: 'Please sign this unique string to connect to moonspace.io',
      fr: 'Merci de signer cette chaine unique pour vous connecter à moonspace.io',
    },
    'nftbook.be': {
      en: 'Please sign this unique string to connect to nftbook.be',
      fr: 'Merci de signer cette chaine unique pour vous connecter à nftbook.be',
    },
  },
  strongauthentication: {
    en: 'For additional security, please sign this unique string',
    fr: 'Pour plus de sécurité, merci de signer cette chaine unique',
  },
  verifemail: {
    en: {
      subject: 'Email verification',
      html: (collInfo, link) => `<p>Hello ${collInfo.name},</p>
            <p>We need you to <a href="${link}">click here</a> to
            validate the email ${collInfo.email} on your
            account. This link expires in 15 minutes.</p>
            <p>Best regards,</p>`,
    },
    fr: {
      subject: 'Validation de votre email',
      html: (collInfo, link) => `<p>Bonjour ${collInfo.name},</p>
            <p>Pour valider votre email ${collInfo.email} pour votre
            compte, merci de <a href="${link}">cliquer ici</a>.
            Ce lien expire dans 15 minutes.</p>
            <p>Cordialement,</p>`,
    },
  },
  lostpassword: {
    en: {
      subject: 'Lost password',
      html: (name, email, dns, token) => `<p>Hello ${name},</p>
            <p>A reset of the password associated to ${email} was requested.
            If you want to proceed, click on this
            <a href="https://${dns}/lostpassword/${token}">link</a>.
            This link expires in 15 minutes.</p>
            <p>If you did not request this, ignore this message.</p>
            <p>Best regards,</p>`,
    },
    fr: {
      subject: 'Ré-initialisation de votre mot de passe',
      html: (name, email, dns, token) => `<p>Bonjour ${name},</p>
            <p>Une ré-initialisation de votre mot de passe a été demandée.
            Pour changer votre mot de passe, merci de cliquer
            <a href="https://${dns}/lostpassword/${token}">ici</a>.
            Ce lien expire dans 15 minutes.</p>
            <p>Si vous n'êtes pas à l'origine de cette demande, vous pouvez
            ignorer ce message.</p>
            <p>Cordialement,</p>`,
    },
  },
  orderemail: {
    en: {
      subject: 'Thank you for your order.',
      html: (collInfo, burnInfo) => `<p>Hello ${collInfo.name},</p>
             <p>Your order for a signed copy of ${burnInfo.name} is confirmed.
             We will keep you updated when we start making it and when we ship
             it.</p>
             <p>Best regards,</p>`,
    },
    fr: {
      subject: 'Merci pour votre commande.',
      html: (collInfo, burnInfo) => `<p>Bonjour ${collInfo.name},</p>
             <p>Votre commande pour une &eacute;preuve sign&eacute;e
             de ${burnInfo.name} est confirm&eacute;e. Nous vous tiendrons
             inform&eacute; lors de sa mise en pr&eacute;paration et de son
             exp&eacute;dition.</p>
             <p>Cordialement,</p>`,
    },
  },
  purchasemail: {
    en: {
      subject: 'Thank you for your purchase.',
      html: (collInfo, burnInfo) => `<p>Hello ${collInfo.name},</p>
             <p>Your purchase of &laquo;${burnInfo.name}&raquo; is confirmed.
             You can see it in your <a href="https://${collInfo.dns}/me">
             profile page</a>. From this page you can access your exclusive
             content by clicking "Transfer to device"</p>
             <p>Best regards,</p>`,
    },
    fr: {
      subject: 'Merci pour votre commande.',
      html: (collInfo, burnInfo) => `<p>Bonjour ${collInfo.name},</p>
             <p>Votre achat de &laquo;${burnInfo.name}&raquo; est
             confirm&eacute;. Vous pouvez le retrouver dans votre
             <a href="https://${collInfo.dns}/me">page de profil</a>. Sur
             cette page vous pourrez acc&eacute;der au contenu exclusif
             en cliquant sur "Transf&eacute;rer vers un mobile".</p>
             <p>Cordialement,</p>`,
    },
  },
  startprodemail: {
    en: {
      subject: 'Your order is in preparation.',
      html: (collInfo, burnInfo) => `<p>Hello ${collInfo.name},</p>
             <p>We started working on your signed copy of ${burnInfo.name}.
             We will let you know when we ship it.</p>
             <p>Best regards,</p>`,
    },
    fr: {
      subject: 'Votre commande est en pr&eacute;paration.',
      html: (collInfo, burnInfo) => `<p>Bonjour ${collInfo.name},</p>
             <p>Votre commande pout une &eacute;preuve sign&eacute;e
             de ${burnInfo.name} est en cours de r&eacute;alisation.
             Nous vous tiendrons inform&eacute; de son exp&eacute;dition.</p>
             <p>Cordialement,</p>`,
    },
  },
  shippedemail: {
    en: {
      subject: 'Your order has been shipped.',
      html: (collInfo, burnInfo, htmlAddr) => `<p>Hello ${collInfo.name},</p>
             <p>We just shipped your signed copy of ${burnInfo.name} to:<br />
             ${htmlAddr}<br />
             </p>
             <p>Best regards,</p>`,
    },
    fr: {
      subject: 'Votre commande est en pr&eacute;paration.',
      html: (collInfo, burnInfo, htmlAddr) => `<p>Bonjour ${collInfo.name},</p>
             <p>Nous venons d'exp&eacute;dier votre &eacute;preuve
             sign&eacute;e de ${burnInfo.name} &agrave;:<br />
             ${htmlAddr}<br />
             </p>
             <p>Cordialement,</p>`,
    },
  },
  rarenesslabel: {
    en: {
      unique: 'Unique',
      ultrarare: 'Hyper-rare',
      rare: 'Rare',
    },
    fr: {
      unique: 'Unique',
      ultrarare: 'Hyper-rare',
      rare: 'Rare',
    },
  },
  transfer: {
    'wallburners.art': {
      en: 'Please sign this unique string to prove you own this burn and validate its transfer',
      fr: 'Merci de signer cette chaine unique pour prouver que vous êtes bien le propriétaire de ce burn et valider le transfert',
    },
    en: 'Please sign this unique string to validate this collectible transfer',
    fr: 'Merci de signer cette chaine unique pour prouver que vous êtes bien le propriétaire de ce collectible et en valider le transfert',
  },
  anonymous: {
    en: 'Anonymous',
    fr: 'Anonyme',
  },
  unrevealedtitle: {
    en: '???',
    fr: 'XXX',
  },
  attachwallet: {
    en: 'Please sign this unique string to attach your wallet to your account',
    fr: 'Merci de signer cette chaine unique pour rattacher votre wallet à votre compte',
  },
};
