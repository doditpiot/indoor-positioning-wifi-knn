const express = require('express');
const path = require('path');
const {
  estimatePosition,
  generateSimulation,
  getLayout,
} = require('./src/engine/fingerprintEngine');

const app = express();
const PORT = process.env.PORT || 8091;

app.use(express.json());
app.use('/vendor/three', express.static(path.join(__dirname, 'node_modules', 'three', 'build')));
app.use(express.static(path.join(__dirname, 'public')));

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    service: 'indoor-fingerprint-positioning-platform',
    timestamp: new Date().toISOString(),
  });
});

app.get('/api/layout', (_req, res) => {
  res.json(getLayout());
});

app.get('/api/simulations/random', (_req, res) => {
  res.json(generateSimulation());
});

app.post('/api/position/estimate', (req, res) => {
  const { observedFingerprint } = req.body ?? {};
  if (!observedFingerprint || typeof observedFingerprint !== 'object') {
    return res.status(400).json({
      ok: false,
      message: 'Missing observedFingerprint object in request body.',
    });
  }

  const estimation = estimatePosition(observedFingerprint);
  return res.json({ ok: true, estimation });
});

app.get('*', (_req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.listen(PORT, () => {
  console.log(`Indoor Fingerprint Positioning Platform is running on http://127.0.0.1:${PORT}`);
});
