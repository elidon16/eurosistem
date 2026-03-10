import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { useParams, useNavigate } from 'react-router-dom';
import { useLanguage } from '../contexts/LanguageContext';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { Button } from '../components/ui/button';
import { Badge } from '../components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../components/ui/tabs';
import { ScrollArea } from '../components/ui/scroll-area';
import { 
  ArrowLeft, Building2, Phone, Mail, MapPin, User, FileText,
  Calendar, Euro, Package, ChevronRight, Eye, Warehouse, Clock
} from 'lucide-react';
import { toast } from 'sonner';

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;

const SupplierDetailPage = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { t } = useLanguage();
  const [fornitore, setFornitore] = useState(null);
  const [fatture, setFatture] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedFattura, setSelectedFattura] = useState(null);
  const [groupBy, setGroupBy] = useState('month'); // year, month, week

  useEffect(() => {
    fetchData();
  }, [id]);

  const fetchData = async () => {
    try {
      const [fornitoreRes, fattureRes] = await Promise.all([
        axios.get(`${API}/fornitori/${id}`),
        axios.get(`${API}/fatture-acquisto?fornitore_id=${id}`)
      ]);
      setFornitore(fornitoreRes.data);
      setFatture(fattureRes.data);
    } catch (err) {
      console.error('Error:', err);
      toast.error(t('error'));
    } finally {
      setLoading(false);
    }
  };

  // Group fatture by year/month/week
  const groupFatture = () => {
    const grouped = {};
    
    fatture.forEach(f => {
      const date = new Date(f.invoice_date || f.created_at);
      let key;
      
      switch (groupBy) {
        case 'year':
          key = date.getFullYear().toString();
          break;
        case 'week':
          const weekNum = getWeekNumber(date);
          key = `${date.getFullYear()} - Settimana ${weekNum}`;
          break;
        case 'month':
        default:
          key = date.toLocaleDateString('it-IT', { year: 'numeric', month: 'long' });
          break;
      }
      
      if (!grouped[key]) grouped[key] = [];
      grouped[key].push(f);
    });
    
    // Sort keys in descending order
    return Object.keys(grouped)
      .sort((a, b) => b.localeCompare(a))
      .reduce((obj, key) => {
        obj[key] = grouped[key];
        return obj;
      }, {});
  };

  const getWeekNumber = (date) => {
    const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
    const dayNum = d.getUTCDay() || 7;
    d.setUTCDate(d.getUTCDate() + 4 - dayNum);
    const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
    return Math.ceil((((d - yearStart) / 86400000) + 1) / 7);
  };

  const getTotals = () => {
    const total = fatture.reduce((sum, f) => sum + (f.total_with_vat || f.subtotal || 0), 0);
    const count = fatture.length;
    return { total, count };
  };

  const getLastFattura = () => {
    if (fatture.length === 0) return null;
    return fatture.reduce((latest, f) => {
      const fDate = new Date(f.invoice_date || f.created_at);
      const latestDate = new Date(latest.invoice_date || latest.created_at);
      return fDate > latestDate ? f : latest;
    });
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin w-8 h-8 border-4 border-brand-blue border-t-transparent rounded-full" />
      </div>
    );
  }

  if (!fornitore) {
    return (
      <div className="text-center py-12">
        <p className="text-slate-500">{t('supplier_not_found') || 'Fornitore non trovato'}</p>
        <Button onClick={() => navigate('/suppliers')} className="mt-4">
          <ArrowLeft className="w-4 h-4 mr-2" />
          {t('back') || 'Indietro'}
        </Button>
      </div>
    );
  }

  const { total, count } = getTotals();
  const lastFattura = getLastFattura();
  const groupedFatture = groupFatture();

  return (
    <div className="space-y-6" data-testid="supplier-detail-page">
      {/* Header */}
      <div className="flex items-center gap-4">
        <Button variant="ghost" onClick={() => navigate('/suppliers')}>
          <ArrowLeft className="w-5 h-5" />
        </Button>
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
            {fornitore.name}
          </h1>
          <p className="text-slate-600 dark:text-slate-400">
            {fornitore.nipt && `NIPT: ${fornitore.nipt}`}
          </p>
        </div>
      </div>

      {/* Info Cards */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        {/* Supplier Info */}
        <Card>
          <CardContent className="p-4 space-y-2 text-sm">
            {fornitore.address && (
              <div className="flex items-center gap-2 text-slate-600">
                <MapPin className="w-4 h-4" />
                <span>{[fornitore.address, fornitore.city, fornitore.country].filter(Boolean).join(', ')}</span>
              </div>
            )}
            {fornitore.phone && (
              <div className="flex items-center gap-2 text-slate-600">
                <Phone className="w-4 h-4" />
                <span>{fornitore.phone}</span>
              </div>
            )}
            {fornitore.email && (
              <div className="flex items-center gap-2 text-slate-600">
                <Mail className="w-4 h-4" />
                <span>{fornitore.email}</span>
              </div>
            )}
            {fornitore.contact_person && (
              <div className="flex items-center gap-2 text-slate-600">
                <User className="w-4 h-4" />
                <span>{fornitore.contact_person}</span>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Total Fatture */}
        <Card className="bg-blue-50 dark:bg-blue-900/20 border-blue-200">
          <CardContent className="p-4 text-center">
            <p className="text-sm text-blue-600 dark:text-blue-400">{t('total_invoices') || 'Totale Fatture'}</p>
            <p className="text-3xl font-bold text-blue-700 dark:text-blue-300">{count}</p>
          </CardContent>
        </Card>

        {/* Total Amount */}
        <Card className="bg-emerald-50 dark:bg-emerald-900/20 border-emerald-200">
          <CardContent className="p-4 text-center">
            <p className="text-sm text-emerald-600 dark:text-emerald-400">{t('total_amount') || 'Totale Importo'}</p>
            <p className="text-3xl font-bold text-emerald-700 dark:text-emerald-300">€{total.toFixed(2)}</p>
          </CardContent>
        </Card>

        {/* Last Fattura */}
        <Card className="bg-amber-50 dark:bg-amber-900/20 border-amber-200">
          <CardContent className="p-4 text-center">
            <p className="text-sm text-amber-600 dark:text-amber-400">{t('last_invoice') || 'Ultima Fattura'}</p>
            {lastFattura ? (
              <>
                <p className="text-lg font-bold text-amber-700 dark:text-amber-300">
                  €{(lastFattura.total_with_vat || lastFattura.subtotal || 0).toFixed(2)}
                </p>
                <p className="text-xs text-amber-600">
                  {new Date(lastFattura.invoice_date || lastFattura.created_at).toLocaleDateString()}
                </p>
              </>
            ) : (
              <p className="text-amber-700">-</p>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Fatture Section */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle className="flex items-center gap-2">
            <FileText className="w-5 h-5" />
            {t('purchase_invoices') || 'Fatture Acquisto'}
          </CardTitle>
          <div className="flex gap-2">
            <Button 
              variant={groupBy === 'week' ? 'default' : 'outline'} 
              size="sm"
              onClick={() => setGroupBy('week')}
            >
              {t('week') || 'Settimana'}
            </Button>
            <Button 
              variant={groupBy === 'month' ? 'default' : 'outline'} 
              size="sm"
              onClick={() => setGroupBy('month')}
            >
              {t('month') || 'Mese'}
            </Button>
            <Button 
              variant={groupBy === 'year' ? 'default' : 'outline'} 
              size="sm"
              onClick={() => setGroupBy('year')}
            >
              {t('year') || 'Anno'}
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          {fatture.length === 0 ? (
            <div className="text-center py-8">
              <FileText className="w-12 h-12 mx-auto text-slate-300 mb-4" />
              <p className="text-slate-500">{t('no_invoices') || 'Nessuna fattura'}</p>
            </div>
          ) : (
            <ScrollArea className="h-[500px]">
              {Object.entries(groupedFatture).map(([period, fattureList]) => (
                <div key={period} className="mb-6">
                  <div className="flex items-center justify-between mb-3 sticky top-0 bg-white dark:bg-slate-900 py-2">
                    <h3 className="font-semibold text-slate-700 dark:text-slate-300 capitalize">
                      {period}
                    </h3>
                    <Badge variant="outline">
                      {fattureList.length} {fattureList.length === 1 ? 'fattura' : 'fatture'} - 
                      €{fattureList.reduce((sum, f) => sum + (f.total_with_vat || f.subtotal || 0), 0).toFixed(2)}
                    </Badge>
                  </div>
                  <div className="space-y-2">
                    {fattureList.map((fattura) => (
                      <div 
                        key={fattura.id}
                        onClick={() => navigate(`/purchase-invoices/${fattura.id}`)}
                        className="flex items-center justify-between p-3 bg-slate-50 dark:bg-slate-800 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer transition-colors"
                      >
                        <div className="flex items-center gap-4">
                          <div className="w-10 h-10 bg-blue-100 dark:bg-blue-900/30 rounded-lg flex items-center justify-center">
                            <FileText className="w-5 h-5 text-blue-600" />
                          </div>
                          <div>
                            <p className="font-medium">
                              {fattura.invoice_number || `#${fattura.id.slice(0, 8)}`}
                            </p>
                            <div className="flex items-center gap-3 text-sm text-slate-500">
                              <span className="flex items-center gap-1">
                                <Calendar className="w-3 h-3" />
                                {new Date(fattura.invoice_date || fattura.created_at).toLocaleDateString()}
                              </span>
                              <span className="flex items-center gap-1">
                                <Package className="w-3 h-3" />
                                {fattura.items?.length || 0} articoli
                              </span>
                            </div>
                          </div>
                        </div>
                        <div className="flex items-center gap-4">
                          <div className="text-right">
                            <p className="font-semibold text-emerald-600">
                              €{(fattura.total_with_vat || fattura.subtotal || 0).toFixed(2)}
                            </p>
                            <Badge variant={fattura.status === 'completed' ? 'default' : 'secondary'} className="text-xs">
                              {fattura.status || 'pending'}
                            </Badge>
                          </div>
                          <ChevronRight className="w-5 h-5 text-slate-400" />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </ScrollArea>
          )}
        </CardContent>
      </Card>
    </div>
  );
};

export default SupplierDetailPage;
