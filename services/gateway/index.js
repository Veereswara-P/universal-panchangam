const express = require('express');
const { createProxyMiddleware } = require('http-proxy-middleware');
const cors = require('cors');

const app = express();
const PORT = process.env.PORT || 5000;

app.use(cors());

// Health check for the Gateway itself
app.get('/health', (req, res) => {
    res.json({ status: 'Gateway Online', timestamp: new Date() });
});

// Route /api/panchang/* to the Python Panchang Service (running on port 8000)
app.use('/api/panchang', createProxyMiddleware({ 
    target: 'http://localhost:8000', 
    changeOrigin: true,
    pathRewrite: {
        '^/api/panchang': '/api/v1', // rewrites /api/panchang/ephemeris -> /api/v1/ephemeris
    },
}));

// Route /api/ai/* to the Python AI Service (running on port 8001)
app.use('/api/ai', createProxyMiddleware({ 
    target: 'http://localhost:8001', 
    changeOrigin: true,
    pathRewrite: {
        '^/api/ai': '/api/v1',
    },
}));

app.listen(PORT, () => {
    console.log(`🚀 Almanac API Gateway is running on http://localhost:${PORT}`);
    console.log(`-> Routing /api/panchang to Panchang Service (Port 8000)`);
    console.log(`-> Routing /api/ai to AI Service (Port 8001)`);
});
