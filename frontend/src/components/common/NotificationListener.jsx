import { useEffect } from 'react';
import useSocket from '../../hooks/useSocket'; // ✅ Corrected relative path to climb two folders up
import { toast } from 'react-hot-toast';

export default function NotificationListener() {
  const socket = useSocket();

  useEffect(() => {
    if (!socket) return;

    socket.on('notification', (data) => {
      if (data.type === 'delivery_otp') {
        toast.custom((t) => (
          <div className={`${t.visible ? 'animate-enter' : 'animate-leave'} max-w-md w-full bg-white shadow-2xl rounded-2xl pointer-events-auto flex ring-1 ring-black ring-opacity-5 border border-amber-200 p-4`}>
            <div className="flex-1">
              <div className="flex items-start">
                <span className="text-2xl" role="img" aria-label="truck">🚚</span>
                <div className="ml-3 flex-1">
                  <p className="text-sm font-bold text-gray-900">{data.title}</p>
                  <p className="mt-1 text-xs text-gray-500 font-medium">{data.body}</p>
                  
                  <div className="mt-3 inline-flex items-center bg-amber-50 border border-amber-200 px-3 py-1.5 rounded-xl">
                    <span className="text-xs font-semibold text-amber-800 mr-2 tracking-wider uppercase">
                      Handoff Passcode:
                    </span>
                    <span className="text-lg font-black text-amber-600 tracking-widest">
                      {data.otp}
                    </span>
                  </div>
                </div>
              </div>
            </div>
            <div className="flex border-l border-gray-100 pl-2 ml-2">
              <button
                onClick={() => toast.dismiss(t.id)}
                className="text-sm font-semibold text-gray-400 hover:text-gray-600 transition-colors"
              >
                Dismiss
              </button>
            </div>
          </div>
        ), { duration: Infinity });
      }
    });

    return () => {
      socket.off('notification');
    };
  }, [socket]);

  return null;
}