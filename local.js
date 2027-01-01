const http = require('node:http');
const { handler } = require('./index');

function createServer() {
  return http.createServer(async (req, res) => {
    try {
      if (req.headers.host !== '127.0.0.1:' + req.socket.localPort || req.headers.origin) {
        res.writeHead(403).end();
        return;
      }
      const url = new URL(req.url, 'http://127.0.0.1');
      let body = '';
      req.setEncoding('utf8');
      for await (const chunk of req) {
        body += chunk;
        if (body.length > 65536) return res.writeHead(413).end();
      }
      const result = await handler({
        rawPath: url.pathname,
        requestContext: { http: { method: req.method } },
        queryStringParameters: Object.fromEntries(url.searchParams),
        body
      });
      res.writeHead(result.statusCode, result.headers).end(result.body);
    } catch {
      res.writeHead(400, { 'content-type': 'application/json' }).end('{"message":"Invalid request"}');
    }
  });
}
module.exports = createServer;
if (require.main === module) {
  if (!process.env.MONGODB_URI || process.env.DB_NAME !== 'user_service_test') {
    console.error('Configure MONGODB_URI and set DB_NAME to user_service_test.');
    process.exit(1);
  }
  createServer().listen(3001, '127.0.0.1', () => console.log('Listening at http://127.0.0.1:3001/users'));
}
