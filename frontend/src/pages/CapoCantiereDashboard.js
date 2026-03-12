import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { useAuth } from '../contexts/AuthContext';
import { useLanguage } from '../contexts/LanguageContext';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { Button } from '../components/ui/button';
import { Badge } from '../components/ui/badge';
import { Progress } from '../components/ui/progress';
import { Building2, Package, Users, Plus, Clock, TrendingUp } from 'lucide-react';
import { useNavigate } from 'react-router-dom';

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;

const CapoCantiereDashboard = () => {
  const { t } = useLanguage();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [cantieri, setCantieri] = useState([]);
  const [materialiPending, setMaterialiPending] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    try {
      const [cantieriRes, materialiRes] = await Promise.all([
        axios.get(`${API}/cantieri`),
        axios.get(`${API}/materiali?is_missing=true`)
      ]);
      
      setCantieri(cantieriRes.data);
      setMaterialiPending(materialiRes.data.filter(m => m.status === 'pending'));
    } catch (err) {
      console.error('Error fetching data:', err);
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin w-8 h-8 border-4 border-brand-blue border-t-transparent rounded-full"></div>
      </div>
    );
  }

  return (
    <div className="space-y-6" data-testid="capo-cantiere-dashboard">
      {/* Header */}
      <div>
        <h1 className="font-barlow text-2xl font-bold text-slate-800 dark:text-white uppercase tracking-tight">
          I Miei Cantieri
        </h1>
        <p className="font-manrope text-slate-500 dark:text-slate-400 mt-1">
          Benvenuto, {user?.full_name}
        </p>
      </div>

      {/* Cantieri List */}
      <div className="grid gap-4">
        {cantieri.length > 0 ? (
          cantieri.map((cantiere) => (
            <Card 
              key={cantiere.id} 
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-sm hover:border-brand-blue/50 transition-all cursor-pointer"
              onClick={() => navigate(`/cantieri/${cantiere.id}`)}
            >
              <CardContent className="p-6">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div className="flex-1">
                    <div className="flex items-center gap-3 mb-2">
                      <div className="w-10 h-10 bg-brand-blue/10 rounded-sm flex items-center justify-center">
                        <Building2 className="w-5 h-5 text-brand-blue" />
                      </div>
                      <div>
                        <h3 className="font-barlow text-lg font-bold text-slate-800 dark:text-white uppercase">
                          {cantiere.name}
                        </h3>
                        <p className="font-manrope text-sm text-slate-500">{cantiere.address}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-4 mt-4 text-sm text-slate-500">
                      <span className="flex items-center gap-1">
                        <Users className="w-4 h-4" />
                        {cantiere.client_name}
                      </span>
                      {cantiere.start_date && (
                        <span className="flex items-center gap-1">
                          <Clock className="w-4 h-4" />
                          {new Date(cantiere.start_date).toLocaleDateString()}
                        </span>
                      )}
                    </div>
                  </div>
                  
                  <div className="md:w-48">
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-sm text-slate-500">{t('progress')}</span>
                      <span className="font-mono text-sm font-medium text-brand-blue">{cantiere.progress}%</span>
                    </div>
                    <Progress value={cantiere.progress} className="h-2" />
                  </div>
                </div>
              </CardContent>
            </Card>
          ))
        ) : (
          <Card className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-sm">
            <CardContent className="p-12 text-center">
              <Building2 className="w-16 h-16 mx-auto text-slate-300 dark:text-slate-600 mb-4" />
              <p className="text-slate-500">{t('no_cantiere_assigned') || 'Asnjë kantier i caktuar'}</p>
            </CardContent>
          </Card>
        )}
      </div>

      {/* Quick Actions */}
      {cantieri.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <Button 
            onClick={() => navigate(`/cantieri/${cantieri[0]?.id}/avanzamento`)}
            className="h-auto py-6 bg-brand-blue hover:bg-brand-blue/90 font-barlow uppercase tracking-wide"
            data-testid="new-avanzamento-btn"
          >
            <TrendingUp className="w-5 h-5 mr-2" />
            {t('new_progress')}
          </Button>
          <Button 
            onClick={() => navigate(`/cantieri/${cantieri[0]?.id}/materiale`)}
            variant="outline"
            className="h-auto py-6 border-amber-500 text-amber-500 hover:bg-amber-500/10 font-barlow uppercase tracking-wide"
            data-testid="request-material-btn"
          >
            <Package className="w-5 h-5 mr-2" />
            {t('material_request')}
          </Button>
          <Button 
            onClick={() => navigate(`/cantieri/${cantieri[0]?.id}/presenze`)}
            variant="outline"
            className="h-auto py-6 border-emerald-500 text-emerald-500 hover:bg-emerald-500/10 font-barlow uppercase tracking-wide"
            data-testid="manage-presenze-btn"
          >
            <Users className="w-5 h-5 mr-2" />
            {t('presenze')}
          </Button>
        </div>
      )}

      {/* Pending Materials Alert */}
      {materialiPending.length > 0 && (
        <Card className="bg-amber-500/5 border-2 border-amber-500/30 rounded-sm">
          <CardHeader className="pb-2">
            <CardTitle className="font-barlow text-lg font-bold text-amber-600 uppercase tracking-tight flex items-center gap-2">
              <Package className="w-5 h-5" />
              Materiali in Attesa ({materialiPending.length})
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-2">
              {materialiPending.slice(0, 3).map((m) => (
                <div key={m.id} className="flex items-center justify-between p-3 bg-white dark:bg-slate-900 rounded-sm border border-slate-200 dark:border-slate-700">
                  <span className="font-manrope font-medium">{m.product_name}</span>
                  <Badge variant={m.urgency === 'urgente' ? 'destructive' : 'secondary'}>
                    {m.quantity} {m.unit}
                  </Badge>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
};

export default CapoCantiereDashboard;
