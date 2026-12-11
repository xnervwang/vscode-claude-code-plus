// BSD 3-Clause License
// Copyright (c) 2026, Xnerv Wang
// All rights reserved.

'use strict';
/*
 * A stand-in for the VS Code Marketplace, for src/update-hold.js to query. It listens on 127.0.0.1, which the window
 * test's proxy settings leave reachable. POST /gallery answers an extension query with the versions given to set(),
 * each built for every platform; GET /pkg/<version>.vsix serves that version's package, by byte range when asked.
 * Every request is recorded in `seen`, with the bytes sent.
 */
const http = require('http');
const { zip } = require('./zip');

async function start() {
  let versions = [];
  const packages = new Map();
  const seen = [];
  const server = http.createServer((req, res) => {
    const u = new URL(req.url, 'http://127.0.0.1');
    const record = { method: req.method, path: u.pathname, range: req.headers.range || '', bytes: 0 };
    seen.push(record);
    const body = [];
    req.on('data', (c) => body.push(c));
    req.on('end', () => {
      if (req.method === 'POST' && u.pathname === '/gallery') {
        const out = JSON.stringify({ results: [{ extensions: [{ versions: versions.map((v) => ({
          version: v.version, lastUpdated: new Date().toISOString(), assetUri: `${base}/pkg/${v.version}`,
          properties: [{ key: 'Microsoft.VisualStudio.Code.Engine', value: '^1.94.0' }],
          files: [{ assetType: 'Microsoft.VisualStudio.Services.VSIXPackage', source: `${base}/pkg/${v.version}.vsix` }] })) }] }] });
        record.bytes = Buffer.byteLength(out);
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(out);
        return;
      }
      const m = /^\/pkg\/(.+)\.vsix$/.exec(u.pathname);
      const pkg = m && packages.get(m[1]);
      if (req.method !== 'GET' || !pkg) { res.writeHead(404); res.end(); return; }
      const r = /^bytes=(\d*)-(\d*)$/.exec(record.range);
      if (!r) { record.bytes = pkg.length; res.writeHead(200, { 'Content-Length': pkg.length }); res.end(pkg); return; }
      let s, e;
      if (r[1] === '') { s = Math.max(0, pkg.length - Number(r[2])); e = pkg.length - 1; } else { s = Number(r[1]); e = r[2] === '' ? pkg.length - 1 : Math.min(Number(r[2]), pkg.length - 1); }
      const part = pkg.subarray(s, e + 1);
      record.bytes = part.length;
      res.writeHead(206, { 'Content-Range': `bytes ${s}-${e}/${pkg.length}`, 'Content-Length': part.length });
      res.end(part);
    });
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  return {
    url: `${base}/gallery`,
    seen,
    /* Takes [{ version, files: { '<path in the extension folder>': text } }] and packs each version with a large stored
       file, so that the package is larger than the parts read from it. */
    set(list) {
      versions = list;
      packages.clear();
      for (const v of list) {
        packages.set(v.version, zip([{ name: 'extension/', data: '', store: true },
          ...Object.entries(v.files).map(([p, data]) => ({ name: `extension/${p}`, data })),
          { name: 'extension/resources/filler.bin', data: Buffer.alloc(16 * 1024 * 1024, 7), store: true }]));
      }
    },
    size: (version) => (packages.get(version) || Buffer.alloc(0)).length,
    close: () => new Promise((resolve) => server.close(() => resolve())),
  };
}

module.exports = { start };
