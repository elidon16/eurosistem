import React, { useState, useRef } from 'react';
import axios from 'axios';
import { Button } from './ui/button';
import { Progress } from './ui/progress';
import { Input } from './ui/input';
import { Label } from './ui/label';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from './ui/dialog';
import { Upload, X, Image, FileText, Trash2, Eye, Camera } from 'lucide-react';
import { toast } from 'sonner';

const API = process.env.REACT_APP_BACKEND_URL + '/api';

// Upload single file to Cloudinary
export const uploadToCloudinary = async (file, folder, resourceType = 'image') => {
  const token = localStorage.getItem('token');
  
  // Get signed upload params
  const sigRes = await axios.get(`${API}/cloudinary/signature`, {
    params: { folder, resource_type: resourceType },
    headers: { Authorization: `Bearer ${token}` }
  });
  
  const sig = sigRes.data;
  
  // Upload to Cloudinary
  const formData = new FormData();
  formData.append('file', file);
  formData.append('api_key', sig.api_key);
  formData.append('timestamp', sig.timestamp);
  formData.append('signature', sig.signature);
  formData.append('folder', sig.folder);
  
  const uploadRes = await fetch(
    `https://api.cloudinary.com/v1_1/${sig.cloud_name}/${resourceType}/upload`,
    { method: 'POST', body: formData }
  );
  
  return uploadRes.json();
};

// Register upload in database
export const registerUpload = async (cloudinaryResult, entityType, entityId, fileType, description = '') => {
  const token = localStorage.getItem('token');
  
  await axios.post(`${API}/cloudinary/upload-complete`, null, {
    params: {
      public_id: cloudinaryResult.public_id,
      secure_url: cloudinaryResult.secure_url,
      resource_type: cloudinaryResult.resource_type || 'image',
      entity_type: entityType,
      entity_id: entityId,
      file_type: fileType,
      description
    },
    headers: { Authorization: `Bearer ${token}` }
  });
};

// Photo Upload Component (for gallery)
export const PhotoUploader = ({ 
  entityType, 
  entityId, 
  folder,
  onUploadComplete,
  buttonText = 'Ngarko Foto',
  accept = 'image/*',
  multiple = true
}) => {
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const fileInputRef = useRef(null);

  const handleUpload = async (e) => {
    const files = Array.from(e.target.files);
    if (!files.length) return;
    
    setUploading(true);
    setProgress(0);
    
    try {
      const totalFiles = files.length;
      let completed = 0;
      
      for (const file of files) {
        const result = await uploadToCloudinary(file, folder, 'image');
        
        if (result.secure_url) {
          await registerUpload(result, entityType, entityId, 'photo', file.name);
          completed++;
          setProgress((completed / totalFiles) * 100);
        }
      }
      
      toast.success(`${completed} foto u ngarkuan me sukses`);
      onUploadComplete?.();
    } catch (err) {
      console.error('Upload error:', err);
      toast.error('Gabim gjatë ngarkimit të fotos');
    } finally {
      setUploading(false);
      setProgress(0);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  return (
    <div>
      <input
        type="file"
        ref={fileInputRef}
        onChange={handleUpload}
        accept={accept}
        multiple={multiple}
        className="hidden"
      />
      <Button
        onClick={() => fileInputRef.current?.click()}
        disabled={uploading}
        variant="outline"
        size="sm"
      >
        {uploading ? (
          <>
            <Upload className="w-4 h-4 mr-2 animate-pulse" />
            {Math.round(progress)}%
          </>
        ) : (
          <>
            <Camera className="w-4 h-4 mr-2" />
            {buttonText}
          </>
        )}
      </Button>
      {uploading && (
        <Progress value={progress} className="mt-2 h-1" />
      )}
    </div>
  );
};

// Document Upload Component (for PDFs, contracts, etc.)
export const DocumentUploader = ({ 
  entityType, 
  entityId, 
  folder,
  fileType,
  onUploadComplete,
  buttonText = 'Ngarko Dokument',
  accept = '.pdf,.doc,.docx,.jpg,.jpeg,.png'
}) => {
  const [uploading, setUploading] = useState(false);
  const [showDialog, setShowDialog] = useState(false);
  const [description, setDescription] = useState('');
  const [selectedFile, setSelectedFile] = useState(null);
  const fileInputRef = useRef(null);

  const handleFileSelect = (e) => {
    const file = e.target.files[0];
    if (file) {
      setSelectedFile(file);
      setShowDialog(true);
    }
  };

  const handleUpload = async () => {
    if (!selectedFile) return;
    
    setUploading(true);
    try {
      const resourceType = selectedFile.type.startsWith('image/') ? 'image' : 'raw';
      const result = await uploadToCloudinary(selectedFile, folder, resourceType);
      
      if (result.secure_url) {
        await registerUpload(result, entityType, entityId, fileType, description);
        toast.success('Dokumenti u ngarkua me sukses');
        onUploadComplete?.();
        setShowDialog(false);
        setDescription('');
        setSelectedFile(null);
      }
    } catch (err) {
      console.error('Upload error:', err);
      toast.error('Gabim gjatë ngarkimit të dokumentit');
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  return (
    <>
      <input
        type="file"
        ref={fileInputRef}
        onChange={handleFileSelect}
        accept={accept}
        className="hidden"
      />
      <Button
        onClick={() => fileInputRef.current?.click()}
        disabled={uploading}
        variant="outline"
        size="sm"
      >
        <FileText className="w-4 h-4 mr-2" />
        {buttonText}
      </Button>

      <Dialog open={showDialog} onOpenChange={setShowDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Ngarko Dokument</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            {selectedFile && (
              <div className="p-3 bg-slate-100 dark:bg-slate-800 rounded-lg">
                <p className="text-sm font-medium">{selectedFile.name}</p>
                <p className="text-xs text-slate-500">
                  {(selectedFile.size / 1024 / 1024).toFixed(2)} MB
                </p>
              </div>
            )}
            <div>
              <Label>Përshkrimi (opsional)</Label>
              <Input
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="p.sh. Kontrata e punës, Sigurimi i makinës..."
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowDialog(false)}>
              Anulo
            </Button>
            <Button onClick={handleUpload} disabled={uploading}>
              {uploading ? 'Duke ngarkuar...' : 'Ngarko'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
};

// Profile Photo Component
export const ProfilePhotoUploader = ({
  currentPhoto,
  entityType,
  entityId,
  folder,
  onUploadComplete
}) => {
  const [uploading, setUploading] = useState(false);
  const fileInputRef = useRef(null);

  const handleUpload = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    
    setUploading(true);
    try {
      const result = await uploadToCloudinary(file, folder, 'image');
      
      if (result.secure_url) {
        await registerUpload(result, entityType, entityId, 'profile_photo', 'Profile photo');
        toast.success('Foto e profilit u përditësua');
        onUploadComplete?.(result.secure_url);
      }
    } catch (err) {
      console.error('Upload error:', err);
      toast.error('Gabim gjatë ngarkimit të fotos');
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  return (
    <div className="relative inline-block">
      <input
        type="file"
        ref={fileInputRef}
        onChange={handleUpload}
        accept="image/*"
        className="hidden"
      />
      <div 
        className="relative w-24 h-24 rounded-full overflow-hidden bg-slate-200 dark:bg-slate-700 cursor-pointer group"
        onClick={() => fileInputRef.current?.click()}
      >
        {currentPhoto ? (
          <img src={currentPhoto} alt="Profile" className="w-full h-full object-cover" />
        ) : (
          <div className="w-full h-full flex items-center justify-center">
            <Image className="w-8 h-8 text-slate-400" />
          </div>
        )}
        <div className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
          {uploading ? (
            <Upload className="w-6 h-6 text-white animate-pulse" />
          ) : (
            <Camera className="w-6 h-6 text-white" />
          )}
        </div>
      </div>
    </div>
  );
};

// Photo Gallery Component
export const PhotoGallery = ({ 
  photos = [], 
  onDelete,
  canDelete = true
}) => {
  const [selectedPhoto, setSelectedPhoto] = useState(null);

  if (!photos.length) {
    return (
      <div className="text-center py-8 text-slate-500">
        <Image className="w-12 h-12 mx-auto mb-2 opacity-50" />
        <p>Asnjë foto ende</p>
      </div>
    );
  }

  return (
    <>
      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
        {photos.map((photo, idx) => (
          <div key={photo.public_id || idx} className="relative group aspect-square rounded-lg overflow-hidden bg-slate-100 dark:bg-slate-800">
            <img 
              src={photo.url} 
              alt={photo.description || `Photo ${idx + 1}`}
              className="w-full h-full object-cover cursor-pointer"
              onClick={() => setSelectedPhoto(photo)}
            />
            <div className="absolute inset-0 bg-black/0 group-hover:bg-black/30 transition-colors">
              <div className="absolute bottom-2 right-2 flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                <Button
                  size="icon"
                  variant="secondary"
                  className="h-7 w-7"
                  onClick={() => setSelectedPhoto(photo)}
                >
                  <Eye className="w-3 h-3" />
                </Button>
                {canDelete && onDelete && (
                  <Button
                    size="icon"
                    variant="destructive"
                    className="h-7 w-7"
                    onClick={() => onDelete(photo)}
                  >
                    <Trash2 className="w-3 h-3" />
                  </Button>
                )}
              </div>
            </div>
            {photo.date && (
              <div className="absolute top-2 left-2 bg-black/60 text-white text-[10px] px-1.5 py-0.5 rounded">
                {new Date(photo.date).toLocaleDateString('sq-AL')}
              </div>
            )}
          </div>
        ))}
      </div>

      {/* Lightbox */}
      <Dialog open={!!selectedPhoto} onOpenChange={() => setSelectedPhoto(null)}>
        <DialogContent className="max-w-4xl p-0 overflow-hidden">
          {selectedPhoto && (
            <div className="relative">
              <img 
                src={selectedPhoto.url} 
                alt={selectedPhoto.description}
                className="w-full max-h-[80vh] object-contain"
              />
              <Button
                size="icon"
                variant="secondary"
                className="absolute top-2 right-2"
                onClick={() => setSelectedPhoto(null)}
              >
                <X className="w-4 h-4" />
              </Button>
              {selectedPhoto.description && (
                <div className="absolute bottom-0 left-0 right-0 bg-black/70 text-white p-3">
                  <p className="text-sm">{selectedPhoto.description}</p>
                  {selectedPhoto.date && (
                    <p className="text-xs text-slate-300 mt-1">
                      {new Date(selectedPhoto.date).toLocaleDateString('sq-AL')}
                    </p>
                  )}
                </div>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
};

// Document List Component
export const DocumentList = ({
  documents = [],
  onDelete,
  canDelete = true
}) => {
  if (!documents.length) {
    return (
      <div className="text-center py-8 text-slate-500">
        <FileText className="w-12 h-12 mx-auto mb-2 opacity-50" />
        <p>Asnjë dokument ende</p>
      </div>
    );
  }

  const getFileIcon = (url) => {
    if (url?.includes('.pdf')) return '📄';
    if (url?.includes('.doc')) return '📝';
    if (url?.match(/\.(jpg|jpeg|png|gif|webp)/i)) return '🖼️';
    return '📎';
  };

  return (
    <div className="space-y-2">
      {documents.map((doc, idx) => (
        <div 
          key={doc.public_id || idx}
          className="flex items-center justify-between p-3 bg-slate-50 dark:bg-slate-800 rounded-lg"
        >
          <div className="flex items-center gap-3 flex-1 min-w-0">
            <span className="text-xl">{getFileIcon(doc.url)}</span>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium truncate">
                {doc.description || doc.type || 'Dokument'}
              </p>
              {doc.date && (
                <p className="text-xs text-slate-500">
                  {new Date(doc.date).toLocaleDateString('sq-AL')}
                </p>
              )}
            </div>
          </div>
          <div className="flex gap-1">
            <Button
              size="sm"
              variant="ghost"
              onClick={() => window.open(doc.url, '_blank')}
            >
              <Eye className="w-4 h-4" />
            </Button>
            {canDelete && onDelete && (
              <Button
                size="sm"
                variant="ghost"
                className="text-red-500 hover:text-red-600"
                onClick={() => onDelete(doc)}
              >
                <Trash2 className="w-4 h-4" />
              </Button>
            )}
          </div>
        </div>
      ))}
    </div>
  );
};

export default { PhotoUploader, DocumentUploader, ProfilePhotoUploader, PhotoGallery, DocumentList };
