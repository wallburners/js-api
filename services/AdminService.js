import sql from '../utils/db.js';
import NotFoundError from '../utils/NotFoundError.js';

async function getAdminByEmail(email) {
  const [rows] = await sql.query(
    `SELECT admin.id, email, contract.dns,
            contract.id contract_id, contract_addr
     FROM admin, admin_rights, contract
     WHERE email = ?
     AND admin_rights.admin_id=admin.id
     AND contract.dns=admin_rights.dns`,
    [email],
  );
  if (rows.length === 0) {
    throw new NotFoundError(`${email} does not appear to be admin.`);
  }
  const res = { id: rows[0].id, email: rows[0].email };
  const dns = new Set();
  const contract = new Set();
  rows.forEach((row) => {
    dns.add(row.dns);
    contract.add(`0x${row.contract_addr.toString('hex')}`);
  });
  res.authorized = { dns, contract };
  return res;
}

async function auditAction(adminId, message) {
  const [res] = await sql.query(
    'INSERT INTO audit (admin_id, trail) VALUES (?, ?)',
    [adminId, message],
  );
  sql.checkInsertNoDupResult(res, `insert audit ${adminId} - ${message}`);
}

export default {
  getAdminByEmail,
  auditAction,
};
