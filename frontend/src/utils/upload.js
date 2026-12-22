/**
 * Uploads images to the admin endpoint with real upload progress (fetch has no
 * upload progress events, so XMLHttpRequest is used). Resolves with the URLs.
 */
export function uploadImages(files, { folder = 'products', onProgress } = {}) {
  return new Promise((resolve, reject) => {
    const form = new FormData();
    [...files].forEach((f) => form.append('images', f));
    const xhr = new XMLHttpRequest();
    xhr.open('POST', `/api/admin/uploads?folder=${encodeURIComponent(folder)}`);
    xhr.withCredentials = true;
    xhr.responseType = 'json';
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress?.(Math.round((e.loaded / e.total) * 100));
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) resolve(xhr.response.urls);
      else reject(new Error(xhr.response?.message || 'Échec du téléversement'));
    };
    xhr.onerror = () => reject(new Error('Serveur injoignable'));
    xhr.send(form);
  });
}
