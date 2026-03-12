import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { useLanguage } from '../contexts/LanguageContext';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../components/ui/select';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '../components/ui/dialog';
import { Package, Plus, Search, Euro, Edit, Trash2, FolderPlus } from 'lucide-react';
import { toast } from 'sonner';

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;

const ProductsPage = () => {
  const { t } = useLanguage();
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [showNewDialog, setShowNewDialog] = useState(false);
  
  const [formData, setFormData] = useState({
    name: '',
    code: '',
    unit: 'pz',
    cost_price: '',
    sell_price: '',
    category: ''
  });

  const [categories, setCategories] = useState(['Cavi', 'Interruttori', 'Prese', 'Quadri', 'Illuminazione', 'Altro']);
  const [showNewCategoryDialog, setShowNewCategoryDialog] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState('');

  useEffect(() => {
    fetchProducts();
    fetchCategories();
  }, []);

  const fetchCategories = async () => {
    try {
      const res = await axios.get(`${API}/prodotti/categorie`);
      if (res.data && res.data.length > 0) {
        setCategories(res.data);
      }
    } catch (err) {
      console.error('Error fetching categories:', err);
    }
  };

  const handleAddCategory = async () => {
    if (!newCategoryName.trim()) {
      toast.error('Inserisci un nome per la categoria');
      return;
    }
    
    const categoryName = newCategoryName.trim();
    
    // Add to backend
    try {
      await axios.post(`${API}/prodotti/categorie`, { nome: categoryName });
      
      // Add locally
      if (!categories.includes(categoryName)) {
        setCategories([...categories, categoryName]);
      }
      
      // Set as selected category
      setFormData({...formData, category: categoryName});
      setNewCategoryName('');
      setShowNewCategoryDialog(false);
      toast.success('Categoria aggiunta');
    } catch (err) {
      // If backend doesn't support it, just add locally
      if (!categories.includes(categoryName)) {
        setCategories([...categories, categoryName]);
      }
      setFormData({...formData, category: categoryName});
      setNewCategoryName('');
      setShowNewCategoryDialog(false);
      toast.success('Categoria aggiunta');
    }
  };

  const fetchProducts = async () => {
    try {
      const res = await axios.get(`${API}/prodotti`);
      setProducts(res.data);
    } catch (err) {
      console.error('Error:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      await axios.post(`${API}/prodotti`, {
        ...formData,
        cost_price: parseFloat(formData.cost_price),
        sell_price: formData.sell_price ? parseFloat(formData.sell_price) : null
      });
      toast.success(t('saved_successfully'));
      setShowNewDialog(false);
      setFormData({ name: '', code: '', unit: 'pz', cost_price: '', sell_price: '', category: '' });
      fetchProducts();
    } catch (err) {
      toast.error(t('error'));
    }
  };

  const deleteProduct = async (productId) => {
    if (!window.confirm('Jeni i sigurt që dëshironi të fshini këtë produkt?')) return;
    try {
      await axios.delete(`${API}/prodotti/${productId}`);
      toast.success(t('deleted_successfully'));
      fetchProducts();
    } catch (err) {
      toast.error(t('error'));
    }
  };

  const filteredProducts = products.filter(p => {
    const matchesSearch = p.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
                          (p.code && p.code.toLowerCase().includes(searchTerm.toLowerCase()));
    const matchesCategory = categoryFilter === 'all' || p.category === categoryFilter;
    return matchesSearch && matchesCategory;
  });

  const uniqueCategories = [...new Set(products.map(p => p.category).filter(Boolean))];

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin w-8 h-8 border-4 border-brand-blue border-t-transparent rounded-full"></div>
      </div>
    );
  }

  return (
    <div className="space-y-6" data-testid="products-page">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="font-barlow text-2xl font-bold text-slate-800 dark:text-white uppercase tracking-tight">
            {t('products')}
          </h1>
          <p className="font-manrope text-slate-500">{products.length} prodotti nel catalogo</p>
        </div>
        
        <Dialog open={showNewDialog} onOpenChange={setShowNewDialog}>
          <DialogTrigger asChild>
            <Button className="bg-brand-blue hover:bg-brand-blue/90 font-barlow uppercase tracking-wide" data-testid="new-product-btn">
              <Plus className="w-4 h-4 mr-2" />
              Nuovo Prodotto
            </Button>
          </DialogTrigger>
          <DialogContent className="max-w-md max-h-[90vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle className="font-barlow uppercase">Nuovo Prodotto</DialogTitle>
            </DialogHeader>
            <form onSubmit={handleSubmit} className="space-y-4 pt-4">
              <div>
                <Label>Nome Prodotto *</Label>
                <Input
                  value={formData.name}
                  onChange={(e) => setFormData({...formData, name: e.target.value})}
                  placeholder="Es: Cavo FG7OR 3x2.5mm"
                  required
                  data-testid="product-name-input"
                />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <Label>Codice</Label>
                  <Input
                    value={formData.code}
                    onChange={(e) => setFormData({...formData, code: e.target.value})}
                    placeholder="SKU001"
                  />
                </div>
                <div>
                  <Label>Unità</Label>
                  <Select value={formData.unit} onValueChange={(v) => setFormData({...formData, unit: v})}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="pz">pz</SelectItem>
                      <SelectItem value="m">m</SelectItem>
                      <SelectItem value="kg">kg</SelectItem>
                      <SelectItem value="rotolo">rotolo</SelectItem>
                      <SelectItem value="conf">conf</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <Label>Prezzo Costo (€) *</Label>
                  <Input
                    type="number"
                    step="0.01"
                    value={formData.cost_price}
                    onChange={(e) => setFormData({...formData, cost_price: e.target.value})}
                    placeholder="0.00"
                    required
                    data-testid="product-cost-input"
                  />
                </div>
                <div>
                  <Label>Prezzo Vendita (€)</Label>
                  <Input
                    type="number"
                    step="0.01"
                    value={formData.sell_price}
                    onChange={(e) => setFormData({...formData, sell_price: e.target.value})}
                    placeholder="0.00"
                  />
                </div>
              </div>
              <div>
                <Label>Categoria</Label>
                <div className="flex gap-2">
                  <Select value={formData.category} onValueChange={(v) => setFormData({...formData, category: v})}>
                    <SelectTrigger className="flex-1">
                      <SelectValue placeholder="Zgjidh kategorinë" />
                    </SelectTrigger>
                    <SelectContent>
                      {categories.map((c) => (
                        <SelectItem key={c} value={c}>{c}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Button 
                    type="button" 
                    variant="outline" 
                    size="icon"
                    onClick={() => setShowNewCategoryDialog(true)}
                    title={t('add') + ' ' + t('category')}
                    data-testid="add-category-btn"
                  >
                    <Plus className="w-4 h-4" />
                  </Button>
                </div>
              </div>

              {/* Dialog Nuova Categoria */}
              <Dialog open={showNewCategoryDialog} onOpenChange={setShowNewCategoryDialog}>
                <DialogContent className="sm:max-w-sm">
                  <DialogHeader>
                    <DialogTitle className="flex items-center gap-2">
                      <FolderPlus className="w-5 h-5 text-brand-orange" />
                      Nuova Categoria
                    </DialogTitle>
                  </DialogHeader>
                  <div className="space-y-4 pt-2">
                    <div>
                      <Label>Nome Categoria</Label>
                      <Input
                        value={newCategoryName}
                        onChange={(e) => setNewCategoryName(e.target.value)}
                        placeholder="es. Cavi, Interruttori..."
                        onKeyDown={(e) => e.key === 'Enter' && handleAddCategory()}
                        data-testid="new-category-input"
                      />
                    </div>
                    <div className="flex justify-end gap-2">
                      <Button variant="outline" onClick={() => setShowNewCategoryDialog(false)}>
                        {t('cancel')}
                      </Button>
                      <Button onClick={handleAddCategory} className="bg-brand-orange hover:bg-brand-orange/90" data-testid="save-category-btn">
                        <Plus className="w-4 h-4 mr-1" />
                        {t('add')}
                      </Button>
                    </div>
                  </div>
                </DialogContent>
              </Dialog>

              <div className="flex justify-end gap-3 pt-4">
                <Button type="button" variant="outline" onClick={() => setShowNewDialog(false)}>
                  {t('cancel')}
                </Button>
                <Button type="submit" className="bg-brand-blue hover:bg-brand-blue/90" data-testid="submit-product-btn">
                  {t('create')}
                </Button>
              </div>
            </form>
          </DialogContent>
        </Dialog>
      </div>

      {/* Filters */}
      <div className="flex flex-col md:flex-row gap-4">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
          <Input
            placeholder={t('search')}
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="pl-10"
            data-testid="search-products-input"
          />
        </div>
        <Select value={categoryFilter} onValueChange={setCategoryFilter}>
          <SelectTrigger className="w-full md:w-48">
            <SelectValue placeholder="Categoria" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Tutte le categorie</SelectItem>
            {uniqueCategories.map((c) => (
              <SelectItem key={c} value={c}>{c}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {/* Products Table */}
      <Card className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-sm">
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800">
                  <th className="text-left py-3 px-4 font-barlow uppercase text-xs text-slate-500">Prodotto</th>
                  <th className="text-left py-3 px-4 font-barlow uppercase text-xs text-slate-500">Codice</th>
                  <th className="text-left py-3 px-4 font-barlow uppercase text-xs text-slate-500">Categoria</th>
                  <th className="text-left py-3 px-4 font-barlow uppercase text-xs text-slate-500">Unità</th>
                  <th className="text-right py-3 px-4 font-barlow uppercase text-xs text-slate-500">Costo</th>
                  <th className="text-right py-3 px-4 font-barlow uppercase text-xs text-slate-500">Vendita</th>
                  <th className="text-right py-3 px-4 font-barlow uppercase text-xs text-slate-500">Margine</th>
                  <th className="text-center py-3 px-4 font-barlow uppercase text-xs text-slate-500">{t('actions')}</th>
                </tr>
              </thead>
              <tbody>
                {filteredProducts.map((product) => {
                  const margin = product.sell_price ? ((product.sell_price - product.cost_price) / product.cost_price * 100).toFixed(0) : null;
                  return (
                    <tr key={product.id} className="border-b border-slate-100 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/50">
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-3">
                          <div className="w-10 h-10 bg-amber-500/10 rounded-sm flex items-center justify-center">
                            <Package className="w-5 h-5 text-amber-500" />
                          </div>
                          <span className="font-manrope font-medium">{product.name}</span>
                        </div>
                      </td>
                      <td className="py-3 px-4 font-mono text-sm text-slate-500">{product.code}</td>
                      <td className="py-3 px-4 text-sm text-slate-500">{product.category}</td>
                      <td className="py-3 px-4 text-sm text-slate-500">{product.unit}</td>
                      <td className="py-3 px-4 text-right font-mono">€{product.cost_price.toFixed(2)}</td>
                      <td className="py-3 px-4 text-right font-mono">
                        {product.sell_price ? `€${product.sell_price.toFixed(2)}` : '-'}
                      </td>
                      <td className="py-3 px-4 text-right">
                        {margin ? (
                          <span className={`font-mono ${parseFloat(margin) > 0 ? 'text-emerald-500' : 'text-red-500'}`}>
                            {margin}%
                          </span>
                        ) : '-'}
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center justify-center gap-2">
                          <Button size="sm" variant="ghost" onClick={() => deleteProduct(product.id)}>
                            <Trash2 className="w-4 h-4 text-red-500" />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      {filteredProducts.length === 0 && (
        <Card className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-sm">
          <CardContent className="p-12 text-center">
            <Package className="w-16 h-16 mx-auto text-slate-300 dark:text-slate-600 mb-4" />
            <p className="text-slate-500">Asnjë produkt i gjetur</p>
          </CardContent>
        </Card>
      )}
    </div>
  );
};

export default ProductsPage;
