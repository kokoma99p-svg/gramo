const jwt = require('jsonwebtoken');

const ADMIN_TTL = '8h';

function getJwtSecret() {
  const secret = process.env.JWT_SECRET;
  if (!secret) {
    const error = new Error('JWT_SECRET is missing.');
    error.status = 500;
    throw error;
  }
  return secret;
}

function createAdminToken() {
  return jwt.sign({ role: 'admin', app: 'gramo' }, getJwtSecret(), { expiresIn: ADMIN_TTL });
}

function requireAdmin(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : '';
  if (!token) return res.status(401).json({ error: 'Admin token required.' });
  try {
    const payload = jwt.verify(token, getJwtSecret());
    if (payload.role !== 'admin') return res.status(403).json({ error: 'Admin access required.' });
    req.admin = payload;
    next();
  } catch (error) {
    res.status(401).json({ error: 'Invalid or expired admin token.' });
  }
}

module.exports = { createAdminToken, requireAdmin };
