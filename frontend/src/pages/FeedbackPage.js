import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { useLanguage } from '../contexts/LanguageContext';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { Badge } from '../components/ui/badge';
import { MessageSquare, Calendar, Building2, User } from 'lucide-react';

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;

const FeedbackPage = () => {
  const { t } = useLanguage();
  const [feedbacks, setFeedbacks] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchFeedbacks();
  }, []);

  const fetchFeedbacks = async () => {
    try {
      const res = await axios.get(`${API}/feedback`);
      setFeedbacks(res.data);
    } catch (err) {
      console.error('Error:', err);
    } finally {
      setLoading(false);
    }
  };

  const getCategoryColor = (category) => {
    switch (category) {
      case 'work_issues': return 'bg-amber-500/10 text-amber-500 border-amber-500/30';
      case 'colleague_issues': return 'bg-red-500/10 text-red-500 border-red-500/30';
      case 'client_issues': return 'bg-purple-500/10 text-purple-500 border-purple-500/30';
      case 'site_issues': return 'bg-blue-500/10 text-blue-500 border-blue-500/30';
      case 'suggestions': return 'bg-emerald-500/10 text-emerald-500 border-emerald-500/30';
      default: return 'bg-slate-500/10 text-slate-500 border-slate-500/30';
    }
  };

  const getCategoryLabel = (category) => {
    switch (category) {
      case 'work_issues': return t('work_issues');
      case 'colleague_issues': return t('colleague_issues');
      case 'client_issues': return t('client_issues');
      case 'site_issues': return t('site_issues');
      case 'suggestions': return t('suggestions');
      default: return category;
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
    <div className="space-y-6" data-testid="feedback-page">
      {/* Header */}
      <div>
        <h1 className="font-barlow text-2xl font-bold text-slate-800 dark:text-white uppercase tracking-tight">
          {t('feedback')}
        </h1>
        <p className="font-manrope text-slate-500">{feedbacks.length} përshtypje anonime të marra</p>
      </div>

      {/* Info Card */}
      <Card className="bg-purple-500/5 border-2 border-purple-500/30 rounded-sm">
        <CardContent className="p-4">
          <div className="flex items-center gap-3">
            <User className="w-5 h-5 text-purple-500" />
            <p className="font-manrope text-purple-600 dark:text-purple-400">
              Të gjitha përshtypjet janë anonime. Nuk është e mundur të identifikohet kush i ka dërguar.
            </p>
          </div>
        </CardContent>
      </Card>

      {/* Feedbacks List */}
      <div className="space-y-4">
        {feedbacks.length > 0 ? (
          feedbacks.map((feedback) => (
            <Card key={feedback.id} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-sm">
              <CardContent className="p-6">
                <div className="flex items-start justify-between mb-4">
                  <Badge className={getCategoryColor(feedback.category)}>
                    {getCategoryLabel(feedback.category)}
                  </Badge>
                  <div className="flex items-center gap-2 text-sm text-slate-500">
                    <Calendar className="w-4 h-4" />
                    {new Date(feedback.created_at).toLocaleDateString('sq-AL', {
                      day: 'numeric',
                      month: 'long',
                      year: 'numeric',
                      hour: '2-digit',
                      minute: '2-digit'
                    })}
                  </div>
                </div>
                
                <p className="font-manrope text-slate-700 dark:text-slate-300 leading-relaxed">
                  {feedback.message}
                </p>
                
                {feedback.cantiere_name && (
                  <div className="mt-4 pt-4 border-t border-slate-200 dark:border-slate-700">
                    <div className="flex items-center gap-2 text-sm text-slate-500">
                      <Building2 className="w-4 h-4" />
                      <span>Relativo al cantiere: <strong>{feedback.cantiere_name}</strong></span>
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          ))
        ) : (
          <Card className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-sm">
            <CardContent className="p-12 text-center">
              <MessageSquare className="w-16 h-16 mx-auto text-slate-300 dark:text-slate-600 mb-4" />
              <p className="text-slate-500">Asnjë përshtypje e marrë</p>
              <p className="text-sm text-slate-400 mt-2">Përshtypjet anonime të punëtorëve do të shfaqen këtu</p>
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
};

export default FeedbackPage;
