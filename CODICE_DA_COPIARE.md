# CODICE COMPLETO DA COPIARE

## ============================================================
## FILE 1: frontend/src/pages/SupplierDetailPage.js
## ============================================================

```javascript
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
```

## ============================================================
## FILE 2: frontend/src/pages/PurchaseInvoiceDetailPage.js
## ============================================================

```javascript
import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { useParams, useNavigate } from 'react-router-dom';
import { useLanguage } from '../contexts/LanguageContext';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { Button } from '../components/ui/button';
import { Badge } from '../components/ui/badge';
import { ScrollArea } from '../components/ui/scroll-area';
import { 
  ArrowLeft, FileText, Calendar, Euro, Package, Truck, Building2,
  Warehouse, MapPin, Trash2, AlertTriangle
} from 'lucide-react';
import { toast } from 'sonner';

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;

const PurchaseInvoiceDetailPage = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { t } = useLanguage();
  const [fattura, setFattura] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchFattura();
  }, [id]);

  const fetchFattura = async () => {
    try {
      const res = await axios.get(`${API}/fatture-acquisto/${id}`);
      setFattura(res.data);
    } catch (err) {
      console.error('Error:', err);
      toast.error(t('error'));
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async () => {
    if (!window.confirm(t('confirm_delete_invoice') || 'Sei sicuro di voler eliminare questa fattura? I materiali verranno rimossi anche dai cantieri/magazzini.')) {
      return;
    }
    
    try {
      await axios.delete(`${API}/fatture-acquisto/${id}`);
      toast.success(t('invoice_deleted') || 'Fattura eliminata');
      navigate('/purchase-invoices');
    } catch (err) {
      toast.error(err.response?.data?.detail || t('error'));
    }
  };

  // Group items by destination
  const groupItemsByDestination = () => {
    if (!fattura?.items) return {};
    
    const grouped = {
      cantieri: {},
      magazzini: {}
    };
    
    fattura.items.forEach(item => {
      const destType = item.destination_type === 'cantiere' ? 'cantieri' : 'magazzini';
      const destId = item.destination_id;
      const destName = item.destination_name || 'Sconosciuto';
      
      if (!grouped[destType][destId]) {
        grouped[destType][destId] = {
          name: destName,
          items: [],
          total: 0
        };
      }
      
      grouped[destType][destId].items.push(item);
      grouped[destType][destId].total += item.total || (item.quantity * item.unit_price);
    });
    
    return grouped;
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin w-8 h-8 border-4 border-brand-blue border-t-transparent rounded-full" />
      </div>
    );
  }

  if (!fattura) {
    return (
      <div className="text-center py-12">
        <p className="text-slate-500">{t('invoice_not_found') || 'Fattura non trovata'}</p>
        <Button onClick={() => navigate('/purchase-invoices')} className="mt-4">
          <ArrowLeft className="w-4 h-4 mr-2" />
          {t('back') || 'Indietro'}
        </Button>
      </div>
    );
  }

  const groupedItems = groupItemsByDestination();

  return (
    <div className="space-y-6" data-testid="purchase-invoice-detail-page">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-4">
          <Button variant="ghost" onClick={() => navigate('/purchase-invoices')}>
            <ArrowLeft className="w-5 h-5" />
          </Button>
          <div>
            <h1 className="text-2xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <FileText className="w-6 h-6" />
              {t('invoice') || 'Fattura'} #{fattura.invoice_number || fattura.id.slice(0, 8)}
            </h1>
            <p className="text-slate-600 dark:text-slate-400">
              {fattura.fornitore_name}
            </p>
          </div>
        </div>
        <Button variant="destructive" onClick={handleDelete}>
          <Trash2 className="w-4 h-4 mr-2" />
          {t('delete') || 'Elimina'}
        </Button>
      </div>

      {/* Invoice Info */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <Card>
          <CardContent className="p-4 text-center">
            <p className="text-sm text-slate-500">{t('supplier') || 'Fornitore'}</p>
            <p className="font-semibold text-lg">{fattura.fornitore_name}</p>
          </CardContent>
        </Card>
        
        <Card>
          <CardContent className="p-4 text-center">
            <p className="text-sm text-slate-500">{t('date') || 'Data'}</p>
            <p className="font-semibold text-lg flex items-center justify-center gap-2">
              <Calendar className="w-4 h-4" />
              {fattura.invoice_date ? new Date(fattura.invoice_date).toLocaleDateString() : '-'}
            </p>
          </CardContent>
        </Card>
        
        <Card>
          <CardContent className="p-4 text-center">
            <p className="text-sm text-slate-500">{t('items') || 'Articoli'}</p>
            <p className="font-semibold text-lg flex items-center justify-center gap-2">
              <Package className="w-4 h-4" />
              {fattura.items?.length || 0}
            </p>
          </CardContent>
        </Card>
        
        <Card className="bg-emerald-50 dark:bg-emerald-900/20 border-emerald-200">
          <CardContent className="p-4 text-center">
            <p className="text-sm text-emerald-600">{t('total_with_vat') || 'Totale con IVA'}</p>
            <p className="font-bold text-2xl text-emerald-700">
              {fattura.currency === 'EUR' ? '€' : 'L'}{(fattura.total_with_vat || fattura.subtotal || 0).toFixed(2)}
            </p>
            <p className="text-xs text-emerald-600">
              (IVA {fattura.vat_rate || 20}%: {fattura.currency === 'EUR' ? '€' : 'L'}{(fattura.vat_amount || 0).toFixed(2)})
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Items by Destination */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Cantieri */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Building2 className="w-5 h-5 text-blue-500" />
              {t('sent_to_sites') || 'Inviato ai Cantieri'}
            </CardTitle>
          </CardHeader>
          <CardContent>
            {Object.keys(groupedItems.cantieri).length === 0 ? (
              <p className="text-center py-4 text-slate-500">
                {t('no_items_to_sites') || 'Nessun articolo inviato ai cantieri'}
              </p>
            ) : (
              <ScrollArea className="h-[400px]">
                {Object.entries(groupedItems.cantieri).map(([destId, dest]) => (
                  <div key={destId} className="mb-4 p-3 bg-blue-50 dark:bg-blue-900/20 rounded-lg">
                    <div className="flex items-center justify-between mb-2">
                      <h4 className="font-semibold flex items-center gap-2">
                        <MapPin className="w-4 h-4 text-blue-500" />
                        {dest.name}
                      </h4>
                      <Badge className="bg-blue-500">€{dest.total.toFixed(2)}</Badge>
                    </div>
                    <div className="space-y-2">
                      {dest.items.map((item, idx) => (
                        <div key={idx} className="flex justify-between items-center text-sm bg-white dark:bg-slate-800 p-2 rounded">
                          <div>
                            {item.code && (
                              <span className="text-xs bg-slate-200 dark:bg-slate-700 px-1 rounded mr-2">
                                {item.code}
                              </span>
                            )}
                            <span>{item.description}</span>
                          </div>
                          <div className="text-right">
                            <span className="text-slate-500">{item.quantity} {item.unit}</span>
                            <span className="ml-2 font-medium">€{item.total?.toFixed(2)}</span>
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

        {/* Magazzini */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Warehouse className="w-5 h-5 text-purple-500" />
              {t('sent_to_warehouses') || 'Inviato ai Magazzini'}
            </CardTitle>
          </CardHeader>
          <CardContent>
            {Object.keys(groupedItems.magazzini).length === 0 ? (
              <p className="text-center py-4 text-slate-500">
                {t('no_items_to_warehouses') || 'Nessun articolo inviato ai magazzini'}
              </p>
            ) : (
              <ScrollArea className="h-[400px]">
                {Object.entries(groupedItems.magazzini).map(([destId, dest]) => (
                  <div key={destId} className="mb-4 p-3 bg-purple-50 dark:bg-purple-900/20 rounded-lg">
                    <div className="flex items-center justify-between mb-2">
                      <h4 className="font-semibold flex items-center gap-2">
                        <Warehouse className="w-4 h-4 text-purple-500" />
                        {dest.name}
                      </h4>
                      <Badge className="bg-purple-500">€{dest.total.toFixed(2)}</Badge>
                    </div>
                    <div className="space-y-2">
                      {dest.items.map((item, idx) => (
                        <div key={idx} className="flex justify-between items-center text-sm bg-white dark:bg-slate-800 p-2 rounded">
                          <div>
                            {item.code && (
                              <span className="text-xs bg-slate-200 dark:bg-slate-700 px-1 rounded mr-2">
                                {item.code}
                              </span>
                            )}
                            <span>{item.description}</span>
                          </div>
                          <div className="text-right">
                            <span className="text-slate-500">{item.quantity} {item.unit}</span>
                            <span className="ml-2 font-medium">€{item.total?.toFixed(2)}</span>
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

      {/* All Items Table */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Package className="w-5 h-5" />
            {t('all_items') || 'Tutti gli Articoli'}
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b bg-slate-50 dark:bg-slate-800">
                  <th className="text-left p-3">{t('code') || 'Codice'}</th>
                  <th className="text-left p-3">{t('description') || 'Descrizione'}</th>
                  <th className="text-right p-3">{t('quantity') || 'Qtà'}</th>
                  <th className="text-right p-3">{t('unit_price') || 'Prezzo'}</th>
                  <th className="text-right p-3">{t('total') || 'Totale'}</th>
                  <th className="text-left p-3">{t('destination') || 'Destinazione'}</th>
                </tr>
              </thead>
              <tbody>
                {fattura.items?.map((item, idx) => (
                  <tr key={idx} className="border-b hover:bg-slate-50 dark:hover:bg-slate-800">
                    <td className="p-3">
                      {item.code ? (
                        <Badge variant="outline">{item.code}</Badge>
                      ) : '-'}
                    </td>
                    <td className="p-3 font-medium">{item.description}</td>
                    <td className="p-3 text-right">{item.quantity} {item.unit}</td>
                    <td className="p-3 text-right">{fattura.currency === 'EUR' ? '€' : 'L'}{item.unit_price?.toFixed(2)}</td>
                    <td className="p-3 text-right font-semibold">{fattura.currency === 'EUR' ? '€' : 'L'}{item.total?.toFixed(2)}</td>
                    <td className="p-3">
                      <div className="flex items-center gap-2">
                        {item.destination_type === 'cantiere' ? (
                          <Building2 className="w-4 h-4 text-blue-500" />
                        ) : (
                          <Warehouse className="w-4 h-4 text-purple-500" />
                        )}
                        <span>{item.destination_name}</span>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="bg-slate-100 dark:bg-slate-800 font-semibold">
                  <td colSpan="4" className="p-3 text-right">{t('subtotal') || 'Imponibile'}:</td>
                  <td className="p-3 text-right">{fattura.currency === 'EUR' ? '€' : 'L'}{fattura.subtotal?.toFixed(2)}</td>
                  <td></td>
                </tr>
                <tr className="bg-slate-100 dark:bg-slate-800">
                  <td colSpan="4" className="p-3 text-right">{t('vat') || 'IVA'} ({fattura.vat_rate || 20}%):</td>
                  <td className="p-3 text-right">{fattura.currency === 'EUR' ? '€' : 'L'}{fattura.vat_amount?.toFixed(2)}</td>
                  <td></td>
                </tr>
                <tr className="bg-emerald-100 dark:bg-emerald-900/30 font-bold text-emerald-700 dark:text-emerald-300">
                  <td colSpan="4" className="p-3 text-right">{t('total_with_vat') || 'Totale con IVA'}:</td>
                  <td className="p-3 text-right">{fattura.currency === 'EUR' ? '€' : 'L'}{fattura.total_with_vat?.toFixed(2)}</td>
                  <td></td>
                </tr>
              </tfoot>
            </table>
          </div>
        </CardContent>
      </Card>

      {/* Notes */}
      {fattura.notes && (
        <Card>
          <CardHeader>
            <CardTitle>{t('notes') || 'Note'}</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-slate-600 dark:text-slate-400">{fattura.notes}</p>
          </CardContent>
        </Card>
      )}
    </div>
  );
};

export default PurchaseInvoiceDetailPage;
```

## ============================================================
## FILE 3: Modifiche a App.js (aggiungere route)
## ============================================================

```javascript
// Aggiungi import in alto:
import SupplierDetailPage from './pages/SupplierDetailPage';
import PurchaseInvoiceDetailPage from './pages/PurchaseInvoiceDetailPage';

// Aggiungi queste route dentro <Routes>:
<Route path="/suppliers/:id" element={
  <ProtectedRoute allowedRoles={['dirigente', 'finanze']}>
    <SupplierDetailPage />
  </ProtectedRoute>
} />

<Route path="/purchase-invoices/:id" element={
  <ProtectedRoute allowedRoles={['dirigente', 'finanze']}>
    <PurchaseInvoiceDetailPage />
  </ProtectedRoute>
} />
```

## ============================================================
## FILE 4: Modifiche a InvoicesPage.js (aggiungere opzione SAL)
## ============================================================

```javascript
// 1. Aggiungi "is_situazione: false" nel formData state (circa linea 51):
const [formData, setFormData] = useState({
  cantiere_id: '',
  client_name: '',
  // ... altri campi ...
  is_situazione: false, // SAL - Stato Avanzamento Lavori
  items: [{ description: '', quantity: 1, unit_price: 0, unit: 'pz' }]
});

// 2. Aggiungi "is_situazione: false" anche in resetForm()

// 3. Aggiungi questo blocco JSX nel form, dopo il campo "Tipo Fattura":
{/* Situazione (SAL) Option */}
<div className="flex items-center gap-3 p-4 bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 rounded-lg">
  <input
    type="checkbox"
    id="is_situazione"
    checked={formData.is_situazione}
    onChange={(e) => setFormData({...formData, is_situazione: e.target.checked})}
    className="w-5 h-5 rounded border-amber-300 text-amber-600 focus:ring-amber-500"
    data-testid="is-situazione-checkbox"
  />
  <div>
    <Label htmlFor="is_situazione" className="font-semibold text-amber-700 dark:text-amber-400 cursor-pointer">
      {t('situazione_sal') || 'Situazione (SAL)'}
    </Label>
    <p className="text-sm text-amber-600 dark:text-amber-500">
      {t('situazione_description') || 'Attiva per generare un numero progressivo separato per questo cantiere (es. SAL 1, SAL 2...)'}
    </p>
  </div>
</div>

// 4. Modifica la visualizzazione delle fatture per mostrare il badge SAL:
<h3 className="font-manrope font-bold text-slate-800 dark:text-white flex items-center gap-2">
  {fattura.number}
  {fattura.is_situazione && fattura.situazione_number && (
    <Badge className="bg-amber-500 text-white text-xs">
      SAL {fattura.situazione_number}
    </Badge>
  )}
</h3>
```

## ============================================================
## FILE 5: Backend - Eliminazione a cascata (server.py)
## ============================================================

```python
@api_router.delete("/fatture-acquisto/{fattura_id}")
async def delete_fattura_acquisto(fattura_id: str, user: dict = Depends(require_role("dirigente", "finanze"))):
    """Delete a purchase invoice and remove related materials from cantieri/magazzini"""
    # Get fattura first to know which items to delete
    fattura = await db.fatture_acquisto.find_one({"id": fattura_id}, {"_id": 0})
    if not fattura:
        raise HTTPException(status_code=404, detail="Fattura acquisto non trovata")
    
    # Delete related materials from cantieri
    await db.cantiere_materiali.delete_many({"fattura_acquisto_id": fattura_id})
    
    # Delete related stock from magazzini
    await db.stock.delete_many({"fattura_acquisto_id": fattura_id})
    
    # Delete the invoice
    await db.fatture_acquisto.delete_one({"id": fattura_id})
    
    return {"message": "Fattura acquisto eliminata e materiali rimossi"}
```

## ============================================================
## FILE 6: Traduzioni da aggiungere a LanguageContext.js
## ============================================================

```javascript
// Aggiungi queste traduzioni in ITALIANO:
sent_to_sites: "Inviato ai Cantieri",
sent_to_warehouses: "Inviato ai Magazzini",
no_items_to_sites: "Nessun articolo inviato ai cantieri",
no_items_to_warehouses: "Nessun articolo inviato ai magazzini",
all_items: "Tutti gli Articoli",
invoice: "Fattura",
confirm_delete_invoice: "Sei sicuro di voler eliminare questa fattura? I materiali verranno rimossi anche dai cantieri/magazzini.",
situazione_sal: "Situazione (SAL)",
situazione_description: "Attiva per generare un numero progressivo separato per questo cantiere (es. SAL 1, SAL 2...)",

// Aggiungi queste traduzioni in ALBANESE:
sent_to_sites: "Dërguar në Kantiere",
sent_to_warehouses: "Dërguar në Magazina",
no_items_to_sites: "Asnjë artikull i dërguar në kantiere",
no_items_to_warehouses: "Asnjë artikull i dërguar në magazina",
all_items: "Të gjithë Artikujt",
invoice: "Fatura",
confirm_delete_invoice: "Jeni të sigurt që dëshironi të fshini këtë faturë? Materialet do të hiqen edhe nga kantieret/magazinat.",
situazione_sal: "Situatë (SAL)",
situazione_description: "Aktivizo për të gjeneruar një numër progresiv të veçantë për këtë kantier (p.sh. SAL 1, SAL 2...)",

// Aggiungi queste traduzioni in INGLESE:
sent_to_sites: "Sent to Sites",
sent_to_warehouses: "Sent to Warehouses",
no_items_to_sites: "No items sent to sites",
no_items_to_warehouses: "No items sent to warehouses",
all_items: "All Items",
invoice: "Invoice",
confirm_delete_invoice: "Are you sure you want to delete this invoice? Materials will also be removed from sites/warehouses.",
situazione_sal: "Progress Statement (SAL)",
situazione_description: "Enable to generate a separate progressive number for this site (e.g., SAL 1, SAL 2...)",
```
