import sql from '../utils/db.js';
import NotFoundError from '../utils/NotFoundError.js';

async function getAdminByEmail(email) {
  const [rows] = await sql.query(
    'SELECT id, email FROM admin WHERE email = ?',
    [email],
  );
  if (rows.length === 0) {
    throw new NotFoundError(`${email} does not appear to be admin.`);
  }
  return { id: rows[0].id, email: rows[0].email };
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
