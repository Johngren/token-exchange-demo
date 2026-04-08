const http = require('http');
const fs = require('fs');
const path = require('path');
const url = require('url');
const https = require('https');

const PORT = 3000;

function httpRequest(targetUrl, options = {}) {
  return new Promise((resolve, reject) => {
    const parsed = new URL(targetUrl);
    const mod = parsed.protocol === 'https:' ? https : http;

    const req = mod.request(parsed, {
      method: options.method || 'GET',
      headers: options.headers || {},
    }, (res) => {
      let data = '';
      res.on('data', (chunk) => data += chunk);
      res.on('end', () => {
        try {
          resolve({ status: res.statusCode, body: JSON.parse(data) });
        } catch {
          resolve({ status: res.statusCode, body: data });
        }
      });
    });

    req.on('error', reject);
    if (options.body) req.write(options.body);
    req.end();
  });
}

function makeTokenRequest(tokenEndpoint, body) {
  const postData = new URLSearchParams(body).toString();
  return httpRequest(tokenEndpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      'Content-Length': String(Buffer.byteLength(postData)),
    },
    body: postData,
  });
}

const server = http.createServer(async (req, res) => {
  const parsed = url.parse(req.url, true);

  // OIDC Discovery proxy (avoids CORS)
  if (parsed.pathname === '/discover' && req.method === 'POST') {
    let body = '';
    req.on('data', (chunk) => body += chunk);
    req.on('end', async () => {
      try {
        const { url: discoveryUrl } = JSON.parse(body);
        const result = await httpRequest(discoveryUrl);
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify(result.body));
      } catch (err) {
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: err.message }));
      }
    });
    return;
  }

  if (parsed.pathname === '/callback') {
    const code = parsed.query.code;
    const stateParam = parsed.query.state;
    let config;
    try {
      config = JSON.parse(Buffer.from(stateParam, 'base64').toString());
    } catch {
      res.writeHead(400, { 'Content-Type': 'text/plain' });
      return res.end('Invalid state parameter');
    }

    try {
      const result = await makeTokenRequest(config.tokenEndpoint, {
        grant_type: 'authorization_code',
        code,
        redirect_uri: config.redirectUri,
        client_id: config.userClientId,
        client_secret: config.userClientSecret,
      });

      const html = `<!DOCTYPE html><html><head><title>Callback</title></head><body><script>
        window.opener.postMessage({ type: 'auth_callback', data: ${JSON.stringify(JSON.stringify(result.body))} }, '*');
        window.close();
      </script><p>Logging you in... this window will close.</p></body></html>`;
      res.writeHead(200, { 'Content-Type': 'text/html' });
      res.end(html);
    } catch (err) {
      res.writeHead(500, { 'Content-Type': 'text/plain' });
      res.end('Token exchange failed: ' + err.message);
    }

  } else if (parsed.pathname === '/agent-token' && req.method === 'POST') {
    let body = '';
    req.on('data', (chunk) => body += chunk);
    req.on('end', async () => {
      try {
        const params = JSON.parse(body);
        const result = await makeTokenRequest(params.tokenEndpoint, {
          grant_type: 'client_credentials',
          client_id: params.agentClientId,
          client_secret: params.agentClientSecret,
        });
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify(result));
      } catch (err) {
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: err.message }));
      }
    });

  } else if (parsed.pathname === '/exchange' && req.method === 'POST') {
    let body = '';
    req.on('data', (chunk) => body += chunk);
    req.on('end', async () => {
      try {
        const params = JSON.parse(body);
        const exchangeBody = {
          grant_type: 'urn:ietf:params:oauth:grant-type:token-exchange',
          requested_token_type: 'urn:ietf:params:oauth:token-type:access_token',
          subject_token: params.subjectToken,
          subject_token_type: 'urn:ietf:params:oauth:token-type:access_token',
          actor_token: params.actorToken,
          actor_token_type: 'urn:ietf:params:oauth:token-type:access_token',
          client_id: params.agentClientId,
          client_secret: params.agentClientSecret,
        };
        if (params.scope) exchangeBody.scope = params.scope;
        const result = await makeTokenRequest(params.tokenEndpoint, exchangeBody);

        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify(result));
      } catch (err) {
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: err.message }));
      }
    });

  } else {
    let filePath = parsed.pathname === '/' ? '/index.html' : parsed.pathname;
    filePath = path.join(__dirname, 'public', filePath);
    const ext = path.extname(filePath);
    const mimeTypes = { '.html': 'text/html', '.css': 'text/css', '.js': 'application/javascript', '.json': 'application/json' };

    fs.readFile(filePath, (err, data) => {
      if (err) {
        res.writeHead(404, { 'Content-Type': 'text/plain' });
        res.end('Not found');
      } else {
        res.writeHead(200, { 'Content-Type': mimeTypes[ext] || 'application/octet-stream' });
        res.end(data);
      }
    });
  }
});

server.listen(PORT, () => {
  console.log(`\n  🔐 Token Exchange Demo\n  → http://localhost:${PORT}\n`);
});
