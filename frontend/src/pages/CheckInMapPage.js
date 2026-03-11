import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { useLanguage } from '../contexts/LanguageContext';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { Button } from '../components/ui/button';
import { Badge } from '../components/ui/badge';
import { 
  MapPin, Users, Clock, AlertTriangle, CheckCircle, 
  RefreshCw, Calendar, Building2, Navigation
} from 'lucide-react';
import { toast } from 'sonner';

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;

const CheckInMapPage = () => {
  const { t } = useLanguage();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const fetchData = async () => {
    try {
      const res = await axios.get(`${API}/check-in/today`);
      setData(res.data);
    } catch (err) {
      console.error('Error:', err);
      toast.error('Errore nel caricamento dati');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    fetchData();
    // Auto-refresh every 30 seconds
    const interval = setInterval(fetchData, 30000);
    return () => clearInterval(interval);
  }, []);

  const handleRefresh = () => {
    setRefreshing(true);
    fetchData();
  };

  const formatTime = (isoString) => {
    if (!isoString) return '-';
    return new Date(isoString).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' });
  };

  const calculateHours = (checkIn, checkOut) => {
    if (!checkIn) return 0;
    const start = new Date(checkIn);
    const end = checkOut ? new Date(checkOut) : new Date();
    return ((end - start) / 1000 / 3600).toFixed(2);
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin w-8 h-8 border-4 border-brand-blue border-t-transparent rounded-full"></div>
      </div>
    );
  }

  return (
    <div className="space-y-6" data-testid="checkin-map-page">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-barlow font-bold text-slate-800 dark:text-white uppercase tracking-tight">
            Mappa Presenze GPS
          </h1>
          <p className="text-slate-500 flex items-center gap-2 mt-1">
            <Calendar className="w-4 h-4" />
            {new Date().toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
          </p>
        </div>
        <Button onClick={handleRefresh} disabled={refreshing} variant="outline">
          <RefreshCw className={`w-4 h-4 mr-2 ${refreshing ? 'animate-spin' : ''}`} />
          Aggiorna
        </Button>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <Card className="bg-emerald-50 dark:bg-emerald-900/20 border border-emerald-200 dark:border-emerald-800 rounded-sm">
          <CardContent className="p-4">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-sm bg-emerald-500/20 flex items-center justify-center">
                <CheckCircle className="w-6 h-6 text-emerald-500" />
              </div>
              <div>
                <p className="text-2xl font-bold text-emerald-600">{data?.active?.length || 0}</p>
                <p className="text-xs text-emerald-600 uppercase">Al Lavoro</p>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-sm">
          <CardContent className="p-4">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-sm bg-slate-500/20 flex items-center justify-center">
                <Clock className="w-6 h-6 text-slate-500" />
              </div>
              <div>
                <p className="text-2xl font-bold text-slate-600 dark:text-slate-300">{data?.completed?.length || 0}</p>
                <p className="text-xs text-slate-500 uppercase">Completati</p>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 rounded-sm">
          <CardContent className="p-4">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-sm bg-amber-500/20 flex items-center justify-center">
                <AlertTriangle className="w-6 h-6 text-amber-500" />
              </div>
              <div>
                <p className="text-2xl font-bold text-amber-600">{data?.warnings?.length || 0}</p>
                <p className="text-xs text-amber-600 uppercase">Anomalie</p>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="bg-brand-blue/5 border border-brand-blue/20 rounded-sm">
          <CardContent className="p-4">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-sm bg-brand-blue/20 flex items-center justify-center">
                <Users className="w-6 h-6 text-brand-blue" />
              </div>
              <div>
                <p className="text-2xl font-bold text-brand-blue">
                  {(data?.active?.length || 0) + (data?.completed?.length || 0)}
                </p>
                <p className="text-xs text-brand-blue uppercase">Totale Oggi</p>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Warnings Section */}
      {data?.warnings?.length > 0 && (
        <Card className="bg-red-50 dark:bg-red-900/20 border-2 border-red-200 dark:border-red-800 rounded-sm">
          <CardHeader className="pb-2">
            <CardTitle className="font-barlow text-lg font-bold text-red-600 uppercase flex items-center gap-2">
              <AlertTriangle className="w-5 h-5" />
              Check-in Anomali
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-2">
              {data.warnings.map((w) => (
                <div key={w.id} className="flex items-center justify-between p-3 bg-white dark:bg-slate-800 rounded border border-red-200 dark:border-red-700">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-full bg-red-100 dark:bg-red-900/30 flex items-center justify-center">
                      <MapPin className="w-5 h-5 text-red-500" />
                    </div>
                    <div>
                      <p className="font-bold text-slate-800 dark:text-white">{w.user_name}</p>
                      <p className="text-sm text-slate-500">{w.cantiere_name}</p>
                    </div>
                  </div>
                  <div className="text-right">
                    <Badge className="bg-red-500/10 text-red-500 border-red-500/30">
                      {w.warning_message}
                    </Badge>
                    <p className="text-xs text-slate-400 mt-1">{formatTime(w.check_in_time)}</p>
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Active Workers */}
      <Card className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-sm">
        <CardHeader className="pb-2">
          <CardTitle className="font-barlow text-lg font-bold text-emerald-600 uppercase flex items-center gap-2">
            <CheckCircle className="w-5 h-5" />
            Operai al Lavoro ({data?.active?.length || 0})
          </CardTitle>
        </CardHeader>
        <CardContent>
          {data?.active?.length === 0 ? (
            <p className="text-center text-slate-500 py-8">Nessun operaio al lavoro</p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {data?.active?.map((c) => (
                <div key={c.id} className={`p-4 rounded-lg border ${c.is_valid_location ? 'bg-emerald-50 dark:bg-emerald-900/20 border-emerald-200 dark:border-emerald-700' : 'bg-amber-50 dark:bg-amber-900/20 border-amber-200 dark:border-amber-700'}`}>
                  <div className="flex items-center gap-3 mb-3">
                    <div className={`w-12 h-12 rounded-full flex items-center justify-center ${c.is_valid_location ? 'bg-emerald-500' : 'bg-amber-500'}`}>
                      <Users className="w-6 h-6 text-white" />
                    </div>
                    <div>
                      <p className="font-bold text-slate-800 dark:text-white">{c.user_name}</p>
                      <p className="text-sm text-slate-500">{c.cantiere_name}</p>
                    </div>
                  </div>
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-slate-500">Check-in: {formatTime(c.check_in_time)}</span>
                    <Badge className={c.is_valid_location ? 'bg-emerald-500/10 text-emerald-600' : 'bg-amber-500/10 text-amber-600'}>
                      {calculateHours(c.check_in_time)}h
                    </Badge>
                  </div>
                  {!c.is_valid_location && (
                    <p className="text-xs text-amber-600 mt-2 flex items-center gap-1">
                      <AlertTriangle className="w-3 h-3" />
                      {c.warning_message}
                    </p>
                  )}
                  <div className="mt-2 text-xs text-slate-400 flex items-center gap-1">
                    <Navigation className="w-3 h-3" />
                    {c.check_in_latitude?.toFixed(4)}, {c.check_in_longitude?.toFixed(4)}
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Completed Today */}
      {data?.completed?.length > 0 && (
        <Card className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-sm">
          <CardHeader className="pb-2">
            <CardTitle className="font-barlow text-lg font-bold text-slate-600 uppercase flex items-center gap-2">
              <Clock className="w-5 h-5" />
              Completati Oggi ({data?.completed?.length})
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-700">
                    <th className="text-left py-2 px-3 text-slate-500">Operaio</th>
                    <th className="text-left py-2 px-3 text-slate-500">Cantiere</th>
                    <th className="text-center py-2 px-3 text-slate-500">Check-in</th>
                    <th className="text-center py-2 px-3 text-slate-500">Check-out</th>
                    <th className="text-center py-2 px-3 text-slate-500">Ore</th>
                    <th className="text-center py-2 px-3 text-slate-500">Stato</th>
                  </tr>
                </thead>
                <tbody>
                  {data.completed.map((c) => (
                    <tr key={c.id} className="border-b border-slate-100 dark:border-slate-800">
                      <td className="py-3 px-3 font-medium">{c.user_name}</td>
                      <td className="py-3 px-3 text-slate-500">{c.cantiere_name}</td>
                      <td className="py-3 px-3 text-center">{formatTime(c.check_in_time)}</td>
                      <td className="py-3 px-3 text-center">{formatTime(c.check_out_time)}</td>
                      <td className="py-3 px-3 text-center font-mono font-bold">{c.hours_worked?.toFixed(2)}h</td>
                      <td className="py-3 px-3 text-center">
                        {c.is_valid_location ? (
                          <Badge className="bg-emerald-500/10 text-emerald-500">OK</Badge>
                        ) : (
                          <Badge className="bg-amber-500/10 text-amber-600">
                            <AlertTriangle className="w-3 h-3 mr-1" />
                            Anomalia
                          </Badge>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
};

export default CheckInMapPage;
