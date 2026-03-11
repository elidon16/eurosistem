import React, { useState, useEffect, useCallback } from 'react';
import axios from 'axios';
import { Card, CardContent } from '../components/ui/card';
import { Button } from '../components/ui/button';
import { Badge } from '../components/ui/badge';
import { 
  MapPin, Clock, Play, Square, AlertTriangle, CheckCircle, 
  Navigation, Building2, Loader2
} from 'lucide-react';
import { toast } from 'sonner';

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;

const CheckInComponent = ({ user }) => {
  const [status, setStatus] = useState(null);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  const [elapsedTime, setElapsedTime] = useState(0);
  const [gpsError, setGpsError] = useState(null);

  const fetchStatus = useCallback(async () => {
    try {
      const res = await axios.get(`${API}/check-in/status`);
      setStatus(res.data);
    } catch (err) {
      console.error('Error fetching status:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchStatus();
  }, [fetchStatus]);

  // Timer for elapsed time
  useEffect(() => {
    let interval;
    if (status?.has_checkin && status?.status === 'active' && status?.checkin?.check_in_time) {
      const updateElapsed = () => {
        const checkInTime = new Date(status.checkin.check_in_time);
        const now = new Date();
        const elapsed = (now - checkInTime) / 1000 / 3600; // hours
        setElapsedTime(elapsed);
      };
      updateElapsed();
      interval = setInterval(updateElapsed, 1000);
    }
    return () => clearInterval(interval);
  }, [status]);

  const getCurrentPosition = () => {
    return new Promise((resolve, reject) => {
      if (!navigator.geolocation) {
        reject(new Error('Geolocalizzazione non supportata'));
        return;
      }
      
      navigator.geolocation.getCurrentPosition(
        (position) => {
          resolve({
            latitude: position.coords.latitude,
            longitude: position.coords.longitude,
            accuracy: position.coords.accuracy
          });
        },
        (error) => {
          switch (error.code) {
            case error.PERMISSION_DENIED:
              reject(new Error('Permesso GPS negato. Abilita la geolocalizzazione.'));
              break;
            case error.POSITION_UNAVAILABLE:
              reject(new Error('Posizione non disponibile'));
              break;
            case error.TIMEOUT:
              reject(new Error('Timeout richiesta GPS'));
              break;
            default:
              reject(new Error('Errore GPS sconosciuto'));
          }
        },
        {
          enableHighAccuracy: true,
          timeout: 10000,
          maximumAge: 0
        }
      );
    });
  };

  const handleCheckIn = async () => {
    setActionLoading(true);
    setGpsError(null);
    
    try {
      const position = await getCurrentPosition();
      
      const res = await axios.post(`${API}/check-in`, position);
      
      if (res.data.warning_message) {
        toast.warning(res.data.warning_message);
      } else {
        toast.success('Check-in effettuato!');
      }
      
      fetchStatus();
    } catch (err) {
      const errorMsg = err.response?.data?.detail || err.message || 'Errore check-in';
      setGpsError(errorMsg);
      toast.error(errorMsg);
    } finally {
      setActionLoading(false);
    }
  };

  const handleCheckOut = async () => {
    setActionLoading(true);
    setGpsError(null);
    
    try {
      const position = await getCurrentPosition();
      
      const res = await axios.post(`${API}/check-out`, position);
      
      toast.success(`Check-out completato! Ore lavorate: ${res.data.hours_worked.toFixed(2)}h`);
      
      if (res.data.warning) {
        toast.warning(res.data.warning);
      }
      
      fetchStatus();
    } catch (err) {
      const errorMsg = err.response?.data?.detail || err.message || 'Errore check-out';
      setGpsError(errorMsg);
      toast.error(errorMsg);
    } finally {
      setActionLoading(false);
    }
  };

  const formatElapsedTime = (hours) => {
    const h = Math.floor(hours);
    const m = Math.floor((hours - h) * 60);
    const s = Math.floor(((hours - h) * 60 - m) * 60);
    return `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  if (loading) {
    return (
      <Card className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-sm">
        <CardContent className="p-8 flex items-center justify-center">
          <Loader2 className="w-8 h-8 animate-spin text-brand-blue" />
        </CardContent>
      </Card>
    );
  }

  // No assignment for today
  if (!status?.has_checkin && !status?.assignment) {
    return (
      <Card className="bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 rounded-sm">
        <CardContent className="p-8 text-center">
          <AlertTriangle className="w-16 h-16 mx-auto mb-4 text-amber-500" />
          <h2 className="text-xl font-bold text-amber-700 dark:text-amber-400 mb-2">
            Nessuna Assegnazione
          </h2>
          <p className="text-amber-600 dark:text-amber-300">
            Non hai cantieri assegnati per oggi. Contatta il supervisore.
          </p>
        </CardContent>
      </Card>
    );
  }

  // Active check-in - show timer and check-out button
  if (status?.has_checkin && status?.status === 'active') {
    return (
      <Card className="bg-emerald-50 dark:bg-emerald-900/20 border border-emerald-200 dark:border-emerald-800 rounded-sm" data-testid="checkin-active">
        <CardContent className="p-8 text-center">
          {/* Timer */}
          <div className="mb-6">
            <p className="text-sm text-emerald-600 dark:text-emerald-400 uppercase tracking-wider mb-2">
              Tempo Lavorato
            </p>
            <p className="text-5xl font-mono font-bold text-emerald-700 dark:text-emerald-300">
              {formatElapsedTime(elapsedTime)}
            </p>
          </div>
          
          {/* Cantiere info */}
          <div className="mb-6 p-4 bg-white dark:bg-slate-800 rounded-lg">
            <div className="flex items-center justify-center gap-2 mb-2">
              <Building2 className="w-5 h-5 text-brand-blue" />
              <span className="font-bold text-slate-800 dark:text-white">
                {status.checkin.cantiere_name}
              </span>
            </div>
            <p className="text-sm text-slate-500">
              Check-in: {new Date(status.checkin.check_in_time).toLocaleTimeString('it-IT')}
            </p>
            {status.checkin.warning_message && (
              <Badge className="mt-2 bg-amber-500/10 text-amber-600">
                <AlertTriangle className="w-3 h-3 mr-1" />
                {status.checkin.warning_message}
              </Badge>
            )}
          </div>
          
          {/* Check-out button */}
          <Button 
            size="lg"
            onClick={handleCheckOut}
            disabled={actionLoading}
            className="w-full h-20 text-2xl bg-red-500 hover:bg-red-600 rounded-xl"
            data-testid="checkout-btn"
          >
            {actionLoading ? (
              <Loader2 className="w-8 h-8 animate-spin" />
            ) : (
              <>
                <Square className="w-8 h-8 mr-3" />
                SEGNA USCITA
              </>
            )}
          </Button>
          
          {gpsError && (
            <p className="mt-4 text-sm text-red-500">
              <AlertTriangle className="w-4 h-4 inline mr-1" />
              {gpsError}
            </p>
          )}
        </CardContent>
      </Card>
    );
  }

  // Completed check-in for today
  if (status?.has_checkin && status?.status === 'completed') {
    return (
      <Card className="bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-sm" data-testid="checkin-completed">
        <CardContent className="p-8 text-center">
          <CheckCircle className="w-16 h-16 mx-auto mb-4 text-emerald-500" />
          <h2 className="text-xl font-bold text-slate-800 dark:text-white mb-2">
            Giornata Completata
          </h2>
          <div className="p-4 bg-white dark:bg-slate-900 rounded-lg mb-4">
            <p className="text-sm text-slate-500 mb-1">Ore lavorate oggi</p>
            <p className="text-3xl font-mono font-bold text-emerald-600">
              {status.checkin.hours_worked?.toFixed(2)}h
            </p>
          </div>
          <div className="text-sm text-slate-500">
            <p>Check-in: {new Date(status.checkin.check_in_time).toLocaleTimeString('it-IT')}</p>
            <p>Check-out: {new Date(status.checkin.check_out_time).toLocaleTimeString('it-IT')}</p>
          </div>
        </CardContent>
      </Card>
    );
  }

  // Ready for check-in
  return (
    <Card className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-sm" data-testid="checkin-ready">
      <CardContent className="p-8 text-center">
        {/* Assignment info */}
        {status?.cantiere && (
          <div className="mb-6 p-4 bg-brand-blue/5 dark:bg-brand-blue/10 rounded-lg">
            <p className="text-sm text-slate-500 mb-1">Cantiere assegnato oggi</p>
            <div className="flex items-center justify-center gap-2">
              <Building2 className="w-5 h-5 text-brand-blue" />
              <span className="font-bold text-slate-800 dark:text-white text-lg">
                {status.cantiere.name}
              </span>
            </div>
            {status.cantiere.address && (
              <p className="text-sm text-slate-500 mt-1 flex items-center justify-center gap-1">
                <MapPin className="w-4 h-4" />
                {status.cantiere.address}
              </p>
            )}
          </div>
        )}
        
        {/* Check-in button */}
        <Button 
          size="lg"
          onClick={handleCheckIn}
          disabled={actionLoading}
          className="w-full h-24 text-2xl bg-emerald-500 hover:bg-emerald-600 rounded-xl shadow-lg"
          data-testid="checkin-btn"
        >
          {actionLoading ? (
            <Loader2 className="w-10 h-10 animate-spin" />
          ) : (
            <>
              <Play className="w-10 h-10 mr-3" />
              SEGNA ARRIVO
            </>
          )}
        </Button>
        
        <p className="mt-4 text-sm text-slate-500 flex items-center justify-center gap-2">
          <Navigation className="w-4 h-4" />
          Verrà richiesto l'accesso al GPS
        </p>
        
        {gpsError && (
          <p className="mt-4 text-sm text-red-500">
            <AlertTriangle className="w-4 h-4 inline mr-1" />
            {gpsError}
          </p>
        )}
      </CardContent>
    </Card>
  );
};

export default CheckInComponent;
