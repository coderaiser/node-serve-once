import {Buffer} from 'node:buffer';
import fs from 'node:fs';
import {test} from 'supertape';
import {tryCatch} from 'try-catch';
import {pullout} from 'pullout';
import {serveOnce} from '../lib/serve-once.js';

const __filename = import.meta.filename;

test('serve-once: no middleware', (t) => {
    const [e] = tryCatch(serveOnce);
    
    t.equal(e.message, 'middleware should be a function!');
    t.end();
});

test('serve-once: fetch: get', async (t) => {
    const middleware = () => (req, res) => {
        res.end('hello');
    };
    
    const {request} = serveOnce(middleware);
    const {body} = await request.get('/');
    
    t.equal(body, 'hello');
    t.end();
});

test('serve-once: fetch: head', async (t) => {
    const middleware = () => (req, res) => {
        res.end('hello');
    };
    
    const {request} = serveOnce(middleware);
    const response = await request.head('/');
    
    t.ok(response, 'should return response');
    t.end();
});

test('serve-once: fetch: put: string', async (t) => {
    const middleware = () => async (req, res) => {
        const data = await pullout(req, 'string');
        res.end(data);
    };
    
    const {request} = serveOnce(middleware);
    
    const {body} = await request.put('/', {
        body: 'hello',
    });
    
    t.equal(body, 'hello');
    t.end();
});

test('serve-once: fetch: put', async (t) => {
    const middleware = () => async (req, res) => {
        const data = await pullout(req, 'string');
        
        res.end(data);
    };
    
    const data = [1, 2];
    const {request} = serveOnce(middleware);
    
    const {body} = await request.put('/', {
        body: data,
    });
    
    const result = JSON.parse(body);
    
    t.deepEqual(result, data);
    t.end();
});

test('serve-once: fetch: get: json', async (t) => {
    const middleware = (config) => (req, res) => {
        res.end(JSON.stringify(config));
    };
    
    const {request} = serveOnce(middleware, {
        a: 1,
    });
    
    const options = {
        b: 2,
    };
    
    const {body} = await request.get('/', {
        options,
    });
    
    const result = JSON.parse(body);
    
    const expected = {
        a: 1,
        b: 2,
    };
    
    t.deepEqual(result, expected);
    t.end();
});

test('serve-once: fetch: status', async (t) => {
    const middleware = () => (req, res) => {
        res.end();
    };
    
    const {request} = serveOnce(middleware);
    const {status} = await request.get('/');
    
    t.equal(status, 200);
    t.end();
});

test('serve-once: fetch: type: stream', async (t) => {
    const middleware = () => (req, res) => {
        res.end('hello');
    };
    
    const {request} = serveOnce(middleware);
    
    const {body} = await request.get('/', {
        type: 'stream',
    });
    
    const result = await pullout(body, 'string');
    
    t.equal(result, 'hello');
    t.end();
});

test('serve-once: fetch: type: json: array', async (t) => {
    const middleware = () => (req, res) => {
        res.end('[1, 2]');
    };
    
    const {request} = serveOnce(middleware);
    
    const {body} = await request.get('/', {
        type: 'json',
    });
    
    const result = body;
    const expected = [1, 2];
    
    t.deepEqual(result, expected);
    t.end();
});

test('serve-once: fetch: type: buffer', async (t) => {
    const middleware = () => (req, res) => {
        res.end('a');
    };
    
    const {request} = serveOnce(middleware);
    
    const {body} = await request.get('/', {
        type: 'buffer',
    });
    
    t.deepEqual(body, Buffer.from('a'));
    t.end();
});

test('serve-once: fetch: headers', async (t) => {
    const middleware = () => (req, res) => {
        res.json(req.headers);
    };
    
    const {request} = serveOnce(middleware);
    
    const {body} = await request.get('/', {
        headers: {
            authorization: 'basic',
        },
        type: 'json',
    });
    
    const {authorization} = body;
    
    t.equal(authorization, 'basic');
    t.end();
});

test('serve-once: post', async (t) => {
    const middleware = () => async (req, res) => {
        if (req.method === 'POST') {
            const data = await pullout(req, 'string');
            res.end(data);
            
            return;
        }
        
        res.end('error');
    };
    
    const {request} = serveOnce(middleware);
    
    const {body} = await request.post('/', {
        body: 'ok',
    });
    
    t.equal(body, 'ok');
    t.end();
});

test('serve-once: fetch: put: stream', async (t) => {
    const middleware = () => async (req, res) => {
        const data = await pullout(req);
        res.send(data);
    };
    
    const {request} = serveOnce(middleware);
    
    const {body} = await request.put('/', {
        body: fs.createReadStream(__filename),
    });
    
    const data = fs.readFileSync(__filename, 'utf8');
    
    t.equal(body, data);
    t.end();
});

test('serve-once: serve: close: connection is still open', async (t) => {
    let onRequest;
    
    const requested = new Promise((resolve) => {
        onRequest = resolve;
    });
    
    const middleware = () => () => {
        onRequest();
    };
    
    const {serve} = serveOnce(middleware);
    const {port, close} = await serve();
    
    const pending = fetch(`http://127.0.0.1:${port}/`).catch(() => 'closed');
    
    await requested;
    
    const result = await Promise.race([
        close().then(() => 'closed'),
        new Promise((resolve) => setTimeout(resolve, 1000, 'timeout')),
    ]);
    
    await pending;
    
    t.equal(result, 'closed', 'should close server with open connections');
    t.end();
});
