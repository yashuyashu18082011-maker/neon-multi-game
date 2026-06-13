const http = require('http');
const fs = require('fs');
const path = require('path');
const { exec } = require('child_process');

const server = http.createServer((req, res) => {
    // Serve static files (index.html, etc.) and strip search query parameters
    let requestPath = req.url.split('?')[0];
    
    // API endpoint for syncing users from Firebase Auth
    if (requestPath === '/api/sync-users' && req.method === 'GET') {
        const tempFile = './users_auth_temp_' + Date.now() + '.json';
        exec(`firebase auth:export "${tempFile}" --project neonslitherauth`, (error, stdout, stderr) => {
            if (error) {
                console.error("Firebase auth export error:", error);
                res.writeHead(500, { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' });
                res.end(JSON.stringify({ success: false, error: error.message, stderr }));
                return;
            }
            
            fs.readFile(tempFile, 'utf8', (err, data) => {
                if (err) {
                    console.error("Read temp file error:", err);
                    res.writeHead(500, { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' });
                    res.end(JSON.stringify({ success: false, error: err.message }));
                    return;
                }
                
                // Clean up temp file
                fs.unlink(tempFile, (unlinkErr) => {
                    if (unlinkErr) console.error("Unlink temp file error:", unlinkErr);
                });
                
                try {
                    const parsed = JSON.parse(data);
                    res.writeHead(200, { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' });
                    res.end(JSON.stringify({ success: true, users: parsed.users || [] }));
                } catch (parseErr) {
                    console.error("JSON parse error:", parseErr);
                    res.writeHead(500, { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' });
                    res.end(JSON.stringify({ success: false, error: parseErr.message }));
                }
            });
        });
        return;
    }

    let filePath = '.' + requestPath;
    if (filePath === './') filePath = './index.html';
    
    let extname = path.extname(filePath);
    let contentType = 'text/html';
    if (extname === '.js') contentType = 'text/javascript';
    else if (extname === '.css') contentType = 'text/css';
    else if (extname === '.json') contentType = 'application/json';
    else if (extname === '.webmanifest') contentType = 'application/manifest+json';
    else if (extname === '.svg') contentType = 'image/svg+xml';
    else if (extname === '.png') contentType = 'image/png';
    else if (extname === '.webp') contentType = 'image/webp';
    
    // Service worker needs special headers
    const swHeaders = { 'Content-Type': contentType };
    if (filePath === './sw.js') {
        swHeaders['Service-Worker-Allowed'] = '/';
        swHeaders['Cache-Control'] = 'no-cache';
    }
    
    fs.readFile(filePath, (error, content) => {
        if (error) {
            res.writeHead(404);
            res.end('File not found');
        } else {
            res.writeHead(200, swHeaders);
            res.end(content, 'utf-8');
        }
    });
});

const PORT = process.env.PORT || 8080;
server.listen(PORT, () => {
    console.log(`\n==============================================`);
    console.log(`🚀 NEON LOCAL GAME SERVER RUNNING!`);
    console.log(`==============================================`);
    console.log(`🌐 Port: ${PORT}`);
    console.log(`🎮 Web App: http://localhost:${PORT}/index.html`);
    console.log(`==============================================\n`);
});
