import Message from '../models/Message.js';
import {
  createRoomMessage,
  roomChannel,
  ServiceError,
  verifyRoomAccess,
} from '../services/chatService.js';
import { escapeRegex } from '../utils/validation.js';

/**
 * @desc   Send a message to a room (REST + real-time Socket.io broadcast)
 * @route  POST /api/rooms/:roomId/messages
 * @access Private (Requires JWT)
 */
export const sendMessage = async (req, res, next) => {
  try {
    const { roomId } = req.params;
    const { content, messageType } = req.body || {};

    const populatedMessage = await createRoomMessage({
      roomId,
      senderId: req.user._id,
      content,
      messageType,
    });

    const io = req.app?.get('io');
    if (io) {
      io.to(roomChannel(roomId)).emit('message:new', {
        roomId: String(roomId),
        message: populatedMessage,
      });
    }

    res.status(201).json({
      success: true,
      message: 'Message sent successfully! 💬',
      data: populatedMessage,
    });
  } catch (error) {
    if (error instanceof ServiceError) {
      return res.status(error.statusCode).json({
        success: false,
        message: error.message,
      });
    }
    if (error.name === 'CastError') {
      return res.status(404).json({ success: false, message: 'Invalid Room ID format.' });
    }
    next(error);
  }
};

/**
 * @desc   Get paginated messages for a room with search support
 * @route  GET /api/rooms/:roomId/messages
 * @access Private (Requires JWT)
 */
export const getRoomMessages = async (req, res, next) => {
  try {
    const { roomId } = req.params;
    const { search } = req.query;

    await verifyRoomAccess(roomId, req.user._id);

    const query = { roomId };

    if (typeof search === 'string' && search.trim()) {
      query.content = { $regex: escapeRegex(search.trim()), $options: 'i' };
    }

    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 20));
    const skip = (page - 1) * limit;

    const totalMessages = await Message.countDocuments(query);
    const totalPages = Math.ceil(totalMessages / limit) || 1;

    const messages = await Message.find(query)
      .populate('senderId', 'username email avatar status')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit);

    res.status(200).json({
      success: true,
      roomId,
      count: messages.length,
      pagination: {
        page,
        limit,
        totalMessages,
        totalPages,
        hasMore: page < totalPages,
      },
      messages: messages.reverse(),
    });
  } catch (error) {
    if (error instanceof ServiceError) {
      return res.status(error.statusCode).json({
        success: false,
        message: error.message,
      });
    }
    if (error.name === 'CastError') {
      return res.status(404).json({ success: false, message: 'Invalid Room ID format.' });
    }
    next(error);
  }
};
