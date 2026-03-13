import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../components/ui/select';
import { RefreshCw, TrendingUp, TrendingDown, ArrowRightLeft, Calendar, Info } from 'lucide-react';
import { toast } from 'sonner';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, ReferenceLine } from 'recharts';
import { useTheme } from '../contexts/ThemeContext';

const API = process.env.REACT_APP_BACKEND_URL + '/api';

const ExchangeRatePage = () => {
  const { theme } = useTheme();
  const [currentRate, setCurrentRate] = useState(null);
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  
  // Calculator state
  const [amount, setAmount] = useState('100');
  const [fromCurrency, setFromCurrency] = useState('EUR');
  const [convertedAmount, setConvertedAmount] = useState(null);

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    setLoading(true);
    try {
      const [rateRes, historyRes] = await Promise.all([
        axios.get(`${API}/exchange-rate/current`),
        axios.get(`${API}/exchange-rate/history?days=30`)
      ]);
      setCurrentRate(rateRes.data);
      setHistory(historyRes.data.rates || []);
    } catch (err) {
      toast.error('Gabim në ngarkimin e kursit');
    } finally {
      setLoading(false);
    }
  };

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      const token = localStorage.getItem('token');
      const res = await axios.post(`${API}/exchange-rate/refresh`, {}, {
        headers: { Authorization: `Bearer ${token}` }
      });
      setCurrentRate({
        rate: res.data.rate,
        date: res.data.date,
        base: 'EUR',
        target: 'ALL',
        source: 'api'
      });
      toast.success('Kursi u përditësua me sukses');
      fetchData();
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Gabim në përditësimin e kursit');
    } finally {
      setRefreshing(false);
    }
  };

  const handleConvert = async () => {
    if (!amount || isNaN(parseFloat(amount))) {
      toast.error('Fut një shumë të vlefshme');
      return;
    }
    
    try {
      const res = await axios.post(`${API}/exchange-rate/convert`, null, {
        params: {
          amount: parseFloat(amount),
          from_currency: fromCurrency,
          to_currency: fromCurrency === 'EUR' ? 'ALL' : 'EUR'
        }
      });
      setConvertedAmount(res.data);
    } catch (err) {
      toast.error('Gabim në konvertim');
    }
  };

  const switchCurrencies = () => {
    setFromCurrency(fromCurrency === 'EUR' ? 'ALL' : 'EUR');
    setConvertedAmount(null);
  };

  // Calculate trend
  const getTrend = () => {
    if (history.length < 2) return { direction: 'stable', change: 0 };
    const latest = history[history.length - 1]?.rate || 0;
    const previous = history[history.length - 2]?.rate || latest;
    const change = ((latest - previous) / previous) * 100;
    return {
      direction: change > 0 ? 'up' : change < 0 ? 'down' : 'stable',
      change: Math.abs(change).toFixed(2)
    };
  };

  const trend = getTrend();

  // Calculate min/max for chart
  const rateValues = history.map(h => h.rate);
  const minRate = Math.min(...rateValues) * 0.995;
  const maxRate = Math.max(...rateValues) * 1.005;
  const avgRate = rateValues.reduce((a, b) => a + b, 0) / rateValues.length;

  return (
    <div className="p-4 md:p-6 space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <h1 className="font-barlow text-2xl md:text-3xl font-bold uppercase tracking-tight text-slate-800 dark:text-white">
            Kursi i Këmbimit
          </h1>
          <p className="text-slate-500 text-sm mt-1">EUR / ALL - Tregjet ndërkombëtare</p>
        </div>
        <Button 
          onClick={handleRefresh} 
          disabled={refreshing}
          className="bg-brand-orange hover:bg-brand-orange/90"
        >
          <RefreshCw className={`w-4 h-4 mr-2 ${refreshing ? 'animate-spin' : ''}`} />
          Përditëso Kursin
        </Button>
      </div>

      {/* Current Rate Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card className="bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 md:col-span-2">
          <CardContent className="p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-slate-500 uppercase mb-1">Kursi i Sotëm</p>
                <div className="flex items-baseline gap-2">
                  <span className="font-barlow text-4xl md:text-5xl font-bold text-brand-orange">
                    {currentRate?.rate?.toFixed(3) || '---'}
                  </span>
                  <span className="text-slate-500 text-lg">LEK/EUR</span>
                </div>
                <p className="text-xs text-slate-400 mt-2 flex items-center gap-1">
                  <Calendar className="w-3 h-3" />
                  {currentRate?.date || '---'}
                  {currentRate?.source && (
                    <span className="ml-2 px-1.5 py-0.5 bg-blue-100 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400 rounded text-[10px]">
                      {currentRate.source === 'api' ? 'Live' : currentRate.source === 'cached' ? 'Cached' : 'Fallback'}
                    </span>
                  )}
                </p>
              </div>
              <div className={`flex flex-col items-center ${
                trend.direction === 'up' ? 'text-red-500' : trend.direction === 'down' ? 'text-green-500' : 'text-slate-400'
              }`}>
                {trend.direction === 'up' ? (
                  <TrendingUp className="w-8 h-8" />
                ) : trend.direction === 'down' ? (
                  <TrendingDown className="w-8 h-8" />
                ) : (
                  <ArrowRightLeft className="w-8 h-8" />
                )}
                <span className="text-sm font-mono mt-1">
                  {trend.direction !== 'stable' && (trend.direction === 'up' ? '+' : '-')}
                  {trend.change}%
                </span>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800">
          <CardContent className="p-6">
            <p className="text-xs text-slate-500 uppercase mb-2">Info</p>
            <div className="space-y-2 text-sm">
              <div className="flex justify-between">
                <span className="text-slate-500">1 EUR =</span>
                <span className="font-mono">{currentRate?.rate?.toFixed(2)} LEK</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">1 LEK =</span>
                <span className="font-mono">{currentRate?.rate ? (1/currentRate.rate).toFixed(6) : '---'} EUR</span>
              </div>
              <div className="flex justify-between pt-2 border-t border-slate-100 dark:border-slate-800">
                <span className="text-slate-500">100 EUR =</span>
                <span className="font-mono font-semibold">{currentRate?.rate ? (currentRate.rate * 100).toFixed(0) : '---'} LEK</span>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Chart */}
      <Card className="bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800">
        <CardHeader>
          <CardTitle className="text-sm uppercase flex items-center gap-2">
            <TrendingUp className="w-4 h-4" />
            Historiku 30 Ditët e Fundit
          </CardTitle>
        </CardHeader>
        <CardContent>
          {history.length > 0 ? (
            <ResponsiveContainer width="100%" height={300}>
              <LineChart data={history}>
                <CartesianGrid strokeDasharray="3 3" stroke={theme === 'dark' ? '#374151' : '#e5e7eb'} />
                <XAxis 
                  dataKey="date" 
                  tick={{ fontSize: 10 }}
                  tickFormatter={(date) => {
                    const d = new Date(date);
                    return `${d.getDate()}/${d.getMonth() + 1}`;
                  }}
                />
                <YAxis 
                  domain={[minRate, maxRate]}
                  tick={{ fontSize: 10 }}
                  tickFormatter={(v) => v.toFixed(1)}
                />
                <Tooltip 
                  formatter={(value) => [`${value.toFixed(3)} LEK`, 'Kursi']}
                  labelFormatter={(label) => `Data: ${label}`}
                  contentStyle={{ 
                    backgroundColor: theme === 'dark' ? '#1e293b' : '#fff',
                    border: theme === 'dark' ? '1px solid #334155' : '1px solid #e2e8f0'
                  }}
                />
                <ReferenceLine 
                  y={avgRate} 
                  stroke="#f97316" 
                  strokeDasharray="5 5" 
                  label={{ value: 'Mesatare', fontSize: 10, fill: '#f97316' }}
                />
                <Line 
                  type="monotone" 
                  dataKey="rate" 
                  stroke="#3b82f6" 
                  strokeWidth={2}
                  dot={{ r: 3, fill: '#3b82f6' }}
                  activeDot={{ r: 5 }}
                />
              </LineChart>
            </ResponsiveContainer>
          ) : (
            <div className="h-64 flex items-center justify-center text-slate-500">
              {loading ? 'Duke ngarkuar...' : 'Nuk ka të dhëna historike'}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Calculator */}
      <Card className="bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800">
        <CardHeader>
          <CardTitle className="text-sm uppercase flex items-center gap-2">
            <ArrowRightLeft className="w-4 h-4" />
            Kalkulatori i Konvertimit
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex flex-col md:flex-row items-center gap-4">
            <div className="flex-1 w-full">
              <Label className="text-xs text-slate-500">Shuma</Label>
              <div className="flex gap-2 mt-1">
                <Input
                  type="number"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder="100"
                  className="flex-1"
                />
                <Select value={fromCurrency} onValueChange={setFromCurrency}>
                  <SelectTrigger className="w-24">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="EUR">EUR</SelectItem>
                    <SelectItem value="ALL">LEK</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <Button 
              variant="outline" 
              size="icon" 
              onClick={switchCurrencies}
              className="shrink-0 mt-5"
            >
              <ArrowRightLeft className="w-4 h-4" />
            </Button>

            <div className="flex-1 w-full">
              <Label className="text-xs text-slate-500">Rezultati</Label>
              <div className="flex gap-2 mt-1">
                <div className="flex-1 h-10 px-3 py-2 border rounded-md bg-slate-50 dark:bg-slate-800 flex items-center">
                  <span className="font-mono text-lg">
                    {convertedAmount 
                      ? convertedAmount.converted_amount.toLocaleString('sq-AL', { minimumFractionDigits: 2 })
                      : '---'
                    }
                  </span>
                </div>
                <div className="w-24 h-10 px-3 py-2 border rounded-md bg-slate-100 dark:bg-slate-700 flex items-center justify-center">
                  <span className="text-sm font-medium">{fromCurrency === 'EUR' ? 'LEK' : 'EUR'}</span>
                </div>
              </div>
            </div>

            <Button onClick={handleConvert} className="bg-brand-orange hover:bg-brand-orange/90 mt-5">
              Konverto
            </Button>
          </div>

          {convertedAmount && (
            <div className="mt-4 p-3 bg-slate-50 dark:bg-slate-800 rounded-lg text-sm">
              <div className="flex items-center gap-2 text-slate-600 dark:text-slate-400">
                <Info className="w-4 h-4" />
                <span>
                  {convertedAmount.original_amount.toLocaleString()} {convertedAmount.original_currency} = {' '}
                  <strong>{convertedAmount.converted_amount.toLocaleString('sq-AL', { minimumFractionDigits: 2 })} {convertedAmount.converted_currency}</strong>
                  {' '}(Kursi: {convertedAmount.rate.toFixed(3)}, Data: {convertedAmount.date})
                </span>
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
};

export default ExchangeRatePage;
