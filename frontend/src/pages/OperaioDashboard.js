import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { useAuth } from '../contexts/AuthContext';
import { useLanguage } from '../contexts/LanguageContext';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { Button } from '../components/ui/button';
import { Badge } from '../components/ui/badge';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import { Textarea } from '../components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../components/ui/select';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '../components/ui/dialog';
import { 
  MapPin, Clock, Calendar, MessageSquare, Bell, 
  Check, X, Send, Building2, AlertCircle
} from 'lucide-react';
import { toast } from 'sonner';
import CheckInComponent from '../components/CheckInComponent';

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;

const OperaioDashboard = () => {
  const { t } = useLanguage();
  const { user } = useAuth();
  const [assegnazioni, setAssegnazioni] = useState([]);
  const [miePresenze, setMiePresenze] = useState([]);
  const [notifiche, setNotifiche] = useState([]);
  const [cantieri, setCantieri] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showFeedbackDialog, setShowFeedbackDialog] = useState(false);
  const [showPresenzaDialog, setShowPresenzaDialog] = useState(false);
  
  // Form states
  const [feedbackCategory, setFeedbackCategory] = useState('');
  const [feedbackMessage, setFeedbackMessage] = useState('');
  const [feedbackCantiere, setFeedbackCantiere] = useState('');
  
  const [presenzaCantiere, setPresenzaCantiere] = useState('');
  const [presenzaDate, setPresenzaDate] = useState(new Date().toISOString().split('T')[0]);
  const [presenzaHours, setPresenzaHours] = useState('8');
  const [presenzaPresent, setPresenzaPresent] = useState(true);
  const [presenzaNotes, setPresenzaNotes] = useState('');

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    try {
      const [assegnazioniRes, presenzeRes, notificheRes, cantieriRes] = await Promise.all([
        axios.get(`${API}/assegnazioni`),
        axios.get(`${API}/operaio/mie-presenze`),
        axios.get(`${API}/notifiche`),
        axios.get(`${API}/cantieri`)
      ]);
      
      setAssegnazioni(assegnazioniRes.data);
      setMiePresenze(presenzeRes.data);
      setNotifiche(notificheRes.data.filter(n => !n.read));
      setCantieri(cantieriRes.data);
    } catch (err) {
      console.error('Error fetching data:', err);
    } finally {
      setLoading(false);
    }
  };

  const submitFeedback = async () => {
    if (!feedbackCategory || !feedbackMessage) {
      toast.error(t('fill_required_fields'));
      return;
    }
    
    try {
      await axios.post(`${API}/feedback`, {
        category: feedbackCategory,
        message: feedbackMessage,
        cantiere_id: feedbackCantiere || null
      });
      toast.success(t('feedback_sent_anonymous'));
      setShowFeedbackDialog(false);
      setFeedbackCategory('');
      setFeedbackMessage('');
      setFeedbackCantiere('');
    } catch (err) {
      toast.error(t('feedback_send_error'));
    }
  };

  const submitPresenza = async () => {
    if (!presenzaCantiere || !presenzaDate) {
      toast.error(t('select_cantiere_date'));
      return;
    }
    
    try {
      await axios.post(`${API}/operaio/presenza`, {
        cantiere_id: presenzaCantiere,
        date: presenzaDate,
        hours_worked: parseFloat(presenzaHours),
        was_present: presenzaPresent,
        notes: presenzaNotes
      });
      toast.success(t('presenza_registered'));
      setShowPresenzaDialog(false);
      fetchData();
    } catch (err) {
      toast.error(t('registration_error'));
    }
  };

  const markNotificaRead = async (id) => {
    try {
      await axios.put(`${API}/notifiche/${id}/read`);
      setNotifiche(notifiche.filter(n => n.id !== id));
    } catch (err) {
      console.error('Error marking notification as read:', err);
    }
  };

  const todayAssegnazione = assegnazioni.find(a => 
    a.date === new Date().toISOString().split('T')[0]
  );
  
  const tomorrowAssegnazione = assegnazioni.find(a => {
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    return a.date === tomorrow.toISOString().split('T')[0];
  });

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin w-8 h-8 border-4 border-brand-blue border-t-transparent rounded-full"></div>
      </div>
    );
  }

  return (
    <div className="space-y-4 pb-20" data-testid="operaio-dashboard">
      {/* Notifications Banner */}
      {notifiche.length > 0 && (
        <Card className="bg-brand-blue/10 border-2 border-brand-blue/30 rounded-sm">
          <CardContent className="p-4">
            <div className="flex items-center gap-3">
              <Bell className="w-5 h-5 text-brand-blue animate-pulse" />
              <div className="flex-1">
                <p className="font-manrope font-medium text-brand-blue">
                  {t('you_have')} {notifiche.length} {t('new_notifications')}
                </p>
              </div>
            </div>
            <div className="mt-3 space-y-2">
              {notifiche.slice(0, 3).map((n) => (
                <div key={n.id} className="flex items-center justify-between p-3 bg-white dark:bg-slate-900 rounded-sm">
                  <div>
                    <p className="font-manrope font-medium text-sm">{n.title}</p>
                    <p className="text-xs text-slate-500">{n.message}</p>
                  </div>
                  <Button size="sm" variant="ghost" onClick={() => markNotificaRead(n.id)}>
                    <Check className="w-4 h-4" />
                  </Button>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {/* GPS Check-In */}
      <div className="mb-6">
        <h2 className="font-barlow text-lg font-bold text-slate-800 dark:text-white uppercase tracking-tight mb-4 flex items-center gap-2">
          <MapPin className="w-5 h-5 text-brand-blue" />
          Check-In Cantiere
        </h2>
        <CheckInComponent user={user} />
      </div>

      {/* Today's Assignment */}
      <Card className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-sm">
        <CardHeader className="pb-2">
          <CardTitle className="font-barlow text-lg font-bold text-slate-800 dark:text-white uppercase tracking-tight flex items-center gap-2">
            <Calendar className="w-5 h-5 text-brand-blue" />
            {t('today_date')} - {new Date().toLocaleDateString('sq-AL', { weekday: 'long', day: 'numeric', month: 'long' })}
          </CardTitle>
        </CardHeader>
        <CardContent>
          {todayAssegnazione ? (
            <div className="p-4 bg-emerald-500/10 border border-emerald-500/30 rounded-sm">
              <div className="flex items-center gap-3 mb-3">
                <Building2 className="w-6 h-6 text-emerald-600" />
                <div>
                  <p className="font-barlow font-bold text-lg text-emerald-700 dark:text-emerald-400 uppercase">
                    {todayAssegnazione.cantiere_name}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 text-slate-600 dark:text-slate-400">
                <MapPin className="w-4 h-4" />
                <span className="text-sm">{todayAssegnazione.cantiere_address}</span>
              </div>
              {todayAssegnazione.notes && (
                <p className="mt-3 text-sm text-slate-500 bg-white dark:bg-slate-800 p-2 rounded">
                  {todayAssegnazione.notes}
                </p>
              )}
            </div>
          ) : (
            <div className="p-6 text-center">
              <AlertCircle className="w-12 h-12 mx-auto text-slate-300 mb-2" />
              <p className="text-slate-500">{t('no_assignment_today')}</p>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Tomorrow's Assignment */}
      {tomorrowAssegnazione && (
        <Card className="bg-amber-500/5 border-2 border-amber-500/30 rounded-sm">
          <CardHeader className="pb-2">
            <CardTitle className="font-barlow text-lg font-bold text-amber-600 uppercase tracking-tight flex items-center gap-2">
              <Bell className="w-5 h-5" />
              {t('tomorrow_assignment')}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-center gap-3">
              <Building2 className="w-5 h-5 text-amber-600" />
              <div>
                <p className="font-manrope font-medium">{tomorrowAssegnazione.cantiere_name}</p>
                <p className="text-sm text-slate-500">{tomorrowAssegnazione.cantiere_address}</p>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Recent Hours */}
      <Card className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-sm">
        <CardHeader className="pb-2">
          <CardTitle className="font-barlow text-lg font-bold text-slate-800 dark:text-white uppercase tracking-tight flex items-center gap-2">
            <Clock className="w-5 h-5 text-brand-blue" />
            {t('my_hours')}
          </CardTitle>
        </CardHeader>
        <CardContent>
          {miePresenze.length > 0 ? (
            <div className="space-y-2">
              {miePresenze.slice(0, 5).map((p) => (
                <div key={p.id} className="flex items-center justify-between p-3 bg-slate-50 dark:bg-slate-800 rounded-sm">
                  <div>
                    <p className="font-manrope font-medium text-sm">{p.cantiere_name}</p>
                    <p className="text-xs text-slate-500">{new Date(p.date).toLocaleDateString()}</p>
                  </div>
                  <div className="text-right">
                    <Badge variant={p.confirmed ? 'default' : 'secondary'} className="mb-1">
                      {p.hours_worked}h
                    </Badge>
                    <p className="text-xs text-slate-400">
                      {p.confirmed ? t('confirmed') : t('not_confirmed')}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-center text-slate-500 py-4">{t('no_presenze_registered')}</p>
          )}
        </CardContent>
      </Card>

      {/* Bottom Fixed Actions */}
      <div className="fixed bottom-0 left-0 right-0 bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-700 p-4 z-40">
        <div className="flex gap-3 max-w-lg mx-auto">
          <Dialog open={showPresenzaDialog} onOpenChange={setShowPresenzaDialog}>
            <DialogTrigger asChild>
              <Button 
                className="flex-1 bg-brand-blue hover:bg-brand-blue/90 font-barlow uppercase tracking-wide"
                data-testid="register-hours-btn"
              >
                <Clock className="w-4 h-4 mr-2" />
                {t('register_hours')}
              </Button>
            </DialogTrigger>
            <DialogContent className="max-w-md max-h-[90vh] overflow-y-auto">
              <DialogHeader>
                <DialogTitle className="font-barlow uppercase">{t('register_hours')}</DialogTitle>
              </DialogHeader>
              <div className="space-y-4 pt-4">
                <div>
                  <Label>{t('cantieri')}</Label>
                  <Select value={presenzaCantiere} onValueChange={setPresenzaCantiere}>
                    <SelectTrigger data-testid="presenza-cantiere-select">
                      <SelectValue placeholder={t('select_cantiere')} />
                    </SelectTrigger>
                    <SelectContent>
                      {cantieri.map((c) => (
                        <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label>{t('date')}</Label>
                  <Input 
                    type="date" 
                    value={presenzaDate}
                    onChange={(e) => setPresenzaDate(e.target.value)}
                    data-testid="presenza-date-input"
                  />
                </div>
                <div className="flex gap-4">
                  <Button
                    type="button"
                    variant={presenzaPresent ? 'default' : 'outline'}
                    className={`flex-1 ${presenzaPresent ? 'bg-emerald-500 hover:bg-emerald-600' : ''}`}
                    onClick={() => setPresenzaPresent(true)}
                  >
                    <Check className="w-4 h-4 mr-2" />
                    {t('was_present')}
                  </Button>
                  <Button
                    type="button"
                    variant={!presenzaPresent ? 'destructive' : 'outline'}
                    className="flex-1"
                    onClick={() => setPresenzaPresent(false)}
                  >
                    <X className="w-4 h-4 mr-2" />
                    {t('was_absent')}
                  </Button>
                </div>
                {presenzaPresent && (
                  <div>
                    <Label>{t('hours_worked')}</Label>
                    <Input 
                      type="number" 
                      min="0" 
                      max="24" 
                      step="0.5"
                      value={presenzaHours}
                      onChange={(e) => setPresenzaHours(e.target.value)}
                      data-testid="presenza-hours-input"
                    />
                  </div>
                )}
                <div>
                  <Label>{t('notes')}</Label>
                  <Textarea 
                    value={presenzaNotes}
                    onChange={(e) => setPresenzaNotes(e.target.value)}
                    placeholder={t('optional_notes')}
                  />
                </div>
                <Button 
                  onClick={submitPresenza} 
                  className="w-full bg-brand-blue hover:bg-brand-blue/90"
                  data-testid="submit-presenza-btn"
                >
                  {t('save')}
                </Button>
              </div>
            </DialogContent>
          </Dialog>

          <Dialog open={showFeedbackDialog} onOpenChange={setShowFeedbackDialog}>
            <DialogTrigger asChild>
              <Button 
                variant="outline" 
                className="flex-1 border-purple-500 text-purple-500 hover:bg-purple-500/10 font-barlow uppercase tracking-wide"
                data-testid="feedback-btn"
              >
                <MessageSquare className="w-4 h-4 mr-2" />
                Feedback
              </Button>
            </DialogTrigger>
            <DialogContent className="max-w-md max-h-[90vh] overflow-y-auto">
              <DialogHeader>
                <DialogTitle className="font-barlow uppercase">{t('anonymous_feedback')}</DialogTitle>
              </DialogHeader>
              <div className="space-y-4 pt-4">
                <div>
                  <Label>{t('category')}</Label>
                  <Select value={feedbackCategory} onValueChange={setFeedbackCategory}>
                    <SelectTrigger data-testid="feedback-category-select">
                      <SelectValue placeholder={t('select_category')} />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="work_issues">{t('work_issues')}</SelectItem>
                      <SelectItem value="colleague_issues">{t('colleague_issues')}</SelectItem>
                      <SelectItem value="client_issues">{t('client_issues')}</SelectItem>
                      <SelectItem value="site_issues">{t('site_issues')}</SelectItem>
                      <SelectItem value="suggestions">{t('suggestions')}</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label>{t('cantieri')} ({t('optional_label')})</Label>
                  <Select value={feedbackCantiere} onValueChange={setFeedbackCantiere}>
                    <SelectTrigger>
                      <SelectValue placeholder={t('select_cantiere')} />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="">{t('none_option')}</SelectItem>
                      {cantieri.map((c) => (
                        <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label>{t('message')}</Label>
                  <Textarea 
                    value={feedbackMessage}
                    onChange={(e) => setFeedbackMessage(e.target.value)}
                    placeholder={t('write_feedback_ph')}
                    rows={4}
                    data-testid="feedback-message-input"
                  />
                </div>
                <p className="text-xs text-slate-500 flex items-center gap-1">
                  <AlertCircle className="w-3 h-3" />
                  {t('feedback_anonymous_note')}
                </p>
                <Button 
                  onClick={submitFeedback} 
                  className="w-full bg-purple-500 hover:bg-purple-600"
                  data-testid="submit-feedback-btn"
                >
                  <Send className="w-4 h-4 mr-2" />
                  {t('send')}
                </Button>
              </div>
            </DialogContent>
          </Dialog>
        </div>
      </div>
    </div>
  );
};

export default OperaioDashboard;
