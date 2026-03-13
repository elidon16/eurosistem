import React, { useState, useEffect, useCallback } from 'react';
import axios from 'axios';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '../components/ui/card';
import { Button } from '../components/ui/button';
import { Badge } from '../components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../components/ui/select';
import { 
  MapPin, Car, Navigation, RefreshCw, Loader2, Clock,
  AlertTriangle, CheckCircle, Gauge, Battery, Power,
  Route, Calendar, ChevronRight
} from 'lucide-react';
import { toast } from 'sonner';
import { useTheme } from '../contexts/ThemeContext';

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;

const VehicleGPSPage = () => {
  const { theme } = useTheme();
  const [loading, setLoading] = useState(true);
  const [vehicles, setVehicles] = useState([]);
  const [selectedVehicle, setSelectedVehicle] = useState(null);
  const [vehicleHistory, setVehicleHistory] = useState(null);
  const [todayTrips, setTodayTrips] = useState(null);
  const [refreshing, setRefreshing] = useState(false);
  const [autoRefresh, setAutoRefresh] = useState(true);

  const fetchVehicles = useCallback(async () => {
    try {
      const token = localStorage.getItem('token');
      const res = await axios.get(`${API}/vehicles/gps/all`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      setVehicles(res.data);
    } catch (err) {
      console.error('Fetch error:', err);
      toast.error('Gabim në ngarkimin e të dhënave GPS');
    } finally {
      setLoading(false);
    }
  }, []);

  const fetchTodayTrips = useCallback(async () => {
    try {
      const token = localStorage.getItem('token');
      const res = await axios.get(`${API}/vehicles/gps/trips/today`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      setTodayTrips(res.data);
    } catch (err) {
      console.error('Trips error:', err);
    }
  }, []);

  const fetchVehicleHistory = async (vehicleId) => {
    try {
      const token = localStorage.getItem('token');
      const res = await axios.get(`${API}/vehicles/${vehicleId}/gps/history?hours=24`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      setVehicleHistory(res.data);
    } catch (err) {
      console.error('History error:', err);
      toast.error('Gabim në ngarkimin e historikut');
    }
  };

  useEffect(() => {
    fetchVehicles();
    fetchTodayTrips();
  }, [fetchVehicles, fetchTodayTrips]);

  // Auto refresh every 30 seconds
  useEffect(() => {
    if (autoRefresh) {
      const interval = setInterval(() => {
        fetchVehicles();
      }, 30000);
      return () => clearInterval(interval);
    }
  }, [autoRefresh, fetchVehicles]);

  const handleRefresh = async () => {
    setRefreshing(true);
    await Promise.all([fetchVehicles(), fetchTodayTrips()]);
    setRefreshing(false);
    toast.success('Të dhënat u rifreskuan');
  };

  const selectVehicle = (vehicle) => {
    setSelectedVehicle(vehicle);
    if (vehicle?.vehicle_id) {
      fetchVehicleHistory(vehicle.vehicle_id);
    }
  };

  const getStatusBadge = (status) => {
    switch (status) {
      case 'moving':
        return <Badge className="bg-green-500 animate-pulse">Në Lëvizje</Badge>;
      case 'idle':
        return <Badge className="bg-yellow-500">Motor Ndezur</Badge>;
      case 'stopped':
        return <Badge variant="secondary">Ndalur</Badge>;
      case 'offline':
        return <Badge variant="outline" className="text-slate-400">Offline</Badge>;
      default:
        return <Badge variant="outline">I Panjohur</Badge>;
    }
  };

  const getStatusIcon = (status) => {
    switch (status) {
      case 'moving':
        return <Navigation className="w-5 h-5 text-green-500 animate-pulse" />;
      case 'idle':
        return <Power className="w-5 h-5 text-yellow-500" />;
      case 'stopped':
        return <MapPin className="w-5 h-5 text-slate-400" />;
      default:
        return <AlertTriangle className="w-5 h-5 text-slate-300" />;
    }
  };

  const formatTime = (timestamp) => {
    if (!timestamp) return '-';
    try {
      const date = new Date(timestamp);
      return date.toLocaleTimeString('sq-AL', { hour: '2-digit', minute: '2-digit' });
    } catch {
      return '-';
    }
  };

  const formatDateTime = (timestamp) => {
    if (!timestamp) return '-';
    try {
      const date = new Date(timestamp);
      return date.toLocaleString('sq-AL', { 
        day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' 
      });
    } catch {
      return '-';
    }
  };

  // Count vehicles by status
  const statusCounts = {
    moving: vehicles.filter(v => v.status === 'moving').length,
    idle: vehicles.filter(v => v.status === 'idle').length,
    stopped: vehicles.filter(v => v.status === 'stopped').length,
    offline: vehicles.filter(v => v.status === 'offline').length
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-96">
        <Loader2 className="w-12 h-12 text-brand-orange animate-spin" />
      </div>
    );
  }

  return (
    <div className="p-4 md:p-6 space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <h1 className="font-barlow text-2xl md:text-3xl font-bold uppercase tracking-tight text-slate-800 dark:text-white flex items-center gap-2">
            <MapPin className="w-8 h-8 text-brand-orange" />
            GPS Tracking Automjetesh
          </h1>
          <p className="text-slate-500 text-sm mt-1">Monitorimi në kohë reale i automjeteve</p>
        </div>
        <div className="flex items-center gap-3">
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={autoRefresh}
              onChange={(e) => setAutoRefresh(e.target.checked)}
              className="rounded"
            />
            Auto-rifreskim
          </label>
          <Button 
            onClick={handleRefresh}
            disabled={refreshing}
            variant="outline"
          >
            <RefreshCw className={`w-4 h-4 mr-2 ${refreshing ? 'animate-spin' : ''}`} />
            Rifresko
          </Button>
        </div>
      </div>

      {/* Status Summary */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <Card className="bg-green-50 dark:bg-green-900/20 border-green-200 dark:border-green-800">
          <CardContent className="p-4 text-center">
            <Navigation className="w-8 h-8 text-green-500 mx-auto mb-2" />
            <p className="text-2xl font-bold text-green-600">{statusCounts.moving}</p>
            <p className="text-xs text-green-500">Në Lëvizje</p>
          </CardContent>
        </Card>
        <Card className="bg-yellow-50 dark:bg-yellow-900/20 border-yellow-200 dark:border-yellow-800">
          <CardContent className="p-4 text-center">
            <Power className="w-8 h-8 text-yellow-500 mx-auto mb-2" />
            <p className="text-2xl font-bold text-yellow-600">{statusCounts.idle}</p>
            <p className="text-xs text-yellow-500">Motor Ndezur</p>
          </CardContent>
        </Card>
        <Card className="bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700">
          <CardContent className="p-4 text-center">
            <MapPin className="w-8 h-8 text-slate-400 mx-auto mb-2" />
            <p className="text-2xl font-bold text-slate-600">{statusCounts.stopped}</p>
            <p className="text-xs text-slate-500">Ndalur</p>
          </CardContent>
        </Card>
        <Card className="bg-red-50 dark:bg-red-900/20 border-red-200 dark:border-red-800">
          <CardContent className="p-4 text-center">
            <AlertTriangle className="w-8 h-8 text-red-400 mx-auto mb-2" />
            <p className="text-2xl font-bold text-red-500">{statusCounts.offline}</p>
            <p className="text-xs text-red-400">Offline</p>
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Vehicle List */}
        <div className="lg:col-span-1 space-y-4">
          <Card className="bg-white dark:bg-slate-900">
            <CardHeader>
              <CardTitle className="text-lg flex items-center gap-2">
                <Car className="w-5 h-5 text-brand-orange" />
                Automjetet ({vehicles.length})
              </CardTitle>
            </CardHeader>
            <CardContent className="p-0 max-h-[500px] overflow-y-auto">
              {vehicles.length === 0 ? (
                <div className="text-center py-8 text-slate-500">
                  <Car className="w-12 h-12 mx-auto mb-4 opacity-50" />
                  <p>Nuk ka automjete me GPS</p>
                </div>
              ) : (
                <div className="divide-y dark:divide-slate-700">
                  {vehicles.map((vehicle) => (
                    <div
                      key={vehicle.vehicle_id}
                      className={`p-4 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors ${
                        selectedVehicle?.vehicle_id === vehicle.vehicle_id ? 'bg-orange-50 dark:bg-orange-900/20' : ''
                      }`}
                      onClick={() => selectVehicle(vehicle)}
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-3">
                          {getStatusIcon(vehicle.status)}
                          <div>
                            <p className="font-bold text-lg">{vehicle.targa}</p>
                            <p className="text-xs text-slate-500">{vehicle.marka} {vehicle.modello}</p>
                            {vehicle.conducente_name && (
                              <p className="text-xs text-slate-400 mt-1">
                                Shofer: {vehicle.conducente_name}
                              </p>
                            )}
                          </div>
                        </div>
                        <div className="text-right">
                          {getStatusBadge(vehicle.status)}
                          {vehicle.speed !== null && vehicle.speed > 0 && (
                            <p className="text-sm font-bold text-green-600 mt-1">
                              {vehicle.speed.toFixed(0)} km/h
                            </p>
                          )}
                        </div>
                      </div>
                      {vehicle.last_update && (
                        <p className="text-xs text-slate-400 mt-2 flex items-center gap-1">
                          <Clock className="w-3 h-3" />
                          {formatDateTime(vehicle.last_update)}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Map Placeholder & Details */}
        <div className="lg:col-span-2 space-y-4">
          {/* Map Card */}
          <Card className="bg-white dark:bg-slate-900">
            <CardHeader>
              <CardTitle className="text-lg">Harta GPS</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="h-64 bg-slate-100 dark:bg-slate-800 rounded-lg flex items-center justify-center">
                {selectedVehicle && selectedVehicle.latitude ? (
                  <div className="text-center">
                    <MapPin className="w-16 h-16 text-brand-orange mx-auto mb-4" />
                    <p className="font-bold text-lg">{selectedVehicle.targa}</p>
                    <p className="text-sm text-slate-500">
                      Lat: {selectedVehicle.latitude?.toFixed(6)}, 
                      Lng: {selectedVehicle.longitude?.toFixed(6)}
                    </p>
                    <a 
                      href={`https://www.google.com/maps?q=${selectedVehicle.latitude},${selectedVehicle.longitude}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-2 mt-3 text-brand-orange hover:underline"
                    >
                      Hap në Google Maps
                      <ChevronRight className="w-4 h-4" />
                    </a>
                  </div>
                ) : (
                  <div className="text-center text-slate-400">
                    <MapPin className="w-16 h-16 mx-auto mb-4 opacity-50" />
                    <p>Zgjidhni një automjet për të parë vendndodhjen</p>
                  </div>
                )}
              </div>
            </CardContent>
          </Card>

          {/* Selected Vehicle Details */}
          {selectedVehicle && (
            <Card className="bg-white dark:bg-slate-900">
              <CardHeader>
                <CardTitle className="text-lg flex items-center gap-2">
                  <Car className="w-5 h-5 text-brand-orange" />
                  {selectedVehicle.targa} - Detaje
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                  <div className="p-3 bg-slate-50 dark:bg-slate-800 rounded-lg text-center">
                    <Gauge className="w-6 h-6 mx-auto mb-2 text-blue-500" />
                    <p className="text-2xl font-bold">{selectedVehicle.speed?.toFixed(0) || 0}</p>
                    <p className="text-xs text-slate-500">km/h</p>
                  </div>
                  <div className="p-3 bg-slate-50 dark:bg-slate-800 rounded-lg text-center">
                    <Navigation className="w-6 h-6 mx-auto mb-2 text-green-500" />
                    <p className="text-2xl font-bold">{selectedVehicle.heading?.toFixed(0) || '-'}°</p>
                    <p className="text-xs text-slate-500">Drejtimi</p>
                  </div>
                  <div className="p-3 bg-slate-50 dark:bg-slate-800 rounded-lg text-center">
                    <Power className={`w-6 h-6 mx-auto mb-2 ${selectedVehicle.ignition_on ? 'text-green-500' : 'text-slate-400'}`} />
                    <p className="text-lg font-bold">{selectedVehicle.ignition_on ? 'ON' : 'OFF'}</p>
                    <p className="text-xs text-slate-500">Motori</p>
                  </div>
                  <div className="p-3 bg-slate-50 dark:bg-slate-800 rounded-lg text-center">
                    <Clock className="w-6 h-6 mx-auto mb-2 text-orange-500" />
                    <p className="text-sm font-bold">{formatTime(selectedVehicle.last_update)}</p>
                    <p className="text-xs text-slate-500">Përditësim</p>
                  </div>
                </div>

                {/* History Stats */}
                {vehicleHistory && (
                  <div className="mt-4 p-4 bg-blue-50 dark:bg-blue-900/20 rounded-lg">
                    <h4 className="font-medium mb-2 flex items-center gap-2">
                      <Route className="w-4 h-4" />
                      Statistikat e 24 orëve
                    </h4>
                    <div className="grid grid-cols-3 gap-4 text-center">
                      <div>
                        <p className="text-xl font-bold text-blue-600">
                          {vehicleHistory.statistics?.total_distance_km || 0} km
                        </p>
                        <p className="text-xs text-slate-500">Distanca</p>
                      </div>
                      <div>
                        <p className="text-xl font-bold text-blue-600">
                          {vehicleHistory.statistics?.total_moving_minutes || 0} min
                        </p>
                        <p className="text-xs text-slate-500">Në Lëvizje</p>
                      </div>
                      <div>
                        <p className="text-xl font-bold text-blue-600">
                          {vehicleHistory.statistics?.max_speed_kmh || 0} km/h
                        </p>
                        <p className="text-xs text-slate-500">Shpejtësi Max</p>
                      </div>
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          )}

          {/* Today's Trips Summary */}
          {todayTrips && todayTrips.trips?.length > 0 && (
            <Card className="bg-white dark:bg-slate-900">
              <CardHeader>
                <CardTitle className="text-lg flex items-center gap-2">
                  <Calendar className="w-5 h-5 text-brand-orange" />
                  Udhëtimet e Sotme ({todayTrips.total_vehicles_tracked})
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-2">
                  {todayTrips.trips.slice(0, 5).map((trip, idx) => (
                    <div key={idx} className="flex justify-between items-center p-3 bg-slate-50 dark:bg-slate-800 rounded-lg">
                      <div className="flex items-center gap-3">
                        <Car className="w-5 h-5 text-slate-400" />
                        <div>
                          <p className="font-medium">{trip.targa}</p>
                          <p className="text-xs text-slate-500">{trip.marka}</p>
                        </div>
                      </div>
                      <div className="text-right">
                        <p className="text-sm font-bold">{trip.max_speed} km/h max</p>
                        <p className="text-xs text-slate-500">{trip.moving_points} pikat në lëvizje</p>
                      </div>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
};

export default VehicleGPSPage;
