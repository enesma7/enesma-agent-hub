const assert = require('assert');
const Photo = require('../photo-compress.js');

assert.deepStrictEqual(Photo.fit(4000, 3000), { width: 800, height: 600 });
assert.deepStrictEqual(Photo.fit(3000, 4000), { width: 600, height: 800 });
assert.deepStrictEqual(Photo.fit(640, 480), { width: 640, height: 480 });
assert.strictEqual(Photo.fit(0, 100), null);
assert.strictEqual(Photo.isImage({ type: 'image/jpeg', name: 'a.jpg' }), true);
assert.strictEqual(Photo.isImage({ type: 'application/pdf', name: 'a.pdf' }), false);

function fakeFile(name, type, size) {
  return { name: name, type: type, size: size || 12 };
}

(async function () {
  await assert.rejects(() => Photo.compress(null), /Choose a photo/);
  await assert.rejects(() => Photo.compress(fakeFile('notes.pdf', 'application/pdf')), /PNG, JPEG, or WebP/);
  await assert.rejects(() => Photo.compress(fakeFile('huge.jpg', 'image/jpeg', 26 * 1024 * 1024)), /under 25 MB/);

  const drawn = [];
  global.URL = { createObjectURL() { return 'blob:photo'; }, revokeObjectURL() {} };
  global.Image = class {
    set src(v) {
      this.naturalWidth = 2400;
      this.naturalHeight = 1600;
      setTimeout(() => this.onload && this.onload(), 0);
    }
  };
  global.document = {
    createElement() {
      return {
        width: 0,
        height: 0,
        getContext() {
          return { drawImage(img, x, y, w, h) { drawn.push([w, h]); } };
        },
        toBlob(cb, type) {
          assert.strictEqual(type, 'image/png');
          cb({ size: 120000, type: 'image/png' });
        }
      };
    }
  };
  const out = await Photo.compress(fakeFile('headshot.jpg', 'image/jpeg', 6 * 1024 * 1024));
  assert.deepStrictEqual(drawn, [[800, 533]]);
  assert.strictEqual(out.width, 800);
  assert.strictEqual(out.height, 533);
  assert.strictEqual(out.mime, 'image/png');
  assert.ok(out.size < 6 * 1024 * 1024);
  assert.ok(out.name.endsWith('.png'));

  global.Image = class {
    set src(v) { setTimeout(() => this.onerror && this.onerror(), 0); }
  };
  await assert.rejects(() => Photo.compress(fakeFile('bad.png', 'image/png')), /Could not read that photo/);
  console.log('photo compress tests ok');
})().catch(function (err) {
  console.error(err);
  process.exit(1);
});
