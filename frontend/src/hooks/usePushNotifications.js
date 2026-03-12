import { useState, useEffect, useCallback } from 'react';
import { toast } from 'sonner';
import axios from 'axios';

const API = process.env.REACT_APP_BACKEND_URL + '/api';

// Hook per gestire le notifiche push
export const usePushNotifications = () => {
  const [isSupported, setIsSupported] = useState(false);
  const [permission, setPermission] = useState('default');
  const [subscription, setSubscription] = useState(null);
  const [vapidKey, setVapidKey] = useState(null);

  useEffect(() => {
    // Check if push notifications are supported
    const supported = 'Notification' in window && 'serviceWorker' in navigator && 'PushManager' in window;
    setIsSupported(supported);
    
    if (supported) {
      setPermission(Notification.permission);
      // Fetch VAPID public key
      fetchVapidKey();
    }
  }, []);

  const fetchVapidKey = async () => {
    try {
      const res = await axios.get(`${API}/push/vapid-public-key`);
      setVapidKey(res.data.publicKey);
    } catch (err) {
      console.error('Error fetching VAPID key:', err);
    }
  };

  const urlBase64ToUint8Array = (base64String) => {
    const padding = '='.repeat((4 - base64String.length % 4) % 4);
    const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
    const rawData = window.atob(base64);
    const outputArray = new Uint8Array(rawData.length);
    for (let i = 0; i < rawData.length; ++i) {
      outputArray[i] = rawData.charCodeAt(i);
    }
    return outputArray;
  };

  const subscribeToPush = async () => {
    if (!isSupported || !vapidKey) {
      console.error('Push not supported or VAPID key not available');
      return null;
    }

    try {
      const registration = await navigator.serviceWorker.ready;
      
      const sub = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(vapidKey)
      });

      // Send subscription to backend
      const subJson = sub.toJSON();
      await axios.post(`${API}/push/subscribe`, {
        endpoint: subJson.endpoint,
        keys: subJson.keys
      });

      setSubscription(sub);
      return sub;
    } catch (err) {
      console.error('Error subscribing to push:', err);
      return null;
    }
  };

  const requestPermission = useCallback(async () => {
    if (!isSupported) {
      toast.error('Njoftimet push nuk mbështeten në këtë shfletues');
      return false;
    }

    try {
      const result = await Notification.requestPermission();
      setPermission(result);
      
      if (result === 'granted') {
        // Subscribe to push after permission granted
        const sub = await subscribeToPush();
        if (sub) {
          toast.success('Njoftimet push u aktivizuan!');
          return true;
        }
      } else if (result === 'denied') {
        toast.error('Leja për njoftime u refuzua');
        return false;
      }
      return false;
    } catch (error) {
      console.error('Error requesting notification permission:', error);
      toast.error('Gabim gjatë kërkesës për leje');
      return false;
    }
  }, [isSupported, vapidKey]);

  const testNotification = async () => {
    try {
      await axios.post(`${API}/push/test`);
      toast.success('Njoftimi test u dërgua!');
    } catch (err) {
      toast.error('Gabim gjatë dërgimit të njoftimit test');
    }
  };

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
    testNotification,
    isEnabled: permission === 'granted'
  };
};

// Componente per il pulsante abilita notifiche
export const NotificationButton = ({ className, showTest = false }) => {
  const { isSupported, requestPermission, isEnabled, testNotification } = usePushNotifications();

  if (!isSupported) return null;

  if (isEnabled) {
    return (
      <div className={`flex items-center gap-2 ${className}`}>
        <div className="text-xs text-green-600 flex items-center gap-1">
          <span className="w-2 h-2 bg-green-500 rounded-full animate-pulse" />
          Notifiche attive
        </div>
        {showTest && (
          <button
            onClick={testNotification}
            className="text-xs text-blue-600 hover:text-blue-700 underline"
          >
            Test
          </button>
        )}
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
