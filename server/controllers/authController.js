import mongoose from 'mongoose';
import User from '../models/User.js';
import { generateToken } from '../utils/generateToken.js';
import { validateLoginInput, validateSignupInput } from '../utils/validation.js';

/**
 * @desc   Register a new user with hashed password & return JWT
 * @route  POST /api/auth/signup
 * @access Public
 */
export const signup = async (req, res, next) => {
  try {
    const { data, error } = validateSignupInput(req.body);
    if (error) {
      return res.status(400).json({
        success: false,
        message: error,
      });
    }

    const { username: trimmedUsername, email: trimmedEmail, password } = data;

    // Check if database is connected
    if (mongoose.connection.readyState !== 1) {
      return res.status(503).json({
        success: false,
        message: 'Database is not connected yet. Please set a valid MONGODB_URI in your server/.env file.',
        hint: 'Use a free MongoDB Atlas URI or run local mongod to persist users.',
      });
    }

    // Check if user already exists (by email or username)
    const existingUser = await User.findOne({
      $or: [{ email: trimmedEmail }, { username: trimmedUsername }],
    });

    if (existingUser) {
      const field = existingUser.email === trimmedEmail ? 'Email' : 'Username';
      return res.status(400).json({
        success: false,
        message: `${field} is already taken. Please choose another one.`,
      });
    }

    // Create User (password hashing is automatically handled in User pre-save hook)
    const newUser = await User.create({
      username: trimmedUsername,
      email: trimmedEmail,
      password,
    });

    // Generate JWT token
    const token = generateToken(newUser._id);

    // Return safe user data with token
    res.status(201).json({
      success: true,
      message: 'User registered successfully! Welcome to Yapster 🗣️⚡',
      token,
      user: {
        _id: newUser._id,
        username: newUser.username,
        email: newUser.email,
        avatar: newUser.avatar,
        bio: newUser.bio,
        status: newUser.status,
        createdAt: newUser.createdAt,
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc   Authenticate user & get JWT token
 * @route  POST /api/auth/login
 * @access Public
 */
export const login = async (req, res, next) => {
  try {
    const { data, error } = validateLoginInput(req.body);
    if (error) {
      return res.status(400).json({
        success: false,
        message: error,
      });
    }

    // Check if database is connected
    if (mongoose.connection.readyState !== 1) {
      return res.status(503).json({
        success: false,
        message: 'Database is not connected yet. Please set a valid MONGODB_URI in your server/.env file.',
      });
    }

    const { identifier: trimmedIdentifier, password } = data;

    // Find user by email or username (explicitly select password field)
    const user = await User.findOne({
      $or: [{ email: trimmedIdentifier }, { username: trimmedIdentifier }],
    }).select('+password');

    if (!user) {
      return res.status(401).json({
        success: false,
        message: 'Invalid email/username or password.',
      });
    }

    // Verify password
    const isMatch = await user.matchPassword(password);
    if (!isMatch) {
      return res.status(401).json({
        success: false,
        message: 'Invalid email/username or password.',
      });
    }

    // Generate JWT token
    const token = generateToken(user._id);

    // Return success with token and user data
    res.status(200).json({
      success: true,
      message: 'Login successful! Good to see you back 🗣️⚡',
      token,
      user: {
        _id: user._id,
        username: user.username,
        email: user.email,
        avatar: user.avatar,
        bio: user.bio,
        status: user.status,
        createdAt: user.createdAt,
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc   Get current logged-in user profile (Protected Route)
 * @route  GET /api/auth/me
 * @access Private (Requires JWT token)
 */
export const getMe = async (req, res, next) => {
  try {
    // req.user is set by the protect middleware
    res.status(200).json({
      success: true,
      message: 'Authenticated user profile retrieved successfully.',
      user: req.user,
    });
  } catch (error) {
    next(error);
  }
};
