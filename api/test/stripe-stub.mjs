// Preloaded (NODE_OPTIONS=--import) into a server under test: sends the stripe library's calls to
// the local server at STRIPE_STUB_PORT instead of api.stripe.com. Everything else is untouched.
import http from 'node:http';
import https from 'node:https';
import { syncBuiltinESMExports } from 'node:module';

const real = https.request;
https.request = (options, ...rest) => options?.host === 'api.stripe.com'
  ? http.request({ ...options, host: '127.0.0.1', port: process.env.STRIPE_STUB_PORT, agent: undefined, ciphers: undefined }, ...rest)
  : real(options, ...rest);
syncBuiltinESMExports();
