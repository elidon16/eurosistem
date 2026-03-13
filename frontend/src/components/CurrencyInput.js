import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { Input } from './ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from './ui/select';
import { ArrowRightLeft } from 'lucide-react';

const API = process.env.REACT_APP_BACKEND_URL + '/api';

// Hook to get current exchange rate
export const useExchangeRate = () => {
  const [rate, setRate] = useState(100);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchRate = async () => {
      try {
        const res = await axios.get(`${API}/exchange-rate/current`);
        if (res.data?.rate) {
          setRate(res.data.rate);
        }
      } catch (err) {
        console.error('Exchange rate error:', err);
      } finally {
        setLoading(false);
      }
    };
    fetchRate();
  }, []);

  return { rate, loading };
};

// Convert amount between EUR and LEK
export const convertCurrency = (amount, fromCurrency, toCurrency, rate) => {
  if (fromCurrency === toCurrency) return amount;
  if (fromCurrency === 'EUR' && toCurrency === 'ALL') {
    return amount * rate;
  }
  if ((fromCurrency === 'ALL' || fromCurrency === 'LEK') && toCurrency === 'EUR') {
    return amount / rate;
  }
  return amount;
};

// Format currency for display
export const formatCurrency = (amount, currency = 'EUR') => {
  const symbol = currency === 'EUR' ? '€' : 'L';
  return `${symbol}${amount.toLocaleString('sq-AL', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
};

// Currency Input Component with automatic conversion display
const CurrencyInput = ({ 
  value, 
  onChange, 
  currency, 
  onCurrencyChange, 
  placeholder = "0.00",
  showConversion = true,
  rate = 100,
  disabled = false,
  className = ""
}) => {
  const [showConverted, setShowConverted] = useState(false);
  
  const numValue = parseFloat(value) || 0;
  const convertedValue = currency === 'EUR' 
    ? numValue * rate 
    : numValue / rate;
  const convertedCurrency = currency === 'EUR' ? 'LEK' : 'EUR';

  return (
    <div className={`space-y-1 ${className}`}>
      <div className="flex gap-2">
        <Input
          type="number"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          disabled={disabled}
          className="flex-1"
          step="0.01"
        />
        <Select value={currency} onValueChange={onCurrencyChange} disabled={disabled}>
          <SelectTrigger className="w-20">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="EUR">EUR</SelectItem>
            <SelectItem value="ALL">LEK</SelectItem>
          </SelectContent>
        </Select>
      </div>
      
      {showConversion && numValue > 0 && (
        <div 
          className="flex items-center gap-1 text-xs text-slate-500 cursor-pointer hover:text-slate-700 dark:hover:text-slate-300"
          onClick={() => setShowConverted(!showConverted)}
        >
          <ArrowRightLeft className="w-3 h-3" />
          <span>
            = {formatCurrency(convertedValue, convertedCurrency)} 
            <span className="text-[10px] ml-1">(kursi: {rate.toFixed(2)})</span>
          </span>
        </div>
      )}
    </div>
  );
};

// Dual Currency Display - shows amount in both currencies
export const DualCurrencyDisplay = ({ 
  amount, 
  currency = 'EUR', 
  rate = 100,
  primaryClassName = "font-mono font-semibold",
  secondaryClassName = "text-xs text-slate-500"
}) => {
  const numAmount = parseFloat(amount) || 0;
  const convertedAmount = currency === 'EUR' 
    ? numAmount * rate 
    : numAmount / rate;
  const secondaryCurrency = currency === 'EUR' ? 'LEK' : 'EUR';

  return (
    <div className="flex flex-col">
      <span className={primaryClassName}>
        {formatCurrency(numAmount, currency)}
      </span>
      <span className={secondaryClassName}>
        {formatCurrency(convertedAmount, secondaryCurrency)}
      </span>
    </div>
  );
};

export default CurrencyInput;
