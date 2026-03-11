import React, { useState, useEffect, useCallback, useRef } from 'react';
import axios from 'axios';
import { useLanguage } from '../contexts/LanguageContext';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { Button } from '../components/ui/button';
import { Badge } from '../components/ui/badge';
import { 
  MapPin, Users, Clock, AlertTriangle, CheckCircle, 
  RefreshCw, Calendar, Building2, Navigation, User, Layers
} from 'lucide-react';
import { toast } from 'sonner';
import { GoogleMap, useJsApiLoader, Marker, InfoWindow } from '@react-google-maps/api';

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;
const GOOGLE_MAPS_API_KEY = process.env.REACT_APP_GOOGLE_MAPS_API_KEY;

// Default center: Albania (Shkodër area)
const DEFAULT_CENTER = { lat: 42.0693, lng: 19.5033 };

const mapContainerStyle = {
  width: '100%',
  height: '400px',
  borderRadius: '8px'
};

const mapOptions = {
  disableDefaultUI: false,
  zoomControl: true,
  mapTypeControl: true,
  streetViewControl: false,
  fullscreenControl: true,
};

const CheckInMapPage = () => {
  const { t } = useLanguage();
  const [data, setData] = useState(null);
  const [cantieri, setCantieri] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [selectedMarker, setSelectedMarker] = useState(null);
  const [showWorkers, setShowWorkers] = useState(true);
  const [showCantieri, setShowCantieri] = useState(true);
  const [mapCenter, setMapCenter] = useState(DEFAULT_CENTER);
  const [myLocation, setMyLocation] = useState(null);
  const [locationError, setLocationError] = useState(null);
  const [gettingLocation, setGettingLocation] = useState(false);
  const mapRef = useRef(null);

  const { isLoaded, loadError } = useJsApiLoader({
    googleMapsApiKey: GOOGLE_MAPS_API_KEY,
  });

  // Function to center map on current location
  const centerOnMyLocation = () => {
    if (!navigator.geolocation) {
      toast.error('Geolokacioni nuk mbështetet nga ky browser');
      return;
    }
    
    setGettingLocation(true);
    toast.info('Duke kërkuar pozicionin...');
    
    // First try with high accuracy
    const tryGetPosition = (highAccuracy, attempt = 1) => {
      navigator.geolocation.getCurrentPosition(
        (position) => {
          const pos = {
            lat: position.coords.latitude,
            lng: position.coords.longitude
          };
          console.log('Got position:', pos);
          setMyLocation(pos);
          setMapCenter(pos);
          
          if (mapRef.current) {
            mapRef.current.panTo(pos);
            mapRef.current.setZoom(16);
          }
          toast.success(`Pozicioni: ${pos.lat.toFixed(4)}, ${pos.lng.toFixed(4)}`);
          setGettingLocation(false);
        },
        (error) => {
          console.error('Geolocation error:', error, 'attempt:', attempt);
          
          // If high accuracy failed, try without it
          if (highAccuracy && attempt === 1) {
            console.log('Trying without high accuracy...');
            tryGetPosition(false, 2);
            return;
          }
          
          setGettingLocation(false);
          
          let errorMsg = 'Gabim në gjetjen e pozicionit';
          switch(error.code) {
            case 1: // PERMISSION_DENIED
              errorMsg = 'Leja e vendndodhjes u refuzua. Shko te Settings > Safari > Location dhe aktivizo.';
              break;
            case 2: // POSITION_UNAVAILABLE
              errorMsg = 'Pozicioni nuk është i disponueshëm. Kontrollo GPS.';
              break;
            case 3: // TIMEOUT
              errorMsg = 'Koha përfundoi. Sigurohu që GPS është aktiv.';
              break;
            default:
              errorMsg = `Gabim: ${error.message}`;
          }
          toast.error(errorMsg);
        },
        { 
          enableHighAccuracy: highAccuracy, 
          timeout: highAccuracy ? 10000 : 15000, 
          maximumAge: 30000 
        }
      );
    };
    
    tryGetPosition(true, 1);
  };

  // Get user's current location on mount
  useEffect(() => {
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (position) => {
          const pos = {
            lat: position.coords.latitude,
            lng: position.coords.longitude
          };
          setMyLocation(pos);
        },
        (error) => {
          console.error('Geolocation error:', error);
          setLocationError(error.message);
        },
        { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 }
      );
    }
  }, []);

  const fetchData = async () => {
    try {
      const [checkinsRes, cantieriRes] = await Promise.all([
        axios.get(`${API}/check-in/today`),
        axios.get(`${API}/cantieri`)
      ]);
      setData(checkinsRes.data);
      setCantieri(cantieriRes.data || []);
      
      // Center map on first active worker or first cantiere
      const activeWorkers = checkinsRes.data?.active || [];
      if (activeWorkers.length > 0 && activeWorkers[0].check_in_latitude) {
        setMapCenter({
          lat: activeWorkers[0].check_in_latitude,
          lng: activeWorkers[0].check_in_longitude
        });
      } else if (cantieriRes.data?.length > 0) {
        const firstCantiere = cantieriRes.data.find(c => c.latitude && c.longitude);
        if (firstCantiere) {
          setMapCenter({ lat: firstCantiere.latitude, lng: firstCantiere.longitude });
        }
      }
    } catch (err) {
      console.error('Error fetching data:', err);
      if (err.response?.status === 401) {
        toast.error('Sessione scaduta, effettua nuovamente il login');
      } else if (err.response?.status === 403) {
        toast.error('Non hai i permessi per visualizzare questa pagina');
      } else {
        toast.error('Gabim në ngarkimin e të dhënave');
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    fetchData();
    const interval = setInterval(fetchData, 30000);
    return () => clearInterval(interval);
  }, []);

  const handleRefresh = () => {
    setRefreshing(true);
    fetchData();
  };

  const formatTime = (isoString) => {
    if (!isoString) return '-';
    return new Date(isoString).toLocaleTimeString('sq-AL', { hour: '2-digit', minute: '2-digit' });
  };

  const calculateHours = (checkIn, checkOut) => {
    if (!checkIn) return 0;
    const start = new Date(checkIn);
    const end = checkOut ? new Date(checkOut) : new Date();
    return ((end - start) / 1000 / 3600).toFixed(1);
  };

  const onMapLoad = useCallback((map) => {
    mapRef.current = map;
    
    // Fit bounds to show all markers
    const bounds = new window.google.maps.LatLngBounds();
    let hasMarkers = false;

    // Add worker positions
    data?.active?.forEach(w => {
      if (w.check_in_latitude && w.check_in_longitude) {
        bounds.extend({ lat: w.check_in_latitude, lng: w.check_in_longitude });
        hasMarkers = true;
      }
    });

    // Add cantieri positions
    cantieri.forEach(c => {
      if (c.latitude && c.longitude) {
        bounds.extend({ lat: c.latitude, lng: c.longitude });
        hasMarkers = true;
      }
    });

    if (hasMarkers) {
      map.fitBounds(bounds);
    }
  }, [data, cantieri]);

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
            Harta e Prezencave GPS
          </h1>
          <p className="text-slate-500 flex items-center gap-2 mt-1">
            <Calendar className="w-4 h-4" />
            {new Date().toLocaleDateString('sq-AL', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
          </p>
        </div>
        <Button onClick={handleRefresh} disabled={refreshing} variant="outline">
          <RefreshCw className={`w-4 h-4 mr-2 ${refreshing ? 'animate-spin' : ''}`} />
          Rifresko
        </Button>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <Card className="bg-emerald-50 dark:bg-emerald-900/20 border border-emerald-200 dark:border-emerald-800 rounded-sm">
          <CardContent className="p-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-sm bg-emerald-500/20 flex items-center justify-center">
                <CheckCircle className="w-5 h-5 text-emerald-500" />
              </div>
              <div>
                <p className="text-2xl font-bold text-emerald-600">{data?.active?.length || 0}</p>
                <p className="text-xs text-emerald-600 uppercase">Në Punë</p>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-sm">
          <CardContent className="p-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-sm bg-slate-500/20 flex items-center justify-center">
                <Clock className="w-5 h-5 text-slate-500" />
              </div>
              <div>
                <p className="text-2xl font-bold text-slate-600 dark:text-slate-300">{data?.completed?.length || 0}</p>
                <p className="text-xs text-slate-500 uppercase">Përfunduar</p>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 rounded-sm">
          <CardContent className="p-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-sm bg-amber-500/20 flex items-center justify-center">
                <AlertTriangle className="w-5 h-5 text-amber-500" />
              </div>
              <div>
                <p className="text-2xl font-bold text-amber-600">{data?.warnings?.length || 0}</p>
                <p className="text-xs text-amber-600 uppercase">Anomali</p>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="bg-brand-blue/5 border border-brand-blue/20 rounded-sm">
          <CardContent className="p-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-sm bg-brand-blue/20 flex items-center justify-center">
                <Building2 className="w-5 h-5 text-brand-blue" />
              </div>
              <div>
                <p className="text-2xl font-bold text-brand-blue">{cantieri.filter(c => c.status === 'in_corso').length}</p>
                <p className="text-xs text-brand-blue uppercase">Kantieret Aktive</p>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Map Section */}
      <Card className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-sm overflow-hidden">
        <CardHeader className="pb-2">
          <div className="flex items-center justify-between">
            <CardTitle className="font-barlow text-lg font-bold uppercase flex items-center gap-2">
              <MapPin className="w-5 h-5 text-brand-orange" />
              Harta GPS
            </CardTitle>
            <div className="flex gap-2">
              <Button 
                size="sm" 
                variant="outline"
                onClick={centerOnMyLocation}
                disabled={gettingLocation}
                className={`text-blue-600 border-blue-300 ${gettingLocation ? 'animate-pulse' : ''}`}
                title="Qendërzo te pozicioni im"
              >
                {gettingLocation ? (
                  <div className="w-4 h-4 border-2 border-blue-600 border-t-transparent rounded-full animate-spin" />
                ) : (
                  <Navigation className="w-4 h-4" />
                )}
              </Button>
              <Button 
                size="sm" 
                variant={showWorkers ? "default" : "outline"}
                onClick={() => setShowWorkers(!showWorkers)}
                className={showWorkers ? "bg-emerald-500 hover:bg-emerald-600" : ""}
              >
                <User className="w-4 h-4 mr-1" />
                Punëtorët
              </Button>
              <Button 
                size="sm" 
                variant={showCantieri ? "default" : "outline"}
                onClick={() => setShowCantieri(!showCantieri)}
                className={showCantieri ? "bg-brand-blue hover:bg-brand-blue/90" : ""}
              >
                <Building2 className="w-4 h-4 mr-1" />
                Kantieret
              </Button>
            </div>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          {loadError && (
            <div className="h-[400px] flex items-center justify-center bg-slate-100 dark:bg-slate-800">
              <p className="text-red-500">Gabim në ngarkimin e Google Maps</p>
            </div>
          )}
          
          {!isLoaded && !loadError && (
            <div className="h-[400px] flex items-center justify-center bg-slate-100 dark:bg-slate-800">
              <div className="animate-spin w-8 h-8 border-4 border-brand-blue border-t-transparent rounded-full"></div>
            </div>
          )}

          {isLoaded && (
            <GoogleMap
              mapContainerStyle={mapContainerStyle}
              center={mapCenter}
              zoom={12}
              options={mapOptions}
              onLoad={onMapLoad}
            >
              {/* My Location marker (blue pulsing dot) */}
              {myLocation && (
                <Marker
                  position={myLocation}
                  icon={{
                    url: 'data:image/svg+xml;charset=UTF-8,' + encodeURIComponent(`
                      <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24">
                        <circle cx="12" cy="12" r="10" fill="#3b82f6" fill-opacity="0.3" stroke="#3b82f6" stroke-width="2"/>
                        <circle cx="12" cy="12" r="5" fill="#3b82f6"/>
                      </svg>
                    `),
                    scaledSize: new window.google.maps.Size(24, 24),
                    anchor: new window.google.maps.Point(12, 12),
                  }}
                  onClick={() => setSelectedMarker({ type: 'myLocation', data: myLocation })}
                  zIndex={1000}
                />
              )}

              {/* Worker markers */}
              {showWorkers && data?.active?.map((worker, idx) => (
                worker.check_in_latitude && worker.check_in_longitude && (
                  <Marker
                    key={`worker-${idx}`}
                    position={{ lat: worker.check_in_latitude, lng: worker.check_in_longitude }}
                    icon={{
                      url: 'data:image/svg+xml;charset=UTF-8,' + encodeURIComponent(`
                        <svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 24 24" fill="#10b981">
                          <circle cx="12" cy="12" r="10" fill="#10b981" stroke="white" stroke-width="2"/>
                          <circle cx="12" cy="8" r="3" fill="white"/>
                          <path d="M6 18c0-3 3-5 6-5s6 2 6 5" fill="white"/>
                        </svg>
                      `),
                      scaledSize: new window.google.maps.Size(36, 36),
                    }}
                    onClick={() => setSelectedMarker({ type: 'worker', data: worker })}
                  />
                )
              ))}

              {/* Cantiere markers */}
              {showCantieri && cantieri.map((cantiere, idx) => (
                cantiere.latitude && cantiere.longitude && (
                  <Marker
                    key={`cantiere-${idx}`}
                    position={{ lat: cantiere.latitude, lng: cantiere.longitude }}
                    icon={{
                      url: 'data:image/svg+xml;charset=UTF-8,' + encodeURIComponent(`
                        <svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 24 24" fill="#3b82f6">
                          <rect x="2" y="8" width="20" height="14" rx="2" fill="#3b82f6" stroke="white" stroke-width="2"/>
                          <polygon points="12,2 22,8 2,8" fill="#3b82f6" stroke="white" stroke-width="2"/>
                        </svg>
                      `),
                      scaledSize: new window.google.maps.Size(36, 36),
                    }}
                    onClick={() => setSelectedMarker({ type: 'cantiere', data: cantiere })}
                  />
                )
              ))}

              {/* Info Window */}
              {selectedMarker && (
                <InfoWindow
                  position={
                    selectedMarker.type === 'worker'
                      ? { lat: selectedMarker.data.check_in_latitude, lng: selectedMarker.data.check_in_longitude }
                      : selectedMarker.type === 'myLocation'
                      ? myLocation
                      : { lat: selectedMarker.data.latitude, lng: selectedMarker.data.longitude }
                  }
                  onCloseClick={() => setSelectedMarker(null)}
                >
                  <div className="p-2 min-w-[200px]">
                    {selectedMarker.type === 'myLocation' ? (
                      <>
                        <h3 className="font-bold text-blue-600 flex items-center gap-1">
                          <Navigation className="w-4 h-4" />
                          La tua posizione
                        </h3>
                        <p className="text-sm text-slate-600 mt-1">
                          Lat: {myLocation?.lat.toFixed(6)}
                        </p>
                        <p className="text-sm text-slate-600">
                          Lng: {myLocation?.lng.toFixed(6)}
                        </p>
                      </>
                    ) : selectedMarker.type === 'worker' ? (
                      <>
                        <h3 className="font-bold text-emerald-600 flex items-center gap-1">
                          <User className="w-4 h-4" />
                          {selectedMarker.data.user_name}
                        </h3>
                        <p className="text-sm text-slate-600 mt-1">
                          <strong>Check-in:</strong> {formatTime(selectedMarker.data.check_in_time)}
                        </p>
                        <p className="text-sm text-slate-600">
                          <strong>Ore lavorate:</strong> {calculateHours(selectedMarker.data.check_in_time)}h
                        </p>
                        {selectedMarker.data.cantiere_name && (
                          <p className="text-sm text-slate-600">
                            <strong>Cantiere:</strong> {selectedMarker.data.cantiere_name}
                          </p>
                        )}
                        {selectedMarker.data.distance_from_cantiere && (
                          <p className={`text-sm mt-1 ${selectedMarker.data.distance_from_cantiere > 200 ? 'text-red-500' : 'text-emerald-500'}`}>
                            <strong>Distanca:</strong> {selectedMarker.data.distance_from_cantiere}m nga kantieri
                          </p>
                        )}
                      </>
                    ) : (
                      <>
                        <h3 className="font-bold text-brand-blue flex items-center gap-1">
                          <Building2 className="w-4 h-4" />
                          {selectedMarker.data.name}
                        </h3>
                        <p className="text-sm text-slate-600 mt-1">
                          {selectedMarker.data.address}
                        </p>
                        <Badge className={`mt-2 ${
                          selectedMarker.data.status === 'in_corso' ? 'bg-emerald-100 text-emerald-700' :
                          selectedMarker.data.status === 'completato' ? 'bg-slate-100 text-slate-700' :
                          'bg-amber-100 text-amber-700'
                        }`}>
                          {selectedMarker.data.status === 'in_corso' ? 'In Corso' : 
                           selectedMarker.data.status === 'completato' ? 'Completato' : 'Pianificato'}
                        </Badge>
                      </>
                    )}
                  </div>
                </InfoWindow>
              )}
            </GoogleMap>
          )}
        </CardContent>
      </Card>

      {/* Warnings Section */}
      {data?.warnings?.length > 0 && (
        <Card className="bg-red-50 dark:bg-red-900/20 border-2 border-red-200 dark:border-red-800 rounded-sm">
          <CardHeader className="pb-2">
            <CardTitle className="font-barlow text-lg font-bold text-red-600 uppercase flex items-center gap-2">
              <AlertTriangle className="w-5 h-5" />
              Anomalitë e Zbuluara
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-2">
              {data.warnings.map((w, idx) => (
                <div key={idx} className="flex items-center justify-between p-3 bg-white dark:bg-slate-800 rounded-md border border-red-200 dark:border-red-800">
                  <div className="flex items-center gap-3">
                    <User className="w-5 h-5 text-red-500" />
                    <div>
                      <p className="font-semibold text-slate-800 dark:text-white">{w.user_name}</p>
                      <p className="text-sm text-red-500">{w.warning_message || 'Check-in larg nga kantieri'}</p>
                    </div>
                  </div>
                  <div className="text-right">
                    <p className="text-xs text-slate-500">{formatTime(w.check_in_time)}</p>
                    {w.distance_from_cantiere && (
                      <Badge variant="destructive" className="mt-1">
                        {w.distance_from_cantiere}m di distanza
                      </Badge>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Active Workers List */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Active Workers */}
        <Card className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-sm">
          <CardHeader className="pb-2">
            <CardTitle className="font-barlow text-lg font-bold uppercase flex items-center gap-2">
              <CheckCircle className="w-5 h-5 text-emerald-500" />
              Punëtorët në Punë ({data?.active?.length || 0})
            </CardTitle>
          </CardHeader>
          <CardContent>
            {data?.active?.length === 0 ? (
              <p className="text-slate-500 text-center py-4">Asnjë punëtor në punë</p>
            ) : (
              <div className="space-y-2 max-h-[300px] overflow-y-auto">
                {data?.active?.map((w, idx) => (
                  <div key={idx} className="flex items-center justify-between p-3 bg-emerald-50 dark:bg-emerald-900/20 rounded-md">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-full bg-emerald-500 flex items-center justify-center text-white font-bold">
                        {w.user_name?.charAt(0) || '?'}
                      </div>
                      <div>
                        <p className="font-semibold text-slate-800 dark:text-white">{w.user_name}</p>
                        <p className="text-xs text-slate-500">{w.cantiere_name || 'Cantiere non specificato'}</p>
                      </div>
                    </div>
                    <div className="text-right">
                      <p className="text-sm font-medium text-emerald-600">{calculateHours(w.check_in_time)}h</p>
                      <p className="text-xs text-slate-500">{formatTime(w.check_in_time)}</p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Completed Workers */}
        <Card className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-sm">
          <CardHeader className="pb-2">
            <CardTitle className="font-barlow text-lg font-bold uppercase flex items-center gap-2">
              <Clock className="w-5 h-5 text-slate-500" />
              Turnet e Përfunduara ({data?.completed?.length || 0})
            </CardTitle>
          </CardHeader>
          <CardContent>
            {data?.completed?.length === 0 ? (
              <p className="text-slate-500 text-center py-4">Nessun turno completato oggi</p>
            ) : (
              <div className="space-y-2 max-h-[300px] overflow-y-auto">
                {data?.completed?.map((w, idx) => (
                  <div key={idx} className="flex items-center justify-between p-3 bg-slate-50 dark:bg-slate-800 rounded-md">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-full bg-slate-400 flex items-center justify-center text-white font-bold">
                        {w.user_name?.charAt(0) || '?'}
                      </div>
                      <div>
                        <p className="font-semibold text-slate-800 dark:text-white">{w.user_name}</p>
                        <p className="text-xs text-slate-500">{w.cantiere_name || 'Cantiere non specificato'}</p>
                      </div>
                    </div>
                    <div className="text-right">
                      <p className="text-sm font-medium text-slate-600">{calculateHours(w.check_in_time, w.check_out_time)}h</p>
                      <p className="text-xs text-slate-500">
                        {formatTime(w.check_in_time)} - {formatTime(w.check_out_time)}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
};

export default CheckInMapPage;
