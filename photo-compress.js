/* Client-side agent photo resize. The roster upload API stores PNG, so the compressed file stays PNG. */
(function (root) {
  var MAX = 800;
  function fit(width, height, max) {
    max = max || MAX;
    width = Number(width) || 0;
    height = Number(height) || 0;
    if (width < 1 || height < 1) return null;
    var scale = Math.min(1, max / Math.max(width, height));
    return {
      width: Math.max(1, Math.round(width * scale)),
      height: Math.max(1, Math.round(height * scale))
    };
  }
  function isImage(file) {
    if (!file) return false;
    var type = String(file.type || '').toLowerCase();
    var name = String(file.name || '').toLowerCase();
    if (type && type.indexOf('image/') !== 0) return false;
    if (!type && !/\.(png|jpe?g|webp)$/i.test(name)) return false;
    return true;
  }
  function compress(file) {
    if (!file) return Promise.reject(new Error('Choose a photo.'));
    if (!isImage(file)) return Promise.reject(new Error('Choose a PNG, JPEG, or WebP photo.'));
    if (file.size > 25 * 1024 * 1024) return Promise.reject(new Error('Choose a photo under 25 MB.'));
    var url = (root.URL || URL).createObjectURL(file);
    return new Promise(function (resolve, reject) {
      var img = new (root.Image || Image)();
      img.onload = function () {
        try {
          var size = fit(img.naturalWidth || img.width, img.naturalHeight || img.height, MAX);
          if (!size) throw new Error('Could not read that photo.');
          var canvas = (root.document || document).createElement('canvas');
          canvas.width = size.width;
          canvas.height = size.height;
          var ctx = canvas.getContext('2d');
          if (!ctx) throw new Error('Could not read that photo.');
          ctx.drawImage(img, 0, 0, size.width, size.height);
          var done = function (blob) {
            (root.URL || URL).revokeObjectURL(url);
            if (!blob) { reject(new Error('Could not read that photo.')); return; }
            resolve({
              blob: blob,
              mime: 'image/png',
              name: String(file.name || 'agent-photo').replace(/\.[^.]+$/, '') + '.png',
              width: size.width,
              height: size.height,
              size: blob.size
            });
          };
          if (canvas.toBlob) canvas.toBlob(done, 'image/png');
          else {
            var data = canvas.toDataURL('image/png');
            var raw = atob(data.split(',')[1]);
            var bytes = new Uint8Array(raw.length);
            for (var i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
            done(new Blob([bytes], { type: 'image/png' }));
          }
        } catch (err) {
          (root.URL || URL).revokeObjectURL(url);
          reject(err && err.message ? err : new Error('Could not read that photo.'));
        }
      };
      img.onerror = function () {
        (root.URL || URL).revokeObjectURL(url);
        reject(new Error('Could not read that photo.'));
      };
      img.src = url;
    });
  }
  var api = { MAX: MAX, fit: fit, compress: compress, isImage: isImage };
  root.HubPhoto = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
