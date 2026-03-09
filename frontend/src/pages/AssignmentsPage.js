import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { useLanguage } from '../contexts/LanguageContext';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../components/ui/select';
import { Badge } from '../components/ui/badge';
import { Calendar } from '../components/ui/calendar';
import { Popover, PopoverContent, PopoverTrigger } from '../components/ui/popover';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '../components/ui/dialog';
import { 
  CalendarDays, Plus, Building2, User, MapPin, 
  Trash2, ChevronLeft, ChevronRight
} from 'lucide-react';
import { toast } from 'sonner';
import { format, addDays, startOfWeek, endOfWeek } from 'date-fns';
import { it } from 'date-fns/locale';

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;

const AssignmentsPage = () => {
  const { t } = useLanguage();
  const [assegnazioni, setAssegnazioni] = useState([]);
  const [cantieri, setCantieri] = useState([]);
  const [operai, setOperai] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedDate, setSelectedDate] = useState(new Date());
  const [showNewDialog, setShowNewDialog] = useState(false);
  
  // Form state
  const [formCantiere, setFormCantiere] = useState('');
  const [formOperaio, setFormOperaio] = useState('');
  const [formDate, setFormDate] = useState(new Date());
  const [formNotes, setFormNotes] = useState('');

  useEffect(() => {
    fetchData();
  }, []);

  useEffect(() => {
    fetchAssegnazioni();
  }, [selectedDate]);

  const fetchData = async () => {
    try {
      const [cantieriRes, operaiRes] = await Promise.all([
        axios.get(`${API}/cantieri?status=attivo`),
        axios.get(`${API}/users?role=operaio`)
      ]);
      setCantieri(cantieriRes.data);
      setOperai(operaiRes.data);
    } catch (err) {
      console.error('Error:', err);
    } finally {
      setLoading(false);
    }
  };

  const fetchAssegnazioni = async () => {
    try {
      const weekStart = startOfWeek(selectedDate, { weekStartsOn: 1 });
      const weekEnd = endOfWeek(selectedDate, { weekStartsOn: 1 });
      
      const res = await axios.get(`${API}/assegnazioni`);
      // Filter for current week
      const filtered = res.data.filter(a => {
        const date = new Date(a.date);
        return date >= weekStart && date <= weekEnd;
      });
      setAssegnazioni(filtered);
    } catch (err) {
      console.error('Error:', err);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      await axios.post(`${API}/assegnazioni`, {
        cantiere_id: formCantiere,
        operaio_id: formOperaio,
        date: format(formDate, 'yyyy-MM-dd'),
        notes: formNotes
      });
      toast.success(t('saved_successfully'));
      setShowNewDialog(false);
      setFormCantiere('');
      setFormOperaio('');
      setFormNotes('');
      fetchAssegnazioni();
    } catch (err) {
      toast.error(err.response?.data?.detail || t('error'));
    }
  };

  const deleteAssegnazione = async (id) => {
    if (!window.confirm('Sei sicuro di voler eliminare questa assegnazione?')) return;
    try {
      await axios.delete(`${API}/assegnazioni/${id}`);
      toast.success(t('deleted_successfully'));
      fetchAssegnazioni();
    } catch (err) {
      toast.error(t('error'));
    }
  };

  const navigateWeek = (direction) => {
    setSelectedDate(addDays(selectedDate, direction * 7));
  };

  // Get week days
  const weekStart = startOfWeek(selectedDate, { weekStartsOn: 1 });
  const weekDays = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));

  // Group assignments by date
  const getAssignmentsForDate = (date) => {
    const dateStr = format(date, 'yyyy-MM-dd');
    return assegnazioni.filter(a => a.date === dateStr);
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin w-8 h-8 border-4 border-brand-blue border-t-transparent rounded-full"></div>
      </div>
    );
  }

  return (
    <div className="space-y-6" data-testid="assignments-page">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="font-barlow text-2xl font-bold text-slate-800 dark:text-white uppercase tracking-tight">
            {t('daily_assignments')}
          </h1>
          <p className="font-manrope text-slate-500">
            Settimana: {format(weekStart, 'd MMM', { locale: it })} - {format(addDays(weekStart, 6), 'd MMM yyyy', { locale: it })}
          </p>
        </div>
        
        <div className="flex items-center gap-3">
          <Button variant="outline" onClick={() => navigateWeek(-1)}>
            <ChevronLeft className="w-4 h-4" />
          </Button>
          <Button variant="outline" onClick={() => setSelectedDate(new Date())}>
            Oggi
          </Button>
          <Button variant="outline" onClick={() => navigateWeek(1)}>
            <ChevronRight className="w-4 h-4" />
          </Button>
          
          <Dialog open={showNewDialog} onOpenChange={setShowNewDialog}>
            <DialogTrigger asChild>
              <Button className="bg-brand-blue hover:bg-brand-blue/90 font-barlow uppercase tracking-wide" data-testid="new-assignment-btn">
                <Plus className="w-4 h-4 mr-2" />
                {t('assign_worker')}
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle className="font-barlow uppercase">{t('assign_worker')}</DialogTitle>
              </DialogHeader>
              <form onSubmit={handleSubmit} className="space-y-4 pt-4">
                <div>
                  <Label>{t('cantieri')} *</Label>
                  <Select value={formCantiere} onValueChange={setFormCantiere}>
                    <SelectTrigger data-testid="assignment-cantiere-select">
                      <SelectValue placeholder="Seleziona cantiere" />
                    </SelectTrigger>
                    <SelectContent>
                      {cantieri.map((c) => (
                        <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label>{t('worker')} *</Label>
                  <Select value={formOperaio} onValueChange={setFormOperaio}>
                    <SelectTrigger data-testid="assignment-operaio-select">
                      <SelectValue placeholder="Seleziona operaio" />
                    </SelectTrigger>
                    <SelectContent>
                      {operai.map((o) => (
                        <SelectItem key={o.id} value={o.id}>{o.full_name}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label>{t('date')} *</Label>
                  <Popover>
                    <PopoverTrigger asChild>
                      <Button variant="outline" className="w-full justify-start text-left font-normal">
                        <CalendarDays className="mr-2 h-4 w-4" />
                        {format(formDate, 'PPP', { locale: it })}
                      </Button>
                    </PopoverTrigger>
                    <PopoverContent className="w-auto p-0">
                      <Calendar
                        mode="single"
                        selected={formDate}
                        onSelect={(date) => date && setFormDate(date)}
                        initialFocus
                      />
                    </PopoverContent>
                  </Popover>
                </div>
                <div>
                  <Label>{t('notes')}</Label>
                  <Input
                    value={formNotes}
                    onChange={(e) => setFormNotes(e.target.value)}
                    placeholder="Note opzionali..."
                  />
                </div>
                <div className="flex justify-end gap-3 pt-4">
                  <Button type="button" variant="outline" onClick={() => setShowNewDialog(false)}>
                    {t('cancel')}
                  </Button>
                  <Button type="submit" className="bg-brand-blue hover:bg-brand-blue/90" data-testid="submit-assignment-btn">
                    {t('create')}
                  </Button>
                </div>
              </form>
            </DialogContent>
          </Dialog>
        </div>
      </div>

      {/* Week Calendar View */}
      <div className="grid grid-cols-7 gap-2">
        {weekDays.map((day) => {
          const isToday = format(day, 'yyyy-MM-dd') === format(new Date(), 'yyyy-MM-dd');
          const dayAssignments = getAssignmentsForDate(day);
          
          return (
            <Card 
              key={day.toISOString()} 
              className={`bg-white dark:bg-slate-900 border rounded-sm min-h-[200px] ${
                isToday ? 'border-brand-blue border-2' : 'border-slate-200 dark:border-slate-800'
              }`}
            >
              <CardHeader className={`pb-2 ${isToday ? 'bg-brand-blue/10' : ''}`}>
                <CardTitle className="text-center">
                  <p className="text-xs text-slate-500 uppercase">
                    {format(day, 'EEE', { locale: it })}
                  </p>
                  <p className={`font-barlow text-2xl ${isToday ? 'text-brand-blue' : ''}`}>
                    {format(day, 'd')}
                  </p>
                </CardTitle>
              </CardHeader>
              <CardContent className="p-2 space-y-2">
                {dayAssignments.length > 0 ? (
                  dayAssignments.map((a) => (
                    <div 
                      key={a.id} 
                      className="p-2 bg-slate-50 dark:bg-slate-800 rounded-sm text-xs group relative"
                    >
                      <div className="flex items-center gap-1 mb-1">
                        <User className="w-3 h-3 text-brand-blue" />
                        <span className="font-medium truncate">{a.operaio_name}</span>
                      </div>
                      <div className="flex items-center gap-1 text-slate-500">
                        <Building2 className="w-3 h-3" />
                        <span className="truncate">{a.cantiere_name}</span>
                      </div>
                      <Button
                        size="sm"
                        variant="ghost"
                        className="absolute top-1 right-1 opacity-0 group-hover:opacity-100 h-6 w-6 p-0"
                        onClick={() => deleteAssegnazione(a.id)}
                      >
                        <Trash2 className="w-3 h-3 text-red-500" />
                      </Button>
                    </div>
                  ))
                ) : (
                  <p className="text-xs text-center text-slate-400 py-4">
                    Nessuna assegnazione
                  </p>
                )}
              </CardContent>
            </Card>
          );
        })}
      </div>

      {/* Summary by Cantiere */}
      <Card className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-sm">
        <CardHeader>
          <CardTitle className="font-barlow text-lg uppercase tracking-tight">
            Riepilogo Settimanale per Cantiere
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-4">
            {cantieri.map((cantiere) => {
              const cantiereAssignments = assegnazioni.filter(a => a.cantiere_id === cantiere.id);
              const uniqueWorkers = [...new Set(cantiereAssignments.map(a => a.operaio_name))];
              
              if (cantiereAssignments.length === 0) return null;
              
              return (
                <div key={cantiere.id} className="p-4 bg-slate-50 dark:bg-slate-800 rounded-sm">
                  <div className="flex items-center justify-between mb-2">
                    <div className="flex items-center gap-2">
                      <Building2 className="w-5 h-5 text-brand-blue" />
                      <span className="font-barlow font-bold uppercase">{cantiere.name}</span>
                    </div>
                    <Badge>{cantiereAssignments.length} assegnazioni</Badge>
                  </div>
                  <div className="flex items-center gap-1 text-sm text-slate-500 mb-2">
                    <MapPin className="w-4 h-4" />
                    {cantiere.address}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {uniqueWorkers.map((worker) => (
                      <Badge key={worker} variant="secondary" className="text-xs">
                        <User className="w-3 h-3 mr-1" />
                        {worker}
                      </Badge>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </CardContent>
      </Card>
    </div>
  );
};

export default AssignmentsPage;
