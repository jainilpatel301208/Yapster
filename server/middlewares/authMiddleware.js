import jwt from 'jsonwebtoken';
import { getJwtSecret } from '../config/env.js';
import User from '../models/User.js';

export class AuthError extends Error {
  constructor(message, statusCode = 401) {
    super(message);
    this.name = 'AuthError';
    this.statusCode = statusCode;
  }
}

/**
 * Verify a raw JWT and load the corresponding user without password.
 * Shared by HTTP route protection and Socket.io handshake auth.
 * @param {string} token
 */
export async function verifyAuthToken(token) {
  if (!token || typeof token !== 'string') {
    throw new AuthError('Not authorized: Access denied, no token provided.');
  }

  let decoded;
  try {
    const secret = getJwtSecret();
    decoded = jwt.verify(token, secret);
  } catch (error) {
    if (process.env.NODE_ENV !== 'test') {
      console.error('JWT Verification Error:', error.message);
    }
    throw new AuthError('Not authorized: Invalid or expired token.');
  }

  if (!decoded || !decoded.id) {
    throw new AuthError('Not authorized: Invalid token payload.');
  }

  const user = await User.findById(decoded.id).select('-password');
  if (!user) {
    throw new AuthError('Not authorized: User belonging to this token no longer exists.');
  }

  return user;
}

/**
 * Middleware to protect private routes.
 * Verifies JWT token in Authorization header.
 */
export const protect = async (req, res, next) => {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    return res.status(401).json({
      success: false,
      message: 'Not authorized: Access denied, no token provided.',
    });
  }

  try {
    const token = header.slice(7).trim();
    req.user = await verifyAuthToken(token);
    return next();
  } catch (error) {
    return res.status(error.statusCode || 401).json({
      success: false,
      message: error.message || 'Not authorized: Invalid or expired token.',
    });
  }
};
