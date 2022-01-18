import sql from '../utils/db.js';
import mail from '../utils/mail.js';
import LN from '../utils/LanguageNegotiator.js';
import logger from '../utils/logger.js';
import NotFoundError from '../utils/NotFoundError.js';
import TechnicalError from '../utils/TechnicalError.js';

import burnSvc from './BurnService.js';
import collectorSvc from './CollectorService.js';

const ACCEPTED = 'accepted';
const IN_PROGRESS = 'in-progress';
const REJECTED = 'rejected';
const SHIPPED = 'shipped';
const DELIVERED = 'delivered';

class InvalidChangeForStatusError extends Error {}

class NotOwnerError extends Error {}

class SignedCopyInfo {
  constructor(oneRow) {
    this.txhash = `0x${oneRow.tx_hash.toString('hex')}`;
    this.burnid = `0x${oneRow.nft_id.toString('hex')}`;
    this.collectorid = oneRow.collector_id;
    this.address = {};
    this.address.fullname = oneRow.full_name;
    this.address.street1 = oneRow.street1;
    if (oneRow.street2 !== null) {
      this.address.street2 = oneRow.street2;
    }
    this.address.postalcode = oneRow.postal_code;
    this.address.city = oneRow.city;
    this.address.country = oneRow.country;
    this.height = oneRow.height;
    this.width = oneRow.width;
    if (oneRow.order_comment !== null) {
      this.comment = oneRow.order_comment;
    }
    if (oneRow.processing_comment !== null) {
      this.message = oneRow.processing_comment;
    }
    this.status = oneRow.status;
  }
}

async function getSignedCopyOffers(burnId, userId) {
  logger.warn('For now, we are ofering only two sizes hardcoded for all burns');
  const ownerId = await burnSvc.getOwner(burnId);
  if (ownerId !== userId) {
    throw new NotOwnerError(`${userId} does not own ${burnId}`);
  }
  return [
    { width: 120, height: 160, price: '50000000000000000' },
    { width: 160, height: 120, price: '50000000000000000' },
    { width: 240, height: 320, price: '100000000000000000' },
  ];
}

async function getSignedCopyByTxHash(txHash) {
  const [rows] = await sql.query(
    `SELECT tx_hash, nft_id, full_name, street1, street2, postal_code, city,
            country, height, width, order_comment, processing_comment, status,
            collector_id
     FROM signed_copy
     WHERE tx_hash = ${txHash}`,
  );
  if (rows.length === 0) {
    throw new NotFoundError(`No signed copy order for ${txHash}`);
  }
  if (rows.length > 1) {
    logger.error(`Too many signed copies for ${txHash})`);
  }
  return new SignedCopyInfo(rows[0]);
}

function onlyAddress(signedCopyParam) {
  return Object.keys(signedCopyParam).length === 1
    && signedCopyParam.address !== undefined;
}

function onlyAddressAndComment(signedCopyParam) {
  return Object.keys(signedCopyParam).filter(
    (paramName) => !['address', 'comment'].includes(paramName),
  ).length === 0;
}

async function newOrderEmail(orderInfo) {
  const burnInfo = await burnSvc.getBurnInfoById(orderInfo.burnid);
  const collInfo = await collectorSvc.getCollectorById(orderInfo.collectorid);
  const mailCustomer = new LN(collInfo.language).best({
    en: {
      subject: 'Thank you for your order.',
      html: `<p>Hello ${collInfo.name},</p>
             <p>Your order for a signed copy of ${burnInfo.name} is confirmed.
             We will keep you updated when we start making it and when we ship
             it.</p>
             <p>Best regards,</p>`,
    },
    fr: {
      subject: 'Merci pour votre commande.',
      html: `<p>Bonjour ${collInfo.name},</p>
             <p>Votre commande pout une &eacute;preuve sign&eacute;e
             de ${burnInfo.name} est confirm&eacute;e. Nous vous tiendrons
             inform&eacute; lors de sa mise en pr&eacute;paration et de son
             exp&eacute;dition.</p>
             <p>Cordialement,</p>`,
    },
  });
  mail.send({
    from: mail.SUPPORT_EMAIL,
    to: collInfo.email,
    subject: mailCustomer.subject,
    html: mailCustomer.html,
  });
  mail.send({
    from: mail.SUPPORT_EMAIL,
    to: mail.SUPPORT_EMAIL,
    subject: 'New signed copy order.',
    html: `New order for burn
           ${burnInfo.editions[0].id}/${burnInfo.editions[0].burns[0].rank}.
           Order info: ${JSON.stringify(orderInfo)}.`,
  });
}

async function insertSignedCopy(txHash, param) {
  const [res] = await sql.query(
    `INSERT INTO signed_copy (status, tx_hash, nft_id, collector_id, full_name,
        street1, street2, postal_code, city, country, height, width,
        order_comment)
     VALUES ('accepted', ${txHash}, ${param.burnid}, ?,
        ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [param.collectorid, param.address.fullname,
      param.address.street1, param.address.street2, param.address.postalcode,
      param.address.city, param.address.country, param.height, param.width,
      param.comment],
  );
  if (res.affectedRows !== 1) {
    throw new TechnicalError(
      `Failed signedCopy insert ${txHash}/${JSON.stringify(param)}`,
    );
  }
  await newOrderEmail(param);
}

async function createOrUpdateSignedCopy(txHash, signedCopyParam) {
  try {
    const order = await getSignedCopyByTxHash(txHash);
    if ([SHIPPED, DELIVERED, REJECTED].includes(order.status)) {
      throw new InvalidChangeForStatusError(
        `Final state: ${order.status}. Nothing can change.`,
      );
    }
    if (order.status === IN_PROGRESS && !onlyAddress(signedCopyParam)) {
      throw new InvalidChangeForStatusError(
        'Only address can be changed when in-progress.',
      );
    }
    if (order.status === ACCEPTED && !onlyAddressAndComment(signedCopyParam)) {
      throw new InvalidChangeForStatusError(
        'Only address or comment can be changed when accepted.',
      );
    }
    const querySet = [];
    const queryParam = [];
    if (signedCopyParam.address !== undefined) {
      if (signedCopyParam.address.fullname !== undefined) {
        querySet.push('full_name=?');
        queryParam.push(signedCopyParam.address.fullname);
      }
      if (signedCopyParam.address.street1 !== undefined) {
        querySet.push('street1=?');
        queryParam.push(signedCopyParam.address.street1);
      }
      if (signedCopyParam.address.street2 !== undefined) {
        querySet.push('street2=?');
        queryParam.push(signedCopyParam.address.street2);
      }
      if (signedCopyParam.address.postalcode !== undefined) {
        querySet.push('postal_code=?');
        queryParam.push(signedCopyParam.address.postalcode);
      }
      if (signedCopyParam.address.city !== undefined) {
        querySet.push('city=?');
        queryParam.push(signedCopyParam.address.city);
      }
      if (signedCopyParam.address.country !== undefined) {
        querySet.push('country=?');
        queryParam.push(signedCopyParam.address.country);
      }
    }
    if (signedCopyParam.comment !== undefined) {
      querySet.push('order_comment=?');
      queryParam.push(signedCopyParam.comment);
    }
    if (querySet.length === 0) {
      logger.warn(`Nothing to update for order ${txHash}`);
    } else {
      const [res] = await sql.query(
        `UPDATE signed_copy SET ${querySet.join(', ')} WHERE tx_hash=${txHash}`,
        queryParam,
      );
      if (res.affectedRows !== 1 || res.changedRows !== 1) {
        logger.warn(`Upd signed copy: ${res.affectedRows}/${res.changedRows}`);
      }
      if (res.affectedRows === 0 && res.changedRows === 0) {
        throw new TechnicalError(
          `Failed signedCopy update ${txHash}/${queryParam}`,
        );
      }
    }
  } catch (err) {
    if (!(err instanceof NotFoundError)) {
      throw err;
    }
    if (signedCopyParam.burnid === undefined) {
      throw new NotFoundError(
        `Transaction ${txHash} does not exist and not creating (no burnid)`,
      );
    }
    const ownerId = await burnSvc.getOwner(signedCopyParam.burnid);
    if (ownerId !== signedCopyParam.collectorid) {
      throw new NotOwnerError(
        `${signedCopyParam.collectorid} does not own ${signedCopyParam.burnid}`,
      );
    }
    await insertSignedCopy(txHash, signedCopyParam);
  }
  return getSignedCopyByTxHash(txHash);
}

async function updateStatus(txHash, newStatus) {
  const [res] = await sql.query(
    `UPDATE signed_copy SET status=? WHERE tx_hash=${txHash}`,
    [newStatus],
  );
  if (res.affectedRows !== 1 || res.changedRows !== 1) {
    logger.warn(
      `Signed copy->${newStatus}: ${res.affectedRows}/${res.changedRows}`,
    );
  }
  if (res.affectedRows === 0 && res.changedRows === 0) {
    throw new TechnicalError(`Cannot set ${newStatus} on ${txHash}`);
  }
}

async function startProdEmail(orderInfo) {
  const burnInfo = await burnSvc.getBurnInfoById(orderInfo.burnid);
  const collInfo = await collectorSvc.getCollectorById(orderInfo.collectorid);
  const mailCustomer = new LN(collInfo.language).best({
    en: {
      subject: 'Your order is in preparation.',
      html: `<p>Hello ${collInfo.name},</p>
             <p>We started working on your signed copy of ${burnInfo.name}.
             We will let you know when we ship it.</p>
             <p>Best regards,</p>`,
    },
    fr: {
      subject: 'Votre commande est en pr&eacute;paration.',
      html: `<p>Bonjour ${collInfo.name},</p>
             <p>Votre commande pout une &eacute;preuve sign&eacute;e
             de ${burnInfo.name} est en cours de r&eacute;alisation.
             Nous vous tiendrons inform&eacute; de son exp&eacute;dition.</p>
             <p>Cordialement,</p>`,
    },
  });
  mail.send({
    from: mail.SUPPORT_EMAIL,
    to: collInfo.email,
    subject: mailCustomer.subject,
    html: mailCustomer.html,
  });
}

async function startProduction(txHash) {
  const order = await getSignedCopyByTxHash(txHash);
  if (order.status !== ACCEPTED) {
    throw new InvalidChangeForStatusError(
      'Can start production only in accepted state.',
    );
  }
  await updateStatus(txHash, IN_PROGRESS);
  await startProdEmail(order);
}

async function shipEmail(orderInfo) {
  const burnInfo = await burnSvc.getBurnInfoById(orderInfo.burnid);
  const collInfo = await collectorSvc.getCollectorById(orderInfo.collectorid);
  const addrArray = [orderInfo.fullname, orderInfo.street1];
  if (orderInfo.street2) {
    addrArray.push(orderInfo.street2);
  }
  addrArray.push(`${orderInfo.postalcode} ${orderInfo.country}`);
  const htmlAddr = addrArray.join('<br />');
  const mailCustomer = new LN(collInfo.language).best({
    en: {
      subject: 'Your order has been shipped.',
      html: `<p>Hello ${collInfo.name},</p>
             <p>We just shipped your signed copy of ${burnInfo.name} to:<br />
             ${htmlAddr}<br />
             </p>
             <p>Best regards,</p>`,
    },
    fr: {
      subject: 'Votre commande est en pr&eacute;paration.',
      html: `<p>Bonjour ${collInfo.name},</p>
             <p>Nous venons d'exp&eacute;dier votre &eacute;preuve
             sign&eacute;e de ${burnInfo.name} &agrave;:<br />
             ${htmlAddr}<br />
             </p>
             <p>Cordialement,</p>`,
    },
  });
  mail.send({
    from: mail.SUPPORT_EMAIL,
    to: collInfo.email,
    subject: mailCustomer.subject,
    html: mailCustomer.html,
  });
}

async function ship(txHash) {
  const order = await getSignedCopyByTxHash(txHash);
  if (order.status !== IN_PROGRESS) {
    throw new InvalidChangeForStatusError('Can ship only when in-progress.');
  }
  await updateStatus(txHash, SHIPPED);
  await shipEmail(order);
}

async function delivered(txHash) {
  const order = await getSignedCopyByTxHash(txHash);
  if (order.status !== SHIPPED) {
    throw new InvalidChangeForStatusError(
      'Can be delivered only after being shipped.',
    );
  }
  await updateStatus(txHash, DELIVERED);
}

async function reject(txHash) {
  const order = await getSignedCopyByTxHash(txHash);
  if (order.status === SHIPPED || order.status === DELIVERED) {
    throw new InvalidChangeForStatusError(
      'Can be rejected only before being shipped.',
    );
  }
  await updateStatus(txHash, REJECTED);
}

export default {
  InvalidChangeForStatusError,
  NotOwnerError,
  getSignedCopyOffers,
  createOrUpdateSignedCopy,
  getSignedCopyByTxHash,
  startProduction,
  ship,
  delivered,
  reject,
};
