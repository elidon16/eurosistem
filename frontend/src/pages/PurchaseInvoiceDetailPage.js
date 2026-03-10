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
