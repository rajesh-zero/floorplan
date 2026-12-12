import {
  generateApiToken,
  hashApiToken,
  hashPassword,
  signSessionJwt,
  verifyPassword,
} from '../utils/crypto.js';
import { AppError } from '../utils/planValidation.js';

function sanitizeUser(user) {
  if (!user) return null;
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    role: user.role || 'user',
    createdAt: user.created_at,
  };
}

export function createAuthService({ userRepository, config }) {
  return {
    async register({ email, name, password }) {
      if (!config.allowRegistration) {
        throw new AppError(403, 'New account registration is currently disabled', 'REGISTRATION_CLOSED');
      }

      const normalizedEmail = String(email || '').trim().toLowerCase();
      const trimmedName = String(name || '').trim();
      const rawPassword = String(password || '');

      if (!normalizedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
        throw new AppError(400, 'A valid email address is required', 'INVALID_EMAIL');
      }
      if (!trimmedName || trimmedName.length > 120) {
        throw new AppError(400, 'Name is required (max 120 characters)', 'INVALID_NAME');
      }
      if (rawPassword.length < 8) {
        throw new AppError(400, 'Password must be at least 8 characters long', 'WEAK_PASSWORD');
      }

      const existing = await userRepository.findByEmail(normalizedEmail);
      if (existing) {
        throw new AppError(409, 'An account with this email already exists', 'EMAIL_EXISTS');
      }

      const passwordHash = await hashPassword(rawPassword);
      const user = await userRepository.createUser({
        email: normalizedEmail,
        name: trimmedName,
        passwordHash,
      });

      const sessionToken = signSessionJwt(user, config.jwtSecret);
      return { user: sanitizeUser(user), sessionToken };
    },

    async login({ email, password }) {
      const normalizedEmail = String(email || '').trim().toLowerCase();
      const rawPassword = String(password || '');

      if (!normalizedEmail || !rawPassword) {
        throw new AppError(400, 'Email and password are required', 'MISSING_CREDENTIALS');
      }

      const user = await userRepository.findByEmail(normalizedEmail);
      if (!user) {
        throw new AppError(401, 'Invalid email or password', 'INVALID_CREDENTIALS');
      }

      const ok = await verifyPassword(rawPassword, user.password_hash);
      if (!ok) {
        throw new AppError(401, 'Invalid email or password', 'INVALID_CREDENTIALS');
      }

      const sessionToken = signSessionJwt(user, config.jwtSecret);
      return { user: sanitizeUser(user), sessionToken };
    },

    async getUserById(userId) {
      if (!Number.isFinite(userId) || userId <= 0) return null;
      const user = await userRepository.findById(userId);
      return sanitizeUser(user);
    },

    async changePassword(userId, { currentPassword, newPassword }) {
      const user = await userRepository.findWithPasswordById(userId);
      if (!user) {
        throw new AppError(404, 'Account not found', 'NOT_FOUND');
      }
      const ok = await verifyPassword(String(currentPassword || ''), user.password_hash);
      if (!ok) {
        throw new AppError(401, 'Current password is incorrect', 'INVALID_PASSWORD');
      }
      if (String(newPassword || '').length < 8) {
        throw new AppError(400, 'New password must be at least 8 characters long', 'WEAK_PASSWORD');
      }
      const nextHash = await hashPassword(String(newPassword));
      await userRepository.updatePasswordHash(userId, nextHash);
    },

    async listApiTokens(userId) {
      return userRepository.listApiTokensByUser(userId);
    },

    async createApiToken(userId, name) {
      const trimmed = String(name || '').trim();
      if (!trimmed || trimmed.length > 100) {
        throw new AppError(400, 'Token name is required (max 100 characters)', 'INVALID_TOKEN_NAME');
      }
      const rawToken = generateApiToken();
      const tokenHash = hashApiToken(rawToken);
      const record = await userRepository.createApiToken({ userId, name: trimmed, tokenHash });
      return { token: rawToken, record };
    },

    async revokeApiToken(userId, tokenId) {
      const ok = await userRepository.revokeApiToken(tokenId, userId);
      if (!ok) {
        throw new AppError(404, 'API key not found', 'NOT_FOUND');
      }
    },

    async authenticateApiToken(rawToken) {
      const tokenHash = hashApiToken(rawToken);
      const row = await userRepository.findUserByTokenHash(tokenHash);
      if (!row) return null;
      await userRepository.touchApiToken(row.token_id);
      return {
        tokenId: row.token_id,
        user: {
          id: row.id,
          email: row.email,
          name: row.name,
          role: row.role || 'user',
        },
      };
    },
  };
}
