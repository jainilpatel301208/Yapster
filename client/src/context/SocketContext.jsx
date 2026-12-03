import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { useAuth } from './AuthContext';
import { createChatSocket } from '../services/socket';

const SocketContext = createContext(null);

export function SocketProvider({ children }) {
  const { token, isAuthenticated } = useAuth();
  const [socket, setSocket] = useState(null);
  const [connectionStatus, setConnectionStatus] = useState('disconnected');
  const [connectionError, setConnectionError] = useState('');
  const [reconnectAttempt, setReconnectAttempt] = useState(0);
  const socketRef = useRef(null);

  useEffect(() => {
    if (!isAuthenticated || !token) {
      if (socketRef.current) {
        socketRef.current.disconnect();
        socketRef.current = null;
      }
      setSocket(null);
      setConnectionStatus('disconnected');
      setConnectionError('');
      return;
    }

    setConnectionStatus('connecting');
    setConnectionError('');

    const instance = createChatSocket(token);
    socketRef.current = instance;
    setSocket(instance);

    const handleConnect = () => {
      setConnectionStatus('connected');
      setConnectionError('');
    };

    const handleDisconnect = (reason) => {
      if (reason === 'io client disconnect') {
        setConnectionStatus('disconnected');
        return;
      }
      setConnectionStatus('reconnecting');
    };

    const handleReconnectAttempt = () => {
      setConnectionStatus('reconnecting');
    };

    const handleConnectError = (err) => {
      setConnectionStatus('error');
      setConnectionError(err?.message || 'Unable to establish real-time WebSocket connection.');
    };

    instance.on('connect', handleConnect);
    instance.on('disconnect', handleDisconnect);
    instance.io.on('reconnect_attempt', handleReconnectAttempt);
    instance.on('connect_error', handleConnectError);

    return () => {
      instance.off('connect', handleConnect);
      instance.off('disconnect', handleDisconnect);
      instance.io.off('reconnect_attempt', handleReconnectAttempt);
      instance.off('connect_error', handleConnectError);
      instance.disconnect();
      if (socketRef.current === instance) {
        socketRef.current = null;
      }
      setSocket(null);
    };
  }, [isAuthenticated, token, reconnectAttempt]);

  const reconnect = useCallback(() => {
    if (socketRef.current && !socketRef.current.connected) {
      setConnectionStatus('connecting');
      setConnectionError('');
      socketRef.current.connect();
      return;
    }
    setReconnectAttempt((n) => n + 1);
  }, []);

  return (
    <SocketContext.Provider
      value={{
        socket,
        isConnected: connectionStatus === 'connected',
        connectionStatus,
        connectionError,
        reconnect,
      }}
    >
      {children}
    </SocketContext.Provider>
  );
}

export function useSocket() {
  const ctx = useContext(SocketContext);
  if (!ctx) {
    throw new Error('useSocket must be used inside a SocketProvider');
  }
  return ctx;
}
