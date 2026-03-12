import React, { useState, useEffect, useCallback } from 'react';
import axios from 'axios';
import { useNavigate } from 'react-router-dom';
import { useLanguage } from '../contexts/LanguageContext';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import { Textarea } from '../components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../components/ui/select';
import { Badge } from '../components/ui/badge';
import { Progress } from '../components/ui/progress';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '../components/ui/dialog';
import { 
  Building2, Plus, Search, MapPin, Users, 
  Calendar, Euro, ChevronRight, Edit, Trash2, Navigation, X
} from 'lucide-react';
import { toast } from 'sonner';
import { GoogleMap, useJsApiLoader, Marker } from '@react-google-maps/api';

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;
const GOOGLE_MAPS_API_KEY = process.env.REACT_APP_GOOGLE_MAPS_API_KEY;

const CantieriPage = () => {
  const { t } = useLanguage();
  const navigate = useNavigate();
  const [cantieri, setCantieri] = useState([]);
  const [capiCantiere, setCapiCantiere] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [showNewDialog, setShowNewDialog] = useState(false);
  const [showMapPicker, setShowMapPicker] = useState(false);
  
  const { isLoaded } = useJsApiLoader({
    googleMapsApiKey: GOOGLE_MAPS_API_KEY,
  });
  
  // Form state
  const [formData, setFormData] = useState({
    name: '',
    address: '',
    client_name: '',
    client_phone: '',
    capo_cantiere_id: '',
    start_date: '',
    estimated_end_date: '',
    budget: '',
    description: '',
    latitude: null,
    longitude: null
  });

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    try {
      const [cantieriRes, usersRes] = await Promise.all([
        axios.get(`${API}/cantieri`),
        axios.get(`${API}/users?role=capo_cantiere`)
      ]);
      setCantieri(cantieriRes.data);
      setCapiCantiere(usersRes.data);
    } catch (err) {
      console.error('Error:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      const payload = {
        ...formData,
        budget: formData.budget ? parseFloat(formData.budget) : null,
        latitude: formData.latitude,
        longitude: formData.longitude
      };
      await axios.post(`${API}/cantieri`, payload);
      toast.success(t('cantiere_created'));
      setShowNewDialog(false);
      setFormData({
        name: '', address: '', client_name: '', client_phone: '',
        capo_cantiere_id: '', start_date: '', estimated_end_date: '',
        budget: '', description: '', latitude: null, longitude: null
      });
      fetchData();
    } catch (err) {
      toast.error(t('error'));
    }
  };

  const handleMapClick = useCallback((e) => {
    const lat = e.latLng.lat();
    const lng = e.latLng.lng();
    setFormData(prev => ({
      ...prev,
      latitude: lat,
      longitude: lng
    }));
  }, []);

  const getCurrentLocation = () => {
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (position) => {
          setFormData(prev => ({
            ...prev,
            latitude: position.coords.latitude,
            longitude: position.coords.longitude
          }));
          toast.success('Pozicioni GPS u mor');
        },
        (error) => {
          toast.error('Gabim GPS: ' + error.message);
        },
        { enableHighAccuracy: true }
      );
    } else {
      toast.error('GPS nuk mbështetet');
    }
  };

  const filteredCantieri = cantieri.filter(c => {
    const matchesSearch = c.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
                          c.address.toLowerCase().includes(searchTerm.toLowerCase()) ||
                          c.client_name.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesStatus = statusFilter === 'all' || c.status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin w-8 h-8 border-4 border-brand-blue border-t-transparent rounded-full"></div>
      </div>
    );
  }

  return (
    <div className="space-y-6 overflow-hidden" data-testid="cantieri-page">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="font-barlow text-2xl font-bold text-slate-800 dark:text-white uppercase tracking-tight">
            {t('cantieri')}
          </h1>
          <p className="font-manrope text-slate-500">{cantieri.length} {t('total_cantieri')}</p>
        </div>
        
        <Dialog open={showNewDialog} onOpenChange={setShowNewDialog}>
          <DialogTrigger asChild>
            <Button className="bg-brand-blue hover:bg-brand-blue/90 font-barlow uppercase tracking-wide" data-testid="new-cantiere-dialog-btn">
              <Plus className="w-4 h-4 mr-2" />
              {t('new_cantiere')}
            </Button>
          </DialogTrigger>
          <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle className="font-barlow uppercase">{t('new_cantiere')}</DialogTitle>
            </DialogHeader>
            <form onSubmit={handleSubmit} className="space-y-4 pt-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <Label>{t('cantiere_name')} *</Label>
                  <Input
                    value={formData.name}
                    onChange={(e) => setFormData({...formData, name: e.target.value})}
                    placeholder={t('example_site')}
                    required
                    data-testid="cantiere-name-input"
                  />
                </div>
                <div>
                  <Label>{t('address')} *</Label>
                  <Input
                    value={formData.address}
                    onChange={(e) => setFormData({...formData, address: e.target.value})}
                    placeholder={t('example_address')}
                    required
                    data-testid="cantiere-address-input"
                  />
                </div>
                <div>
                  <Label>{t('client_name')} *</Label>
                  <Input
                    value={formData.client_name}
                    onChange={(e) => setFormData({...formData, client_name: e.target.value})}
                    placeholder={t('client_name_ph')}
                    required
                    data-testid="cantiere-client-input"
                  />
                </div>
                <div>
                  <Label>{t('client_phone')}</Label>
                  <Input
                    value={formData.client_phone}
                    onChange={(e) => setFormData({...formData, client_phone: e.target.value})}
                    placeholder="+39 ..."
                  />
                </div>
                <div>
                  <Label>{t('capo_cantiere')}</Label>
                  <Select value={formData.capo_cantiere_id} onValueChange={(v) => setFormData({...formData, capo_cantiere_id: v})}>
                    <SelectTrigger data-testid="cantiere-capo-select">
                      <SelectValue placeholder={t('select_capo')} />
                    </SelectTrigger>
                    <SelectContent>
                      {capiCantiere.map((u) => (
                        <SelectItem key={u.id} value={u.id}>{u.full_name}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label>{t('budget')} (€)</Label>
                  <Input
                    type="number"
                    value={formData.budget}
                    onChange={(e) => setFormData({...formData, budget: e.target.value})}
                    placeholder="0.00"
                  />
                </div>
                <div>
                  <Label>{t('start_date')}</Label>
                  <Input
                    type="date"
                    value={formData.start_date}
                    onChange={(e) => setFormData({...formData, start_date: e.target.value})}
                  />
                </div>
                <div>
                  <Label>{t('end_date')}</Label>
                  <Input
                    type="date"
                    value={formData.estimated_end_date}
                    onChange={(e) => setFormData({...formData, estimated_end_date: e.target.value})}
                  />
                </div>
              </div>
              <div>
                <Label>{t('description')}</Label>
                <Textarea
                  value={formData.description}
                  onChange={(e) => setFormData({...formData, description: e.target.value})}
                  placeholder={t('site_description')}
                  rows={3}
                />
              </div>
              
              {/* GPS Location Section */}
              <div className="border-t pt-4">
                <Label className="flex items-center gap-2 mb-3">
                  <MapPin className="w-4 h-4 text-brand-orange" />
                  Pozicioni GPS (opsionale)
                </Label>
                
                <div className="flex gap-2 mb-3">
                  <Button 
                    type="button" 
                    variant="outline" 
                    onClick={getCurrentLocation}
                    className="flex-1"
                  >
                    <Navigation className="w-4 h-4 mr-2" />
                    Përdor pozicionin aktual
                  </Button>
                  <Button 
                    type="button" 
                    variant="outline" 
                    onClick={() => setShowMapPicker(!showMapPicker)}
                    className="flex-1"
                  >
                    <MapPin className="w-4 h-4 mr-2" />
                    {showMapPicker ? 'Fshih hartën' : 'Zgjidh nga harta'}
                  </Button>
                </div>
                
                {formData.latitude && formData.longitude && (
                  <div className="flex items-center gap-2 p-2 bg-emerald-50 dark:bg-emerald-900/20 rounded-md text-sm mb-3">
                    <MapPin className="w-4 h-4 text-emerald-500" />
                    <span className="text-emerald-700 dark:text-emerald-400">
                      Lat: {formData.latitude.toFixed(6)}, Lng: {formData.longitude.toFixed(6)}
                    </span>
                    <Button 
                      type="button" 
                      variant="ghost" 
                      size="sm" 
                      onClick={() => setFormData({...formData, latitude: null, longitude: null})}
                      className="ml-auto h-6 w-6 p-0 text-red-500"
                    >
                      <X className="w-3 h-3" />
                    </Button>
                  </div>
                )}
                
                {showMapPicker && isLoaded && (
                  <div className="rounded-lg overflow-hidden border border-slate-200 dark:border-slate-700">
                    <p className="text-xs text-slate-500 p-2 bg-slate-50 dark:bg-slate-800">
                      Kliko në hartë për të zgjedhur pozicionin e kantierit
                    </p>
                    <GoogleMap
                      mapContainerStyle={{ width: '100%', height: '250px' }}
                      center={formData.latitude && formData.longitude 
                        ? { lat: formData.latitude, lng: formData.longitude }
                        : { lat: 42.0693, lng: 19.5033 }
                      }
                      zoom={13}
                      onClick={handleMapClick}
                      options={{ disableDefaultUI: true, zoomControl: true }}
                    >
                      {formData.latitude && formData.longitude && (
                        <Marker 
                          position={{ lat: formData.latitude, lng: formData.longitude }}
                          icon={{
                            url: 'data:image/svg+xml;charset=UTF-8,' + encodeURIComponent(`
                              <svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 24 24" fill="#ef4444">
                                <path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7zm0 9.5c-1.38 0-2.5-1.12-2.5-2.5s1.12-2.5 2.5-2.5 2.5 1.12 2.5 2.5-1.12 2.5-2.5 2.5z"/>
                              </svg>
                            `),
                            scaledSize: new window.google.maps.Size(32, 32),
                          }}
                        />
                      )}
                    </GoogleMap>
                  </div>
                )}
              </div>

              <div className="flex justify-end gap-3 pt-4">
                <Button type="button" variant="outline" onClick={() => setShowNewDialog(false)}>
                  {t('cancel')}
                </Button>
                <Button type="submit" className="bg-brand-blue hover:bg-brand-blue/90" data-testid="submit-cantiere-btn">
                  {t('create')}
                </Button>
              </div>
            </form>
          </DialogContent>
        </Dialog>
      </div>

      {/* Filters */}
      <div className="flex flex-col md:flex-row gap-4">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
          <Input
            placeholder={t('search')}
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="pl-10"
            data-testid="search-cantieri-input"
          />
        </div>
        <Select value={statusFilter} onValueChange={setStatusFilter}>
          <SelectTrigger className="w-full md:w-48">
            <SelectValue placeholder={t('status')} />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">{t('all_statuses')}</SelectItem>
            <SelectItem value="attivo">{t('active')}</SelectItem>
            <SelectItem value="chiuso">{t('closed')}</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {/* Cantieri List */}
      <div className="grid gap-4">
        {filteredCantieri.length > 0 ? (
          filteredCantieri.map((cantiere) => (
            <Card 
              key={cantiere.id}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-sm hover:border-brand-blue/50 transition-all cursor-pointer group"
              onClick={() => navigate(`/cantieri/${cantiere.id}`)}
            >
              <CardContent className="p-4 md:p-6">
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-start gap-3 md:gap-4">
                      <div className="w-10 h-10 md:w-12 md:h-12 bg-brand-blue/10 rounded-sm flex items-center justify-center flex-shrink-0">
                        <Building2 className="w-5 h-5 md:w-6 md:h-6 text-brand-blue" />
                      </div>
                      <div className="flex-1 min-w-0 overflow-hidden">
                        <div className="flex flex-wrap items-center gap-2 md:gap-3 mb-1">
                          <h3 className="font-barlow text-base md:text-lg font-bold text-slate-800 dark:text-white uppercase truncate max-w-full">
                            {cantiere.name}
                          </h3>
                          <Badge variant={cantiere.status === 'attivo' ? 'default' : 'secondary'} className="flex-shrink-0">
                            {cantiere.status === 'attivo' ? t('active') : t('closed')}
                          </Badge>
                        </div>
                        <div className="flex flex-wrap items-center gap-2 md:gap-4 text-xs md:text-sm text-slate-500">
                          <span className="flex items-center gap-1 truncate max-w-[150px] md:max-w-none">
                            <MapPin className="w-3 h-3 md:w-4 md:h-4 flex-shrink-0" />
                            <span className="truncate">{cantiere.address}</span>
                          </span>
                          <span className="flex items-center gap-1 truncate max-w-[120px] md:max-w-none">
                            <Users className="w-3 h-3 md:w-4 md:h-4 flex-shrink-0" />
                            <span className="truncate">{cantiere.client_name}</span>
                          </span>
                          {cantiere.budget && (
                            <span className="flex items-center gap-1">
                              <Euro className="w-3 h-3 md:w-4 md:h-4 flex-shrink-0" />
                              €{cantiere.budget.toLocaleString()}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                  
                  <div className="w-full lg:w-56 flex items-center gap-4 mt-2 lg:mt-0">
                    <div className="flex-1">
                      <div className="flex items-center justify-between mb-1">
                        <span className="text-xs text-slate-500 uppercase">{t('progress')}</span>
                        <span className="font-mono text-sm font-bold text-brand-blue">{cantiere.progress}%</span>
                      </div>
                      <Progress value={cantiere.progress} className="h-2" />
                    </div>
                    <ChevronRight className="w-5 h-5 text-slate-400 group-hover:text-brand-blue transition-colors" />
                  </div>
                </div>
              </CardContent>
            </Card>
          ))
        ) : (
          <Card className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-sm">
            <CardContent className="p-12 text-center">
              <Building2 className="w-16 h-16 mx-auto text-slate-300 dark:text-slate-600 mb-4" />
              <p className="text-slate-500">{t('no_sites_found')}</p>
              <Button 
                onClick={() => setShowNewDialog(true)} 
                className="mt-4 bg-brand-blue hover:bg-brand-blue/90"
              >
                <Plus className="w-4 h-4 mr-2" />
                {t('new_cantiere')}
              </Button>
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
};

export default CantieriPage;
