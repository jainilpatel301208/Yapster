import http from 'http';
import express from 'express';
import dotenv from 'dotenv';
import cors from 'cors';
import morgan from 'morgan';
import { connectDB } from './config/db.js';
import { createCorsOptions, validateProductionEnv } from './config/env.js';
import healthRoutes from './routes/healthRoutes.js';
import authRoutes from './routes/authRoutes.js';
import roomRoutes from './routes/roomRoutes.js';
import { notFound, errorHandler } from './middlewares/errorHandler.js';
import { initChatSocket } from './socket/chatSocket.js';

// Load environment variables
dotenv.config();

// Fail fast in production if required secrets are missing
if (process.env.NODE_ENV === 'production') {
  validateProductionEnv();
}

// Connect to Database (skipped automatically in unit test mode)
if (process.env.NODE_ENV !== 'test') {
  connectDB();
}

const app = express();
app.set('trust proxy', 1);
const httpServer = http.createServer(app);
const { io } = initChatSocket(httpServer);

app.set('io', io);

// Standard Middlewares
app.use(cors(createCorsOptions()));
app.use(express.json());

if (process.env.NODE_ENV !== 'test') {
  app.use(morgan('dev'));
}

// Root Route
app.get('/', (req, res) => {
  res.status(200).json({
    name: 'Yapster API',
    tagline: 'Real-Time Squad & Community Chat Platform 🗣️⚡',
    version: '1.0.0',
    endpoints: {
      health: '/health',
      auth: {
        signup: 'POST /api/auth/signup',
        login: 'POST /api/auth/login',
        protectedProfile: 'GET /api/auth/me (Requires Bearer JWT)',
      },
      rooms: {
        list: 'GET /api/rooms (Supports ?search=&isPrivate=&page=&limit=)',
        create: 'POST /api/rooms (Requires Auth)',
        getOne: 'GET /api/rooms/:id (Requires Auth)',
        update: 'PUT /api/rooms/:id (Requires Auth, Creator only)',
        delete: 'DELETE /api/rooms/:id (Requires Auth, Creator only)',
      },
      messages: {
        list: 'GET /api/rooms/:roomId/messages (Supports ?search=&page=&limit=)',
        send: 'POST /api/rooms/:roomId/messages (Requires Auth)',
      },
      realtime: {
        transport: 'Socket.io (JWT handshake via auth.token or Authorization Bearer header)',
        clientEvents: ['room:join', 'room:leave', 'message:send', 'typing:start', 'typing:stop'],
        serverEvents: ['message:new', 'room:presence', 'typing:update'],
      },
    },
  });
});

// Routes
app.use('/', healthRoutes);
app.use('/api/auth', authRoutes);
app.use('/api/rooms', roomRoutes);

// Error Handling Middlewares
app.use(notFound);
app.use(errorHandler);

const PORT = process.env.PORT || 5001;

if (process.env.NODE_ENV !== 'test') {
  httpServer.listen(PORT, () => {
    console.log(
      `🚀 [Yapster Server] Running on http://localhost:${PORT} in ${process.env.NODE_ENV || 'development'} mode (HTTP + Socket.io)`
    );
  });
}

export { app, httpServer, io };
export default app;
