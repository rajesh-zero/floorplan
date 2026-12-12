import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';

const BCRYPT_COST = 10;

export async function hashPassword(password) {
  return bcrypt.hash(password, BCRYPT_COST);
}

export async function verifyPassword(password, passwordHash) {
  return bcrypt.compare(password, passwordHash);
}

export function signSessionJwt(user, secret) {
  return jwt.sign(
    {
      sub: String(user.id),
      email: user.email,
      role: user.role || 'user',
    },
    secret,
    { expiresIn: '7d' }
  );
}

export function verifySessionJwt(token, secret) {
  return jwt.verify(token, secret);
}

export function generateApiToken() {
  return `fd_live_${crypto.randomBytes(24).toString('hex')}`;
}

export function hashApiToken(rawToken) {
  return crypto.createHash('sha256').update(String(rawToken)).digest('hex');
}
