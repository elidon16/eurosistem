import React, { useState, useEffect, useMemo } from 'react';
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
  CalendarDays, Plus, Building2, User, MapPin, Clock,
  Trash2, ChevronLeft, ChevronRight, Users, AlertCircle, Edit
} from 'lucide-react';
import { toast } from 'sonner';
import { format, addDays, startOfWeek, endOfWeek, parseISO } from 'date-fns';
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
  const [showEditDialog, setShowEditDialog] = useState(false);
  const [editingAssignment, setEditingAssignment] = useState(null);
  const [datePickerOpen, setDatePickerOpen] = useState(false);
  const [editDatePickerOpen, setEditDatePickerOpen] = useState(false);
  
  // Form state - supporto selezione multipla
  const [formCantiere, setFormCantiere] = useState('');
  const [formSelectedOperai, setFormSelectedOperai] = useState([]);
  const [formDate, setFormDate] = useState(new Date());
  const [formHoursWorked, setFormHoursWorked] = useState(8);
  const [formNotes, setFormNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  
  // Edit form state (single assignment)
  const [editCantiere, setEditCantiere] = useState('');
  const [editOperaio, setEditOperaio] = useState('');
  const [editDate, setEditDate] = useState(new Date());
  const [editHours, setEditHours] = useState(8);
  const [editNotes, setEditNotes] = useState('');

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
      const filtered = res.data.filter(a => {
        const date = new Date(a.date);
        return date >= weekStart && date <= weekEnd;
      });
      setAssegnazioni(filtered);
    } catch (err) {
      console.error('Error:', err);
    }
  };

  // Calcola operai già assegnati per la data selezionata nel form
  const assignedOperaiForDate = useMemo(() => {
    const dateStr = format(formDate, 'yyyy-MM-dd');
    return assegnazioni
      .filter(a => a.date === dateStr)
      .map(a => a.operaio_id);
  }, [assegnazioni, formDate]);

  // Filtra operai disponibili (non assegnati per la data selezionata)
  const availableOperai = useMemo(() => {
    return operai.filter(o => !assignedOperaiForDate.includes(o.id));
  }, [operai, assignedOperaiForDate]);

  // Toggle selezione operaio
  const toggleOperaioSelection = (operaioId) => {
    setFormSelectedOperai(prev => {
      if (prev.includes(operaioId)) {
        return prev.filter(id => id !== operaioId);
      } else {
        return [...prev, operaioId];
      }
    });
  };

  // Seleziona/deseleziona tutti
  const selectAllOperai = () => {
    if (formSelectedOperai.length === availableOperai.length) {
      setFormSelectedOperai([]);
    } else {
      setFormSelectedOperai(availableOperai.map(o => o.id));
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    
    if (!formCantiere) {
      toast.error(t('select_cantiere'));
      return;
    }
    
    if (formSelectedOperai.length === 0) {
      toast.error(t('select_at_least_one_worker'));
      return;
    }

    setSubmitting(true);
    const dateStr = format(formDate, 'yyyy-MM-dd');
    let successCount = 0;
    let errorCount = 0;

    // Crea assegnazioni per ogni operaio selezionato
    for (const operaioId of formSelectedOperai) {
      try {
        await axios.post(`${API}/assegnazioni`, {
          cantiere_id: formCantiere,
          operaio_id: operaioId,
          date: dateStr,
          hours_worked: formHoursWorked,
          notes: formNotes
        });
        successCount++;
      } catch (err) {
        console.error('Assignment error:', err);
        errorCount++;
      }
    }

    setSubmitting(false);

    if (successCount > 0) {
      toast.success(`${successCount} ${t('assignments_created')}`);
    }
    if (errorCount > 0) {
      toast.error(`${errorCount} ${t('assignments_failed')}`);
    }

    setShowNewDialog(false);
    resetForm();
    fetchAssegnazioni();
  };

  const resetForm = () => {
    setFormCantiere('');
    setFormSelectedOperai([]);
    setFormNotes('');
    setFormHoursWorked(8);
  };

  const deleteAssegnazione = async (id) => {
    if (!window.confirm(t('delete_assignment_confirm'))) return;
    try {
      await axios.delete(`${API}/assegnazioni/${id}`);
      toast.success(t('deleted_successfully'));
      fetchAssegnazioni();
    } catch (err) {
      toast.error(t('error'));
    }
  };

  // Open edit dialog
  const openEditDialog = (assignment) => {
    setEditingAssignment(assignment);
    setEditCantiere(assignment.cantiere_id);
    setEditOperaio(assignment.operaio_id);
    setEditDate(parseISO(assignment.date));
    setEditHours(assignment.hours_worked || 8);
    setEditNotes(assignment.notes || '');
    setShowEditDialog(true);
  };

  // Handle edit submit
  const handleEditSubmit = async (e) => {
    e.preventDefault();
    if (!editingAssignment) return;

    setSubmitting(true);
    try {
      await axios.put(`${API}/assegnazioni/${editingAssignment.id}`, {
        cantiere_id: editCantiere,
        operaio_id: editOperaio,
        date: format(editDate, 'yyyy-MM-dd'),
        hours_worked: editHours,
        notes: editNotes
      });
      toast.success(t('assignment_updated'));
      setShowEditDialog(false);
      setEditingAssignment(null);
      fetchAssegnazioni();
    } catch (err) {
      toast.error(err.response?.data?.detail || t('error'));
    } finally {
      setSubmitting(false);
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
            {t('week')}: {format(weekStart, 'd MMM', { locale: it })} - {format(addDays(weekStart, 6), 'd MMM yyyy', { locale: it })}
          </p>
        </div>
        
        <div className="flex items-center gap-3">
          <Button variant="outline" onClick={() => navigateWeek(-1)} data-testid="prev-week-btn">
            <ChevronLeft className="w-4 h-4" />
          </Button>
          <Button variant="outline" onClick={() => setSelectedDate(new Date())} data-testid="today-btn">
            {t('today')}
          </Button>
          <Button variant="outline" onClick={() => navigateWeek(1)} data-testid="next-week-btn">
            <ChevronRight className="w-4 h-4" />
          </Button>
          
          <Dialog open={showNewDialog} onOpenChange={(open) => {
            setShowNewDialog(open);
            if (!open) resetForm();
          }}>
            <DialogTrigger asChild>
              <Button className="bg-brand-blue hover:bg-brand-blue/90 font-barlow uppercase tracking-wide" data-testid="new-assignment-btn">
                <Plus className="w-4 h-4 mr-2" />
                {t('assign_workers')}
              </Button>
            </DialogTrigger>
            <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
              <DialogHeader>
                <DialogTitle className="font-barlow uppercase flex items-center gap-2">
                  <Users className="w-5 h-5 text-brand-blue" />
                  {t('assign_workers')}
                </DialogTitle>
              </DialogHeader>
              <form onSubmit={handleSubmit} className="space-y-6 pt-4">
                {/* Cantiere Selection */}
                <div>
                  <Label className="text-base font-semibold">{t('cantieri')} *</Label>
                  <Select value={formCantiere} onValueChange={setFormCantiere}>
                    <SelectTrigger data-testid="assignment-cantiere-select" className="mt-2">
                      <SelectValue placeholder={t('select_cantiere')} />
                    </SelectTrigger>
                    <SelectContent>
                      {cantieri.map((c) => (
                        <SelectItem key={c.id} value={c.id}>
                          <div className="flex items-center gap-2">
                            <Building2 className="w-4 h-4 text-brand-orange" />
                            {c.name}
                          </div>
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                {/* Date and Hours */}
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <Label className="text-base font-semibold">{t('date')} *</Label>
                    <Popover open={datePickerOpen} onOpenChange={setDatePickerOpen}>
                      <PopoverTrigger asChild>
                        <Button variant="outline" className="w-full justify-start text-left font-normal mt-2" data-testid="assignment-date-picker">
                          <CalendarDays className="mr-2 h-4 w-4 text-brand-blue" />
                          {format(formDate, 'd MMMM yyyy', { locale: it })}
                        </Button>
                      </PopoverTrigger>
                      <PopoverContent className="w-auto p-0" align="start">
                        <Calendar
                          mode="single"
                          selected={formDate}
                          onSelect={(date) => {
                            if (date) {
                              setFormDate(date);
                              setFormSelectedOperai([]);
                              setDatePickerOpen(false);
                            }
                          }}
                          defaultMonth={formDate}
                          initialFocus
                        />
                      </PopoverContent>
                    </Popover>
                  </div>
                  <div>
                    <Label className="text-base font-semibold">{t('hours_worked')} *</Label>
                    <div className="flex items-center gap-2 mt-2">
                      <Clock className="w-4 h-4 text-brand-blue" />
                      <Input
                        type="number"
                        min="1"
                        max="24"
                        step="0.5"
                        value={formHoursWorked}
                        onChange={(e) => setFormHoursWorked(parseFloat(e.target.value) || 8)}
                        className="w-24"
                        data-testid="assignment-hours-input"
                      />
                      <span className="text-slate-500">ore</span>
                    </div>
                  </div>
                </div>

                {/* Workers Selection */}
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <Label className="text-base font-semibold">{t('select_workers')} *</Label>
                    <Button 
                      type="button" 
                      variant="outline" 
                      size="sm"
                      onClick={selectAllOperai}
                      disabled={availableOperai.length === 0}
                    >
                      {formSelectedOperai.length === availableOperai.length && availableOperai.length > 0
                        ? t('deselect_all')
                        : t('select_all')
                      }
                    </Button>
                  </div>

                  {/* Info about unavailable workers */}
                  {assignedOperaiForDate.length > 0 && (
                    <div className="mb-3 p-3 bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 rounded-sm">
                      <div className="flex items-center gap-2 text-amber-700 dark:text-amber-400 text-sm">
                        <AlertCircle className="w-4 h-4" />
                        <span>{assignedOperaiForDate.length} {t('workers_already_assigned_this_day')}</span>
                      </div>
                    </div>
                  )}

                  {availableOperai.length > 0 ? (
                    <div className="grid grid-cols-2 gap-2 max-h-60 overflow-y-auto p-1">
                      {availableOperai.map((operaio) => {
                        const isSelected = formSelectedOperai.includes(operaio.id);
                        return (
                          <div
                            key={operaio.id}
                            onClick={() => toggleOperaioSelection(operaio.id)}
                            className={`p-3 rounded-sm border cursor-pointer transition-all ${
                              isSelected
                                ? 'bg-brand-blue/10 border-brand-blue'
                                : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 hover:border-brand-blue/50'
                            }`}
                            data-testid={`operaio-checkbox-${operaio.id}`}
                          >
                            <div className="flex items-center gap-3">
                              <div className={`w-5 h-5 rounded border-2 flex items-center justify-center ${
                                isSelected 
                                  ? 'bg-brand-blue border-brand-blue' 
                                  : 'border-slate-300 dark:border-slate-600'
                              }`}>
                                {isSelected && (
                                  <svg className="w-3 h-3 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" />
                                  </svg>
                                )}
                              </div>
                              <div>
                                <p className="font-medium text-sm">{operaio.full_name}</p>
                                <p className="text-xs text-slate-500">@{operaio.username}</p>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="p-8 text-center bg-slate-50 dark:bg-slate-800 rounded-sm">
                      <Users className="w-12 h-12 mx-auto text-slate-300 mb-2" />
                      <p className="text-slate-500">{t('no_workers_available')}</p>
                    </div>
                  )}

                  {formSelectedOperai.length > 0 && (
                    <p className="mt-2 text-sm text-brand-blue font-medium">
                      {formSelectedOperai.length} {t('workers_selected')}
                    </p>
                  )}
                </div>

                {/* Notes */}
                <div>
                  <Label>{t('notes')}</Label>
                  <Input
                    value={formNotes}
                    onChange={(e) => setFormNotes(e.target.value)}
                    placeholder={t('optional_notes')}
                    className="mt-2"
                    data-testid="assignment-notes-input"
                  />
                </div>

                {/* Actions */}
                <div className="flex justify-end gap-3 pt-4 border-t">
                  <Button type="button" variant="outline" onClick={() => setShowNewDialog(false)}>
                    {t('cancel')}
                  </Button>
                  <Button 
                    type="submit" 
                    className="bg-brand-blue hover:bg-brand-blue/90" 
                    disabled={submitting || formSelectedOperai.length === 0 || !formCantiere}
                    data-testid="submit-assignment-btn"
                  >
                    {submitting ? (
                      <div className="animate-spin w-4 h-4 border-2 border-white border-t-transparent rounded-full mr-2" />
                    ) : (
                      <Plus className="w-4 h-4 mr-2" />
                    )}
                    {t('create')} ({formSelectedOperai.length})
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
                      data-testid={`assignment-card-${a.id}`}
                    >
                      <div className="flex items-center gap-1 mb-1">
                        <User className="w-3 h-3 text-brand-blue" />
                        <span className="font-medium truncate">{a.operaio_name}</span>
                      </div>
                      <div className="flex items-center gap-1 text-slate-500">
                        <Building2 className="w-3 h-3" />
                        <span className="truncate">{a.cantiere_name}</span>
                      </div>
                      {a.hours_worked && (
                        <div className="flex items-center gap-1 text-slate-400 mt-1">
                          <Clock className="w-3 h-3" />
                          <span>{a.hours_worked}h</span>
                        </div>
                      )}
                      <div className="absolute top-1 right-1 opacity-0 group-hover:opacity-100 flex gap-1">
                        <Button
                          size="sm"
                          variant="ghost"
                          className="h-6 w-6 p-0"
                          onClick={() => openEditDialog(a)}
                          data-testid={`edit-assignment-${a.id}`}
                        >
                          <Edit className="w-3 h-3 text-brand-blue" />
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          className="h-6 w-6 p-0"
                          onClick={() => deleteAssegnazione(a.id)}
                          data-testid={`delete-assignment-${a.id}`}
                        >
                          <Trash2 className="w-3 h-3 text-red-500" />
                        </Button>
                      </div>
                    </div>
                  ))
                ) : (
                  <p className="text-xs text-center text-slate-400 py-4">
                    {t('no_assignments')}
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
            {t('weekly_summary')}
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-4">
            {cantieri.map((cantiere) => {
              const cantiereAssignments = assegnazioni.filter(a => a.cantiere_id === cantiere.id);
              const uniqueWorkers = [...new Set(cantiereAssignments.map(a => a.operaio_name))];
              const totalHours = cantiereAssignments.reduce((sum, a) => sum + (a.hours_worked || 0), 0);
              
              if (cantiereAssignments.length === 0) return null;
              
              return (
                <div key={cantiere.id} className="p-4 bg-slate-50 dark:bg-slate-800 rounded-sm">
                  <div className="flex items-center justify-between mb-2">
                    <div className="flex items-center gap-2">
                      <Building2 className="w-5 h-5 text-brand-blue" />
                      <span className="font-barlow font-bold uppercase">{cantiere.name}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge>{cantiereAssignments.length} {t('assignments').toLowerCase()}</Badge>
                      {totalHours > 0 && (
                        <Badge variant="secondary">
                          <Clock className="w-3 h-3 mr-1" />
                          {totalHours}h
                        </Badge>
                      )}
                    </div>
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
            {cantieri.every(c => assegnazioni.filter(a => a.cantiere_id === c.id).length === 0) && (
              <p className="text-center text-slate-500 py-4">{t('no_assignments_this_week')}</p>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Edit Assignment Dialog */}
      <Dialog open={showEditDialog} onOpenChange={(open) => {
        setShowEditDialog(open);
        if (!open) setEditingAssignment(null);
      }}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="font-barlow uppercase flex items-center gap-2">
              <Edit className="w-5 h-5 text-brand-blue" />
              {t('edit_assignment')}
            </DialogTitle>
          </DialogHeader>
          <form onSubmit={handleEditSubmit} className="space-y-4 pt-4">
            <div>
              <Label>{t('cantieri')} *</Label>
              <Select value={editCantiere} onValueChange={setEditCantiere}>
                <SelectTrigger>
                  <SelectValue placeholder={t('select_cantiere')} />
                </SelectTrigger>
                <SelectContent>
                  {cantieri.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      <div className="flex items-center gap-2">
                        <Building2 className="w-4 h-4 text-brand-orange" />
                        {c.name}
                      </div>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div>
              <Label>{t('worker')} *</Label>
              <Select value={editOperaio} onValueChange={setEditOperaio}>
                <SelectTrigger>
                  <SelectValue placeholder={t('select')} />
                </SelectTrigger>
                <SelectContent>
                  {operai.map((o) => (
                    <SelectItem key={o.id} value={o.id}>
                      <div className="flex items-center gap-2">
                        <User className="w-4 h-4 text-brand-blue" />
                        {o.full_name}
                      </div>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <Label>{t('date')} *</Label>
                <Popover open={editDatePickerOpen} onOpenChange={setEditDatePickerOpen}>
                  <PopoverTrigger asChild>
                    <Button variant="outline" className="w-full justify-start text-left font-normal mt-1">
                      <CalendarDays className="mr-2 h-4 w-4 text-brand-blue" />
                      {format(editDate, 'd MMMM yyyy', { locale: it })}
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-auto p-0" align="start">
                    <Calendar
                      mode="single"
                      selected={editDate}
                      onSelect={(date) => {
                        if (date) {
                          setEditDate(date);
                          setEditDatePickerOpen(false);
                        }
                      }}
                      defaultMonth={editDate}
                      initialFocus
                    />
                  </PopoverContent>
                </Popover>
              </div>
              <div>
                <Label>{t('hours_worked')} *</Label>
                <div className="flex items-center gap-2 mt-1">
                  <Clock className="w-4 h-4 text-brand-blue" />
                  <Input
                    type="number"
                    min="0.5"
                    max="24"
                    step="0.5"
                    value={editHours}
                    onChange={(e) => setEditHours(parseFloat(e.target.value) || 8)}
                    className="w-24"
                  />
                  <span className="text-slate-500 text-sm">ore</span>
                </div>
              </div>
            </div>

            <div>
              <Label>{t('notes')}</Label>
              <Input
                value={editNotes}
                onChange={(e) => setEditNotes(e.target.value)}
                placeholder={t('optional_notes')}
              />
            </div>

            <div className="flex justify-end gap-3 pt-4 border-t">
              <Button type="button" variant="outline" onClick={() => setShowEditDialog(false)}>
                {t('cancel')}
              </Button>
              <Button type="submit" className="bg-brand-blue hover:bg-brand-blue/90" disabled={submitting}>
                {submitting ? (
                  <div className="animate-spin w-4 h-4 border-2 border-white border-t-transparent rounded-full mr-2" />
                ) : null}
                {t('save')}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default AssignmentsPage;
