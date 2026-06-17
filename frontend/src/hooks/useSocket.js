import { useEffect, useRef } from 'react';
import { io } from 'socket.io-client';
import useAuthStore from '../store/authStore';

let socketInstance = null;

export const getSocket = () => socketInstance;

const useSocket = () => {
  const { isAuthenticated } = useAuthStore();
  const socketRef = useRef(null);

  useEffect(() => {
    if (!isAuthenticated) {
      if (socketInstance) {
        socketInstance.disconnect();
        socketInstance = null;
      }
      return;
    }

    const token = localStorage.getItem('accessToken');
    if (!token) return;

    if (!socketInstance) {
      // Changed from '/' to point directly to your local backend API server
      socketInstance = io('http://localhost:5000', {
        auth: { token },
        transports: ['websocket', 'polling'], // Added polling as a stable fallback
        reconnectionAttempts: 5,
        reconnectionDelay: 1000,
      });

      socketInstance.on('connect', () => console.log('Socket connected'));
      socketInstance.on('disconnect', (reason) => console.log('Socket disconnected:', reason));
      socketInstance.on('connect_error', (err) => console.error('Socket error:', err.message));
    }

    socketRef.current = socketInstance;

    return () => {
      // Don't disconnect on component unmount - keep global socket alive
    };
  }, [isAuthenticated]);

  return socketRef.current || socketInstance;
};

export default useSocket;