// Serve the live Next.js store at its own origin so its routing and hydration
// see the same paths that were rendered by the store on port 3002.
const { Readable } = require('stream');
const path = require('path');
const express = require('express');
const WebSocket = require('ws');

module.exports = function mountTuigloPreview(dashboard, { host, port, publicDir }) {
  const preview = express();
  preview.get('/preview-bridge.js', (_req,res) => res.sendFile(path.join(publicDir,'preview-bridge.js')));
  preview.use(async (req,res) => {
    try {
      const upstream = await fetch('http://127.0.0.1:3002' + req.originalUrl, {
        headers: req.headers.range ? { Range: req.headers.range } : {},
        signal: AbortSignal.timeout(30000), redirect:'manual'
      });
      const type = upstream.headers.get('content-type') || 'application/octet-stream';
      res.status(upstream.status).set('Content-Type',type);
      const location = upstream.headers.get('location');
      if (location) return res.set('Location',location).end();
      if (type.includes('text/html')) {
        const html = (await upstream.text()).replace('</body>','<script src="/preview-bridge.js" defer></script></body>');
        return res.send(html);
      }
      for (const header of ['content-range','accept-ranges','cache-control'])
        if (upstream.headers.has(header)) res.set(header,upstream.headers.get(header));
      if (!upstream.body) return res.end();
      const stream = Readable.fromWeb(upstream.body);
      stream.on('error',()=>res.destroy());
      res.on('close',()=>stream.destroy());
      stream.pipe(res);
    } catch {
      if (res.headersSent) return res.destroy();
      res.status(503).type('html').send('<!doctype html><html><body style="background:#0b1012;color:#d7ded9;font:16px system-ui;padding:32px"><h2>Tuiglo preview is offline</h2><p>Start the store on port 3002, then refresh this preview.</p><button onclick="location.reload()">Retry preview</button></body></html>');
    }
  });

  const server = preview.listen(port,host,()=>console.log(`Tuiglo preview running at http://${host}:${port}`));
  server.on('error',error=>console.warn('Tuiglo preview unavailable:',error.code));
  const upgrades = new WebSocket.Server({ noServer:true });
  server.on('upgrade',(req,socket,head)=>{
    if (!req.url?.startsWith('/_next/')) return socket.destroy();
    upgrades.handleUpgrade(req,socket,head,client=>{
      const upstream = new WebSocket('ws://127.0.0.1:3002'+req.url);
      client.on('message',message=>{if(upstream.readyState===WebSocket.OPEN) upstream.send(message);});
      upstream.on('message',message=>{if(client.readyState===WebSocket.OPEN) client.send(message);});
      client.on('close',()=>upstream.close());
      upstream.on('close',()=>client.close());
      upstream.on('error',()=>client.close());
    });
  });

  dashboard.get('/store-preview/*',(req,res)=>res.redirect(`http://${host}:${port}/${req.params[0] || ''}${req.url.includes('?') ? req.url.slice(req.url.indexOf('?')) : ''}`));
  return server;
};
