import { supabase } from './supabaseClient.js';
import { requireAiSharing } from './aiConsent.js';

// Retain enough detail to read packaging while bounding upload size.
// then ask the meal-analyze edge function to identify foods and portions.
export async function analyzeMealPhoto(files) {
  requireAiSharing('photo');
  const list = Array.isArray(files) ? files : [files];
  const images = await Promise.all(list.map(downscaleImage));
  requireAiSharing('photo');
  const { data, error } = await supabase.functions.invoke('meal-analyze', { body: { images, review_version: 2, privacy_consent:'food-photo-v1' } });
  if (error) {
    let message;
    try { message=(await error.context?.json())?.error; } catch { /* generic connection error */ }
    throw Error(message || 'Could not analyse the photo. You can still log food manually.');
  }
  if (data?.error) throw Error(data.detail ? `${data.error} — ${data.detail}` : data.error);
  return data;
}

function downscaleImage(file) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(url);
      const max = 1600;
      const scale = Math.min(1, max / Math.max(img.width, img.height));
      const w = Math.max(1, Math.round(img.width * scale));
      const h = Math.max(1, Math.round(img.height * scale));
      const canvas = document.createElement('canvas');
      canvas.width = w; canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) { reject(Error('Could not read that image.')); return; }
      ctx.drawImage(img, 0, 0, w, h);
      resolve(canvas.toDataURL('image/jpeg', 0.84).split(',')[1]);
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(Error('Could not read that image.')); };
    img.src = url;
  });
}

