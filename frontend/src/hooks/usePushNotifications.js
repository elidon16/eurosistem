import { useState, useEffect, useCallback } from 'react';
import { toast } from 'sonner';

// Hook per gestire le notifiche push
export const usePushNotifications = () => {
  const [isSupported, setIsSupported] = useState(false);
  const [permission, setPermission] = useState('default');
  const [subscription, setSubscription] = useState(null);

  useEffect(() => {
    // Check if push notifications are supported
    const supported = 'Notification' in window && 'serviceWorker' in navigator && 'PushManager' in window;
    setIsSupported(supported);
    
    if (supported) {
      setPermission(Notification.permission);
    }
  }, []);

  const requestPermission = useCallback(async () => {
    if (!isSupported) {
      toast.error('Le notifiche push non sono supportate su questo browser');
      return false;
    }

    try {
      const result = await Notification.requestPermission();
      setPermission(result);
      
      if (result === 'granted') {
        toast.success('Notifiche push abilitate!');
        return true;
      } else if (result === 'denied') {
        toast.error('Permesso notifiche negato');
        return false;
      }
      return false;
    } catch (error) {
      console.error('Error requesting notification permission:', error);
      toast.error('Errore durante la richiesta permesso');
      return false;
    }
  }, [isSupported]);

  const showLocalNotification = useCallback((title, options = {}) => {
    if (!isSupported || permission !== 'granted') {
      console.log('Notifications not available or not permitted');
      return;
    }

    const defaultOptions = {
      icon: '/manifest.json',
      badge: '/manifest.json',
      vibrate: [100, 50, 100],
      requireInteraction: false,
      ...options
    };

    if ('serviceWorker' in navigator && navigator.serviceWorker.controller) {
      navigator.serviceWorker.controller.postMessage({
        type: 'SHOW_NOTIFICATION',
        title,
        options: defaultOptions
      });
    } else {
      // Fallback to direct notification
      new Notification(title, defaultOptions);
    }
  }, [isSupported, permission]);

  return {
    isSupported,
    permission,
    subscription,
    requestPermission,
    showLocalNotification,
    isEnabled: permission === 'granted'
  };
};

// Componente per il pulsante abilita notifiche
export const NotificationButton = ({ className }) => {
  const { isSupported, permission, requestPermission, isEnabled } = usePushNotifications();

  if (!isSupported) return null;

  if (isEnabled) {
    return (
      <div className={`text-xs text-green-600 flex items-center gap-1 ${className}`}>
        <span className="w-2 h-2 bg-green-500 rounded-full animate-pulse" />
        Notifiche attive
      </div>
    );
  }

  return (
    <button
      onClick={requestPermission}
      className={`text-xs text-blue-600 hover:text-blue-700 underline ${className}`}
    >
      Abilita notifiche
    </button>
  );
};

export default usePushNotifications;
