const dns = require('node:dns');
const https = require('node:https');
const { BlockList, isIP } = require('node:net');

const blocked = new BlockList();
for (const [address, prefix] of [
  ['0.0.0.0', 8],
  ['10.0.0.0', 8],
  ['100.64.0.0', 10],
  ['127.0.0.0', 8],
  ['169.254.0.0', 16],
  ['172.16.0.0', 12],
  ['192.0.0.0', 24],
  ['192.0.2.0', 24],
  ['192.88.99.0', 24],
  ['192.168.0.0', 16],
  ['198.18.0.0', 15],
  ['198.51.100.0', 24],
  ['203.0.113.0', 24],
  ['224.0.0.0', 4],
  ['240.0.0.0', 4]
])
  blocked.addSubnet(address, prefix, 'ipv4');
for (const [address, prefix] of [
  ['2001::', 23],
  ['2001:db8::', 32],
  ['2002::', 16],
  ['3fff::', 20]
]) {
  blocked.addSubnet(address, prefix, 'ipv6');
}
const globalIPv6 = new BlockList();
globalIPv6.addSubnet('2000::', 3, 'ipv6');

function isPublicAddress(address) {
  const family = isIP(address);
  if (family === 4) return !blocked.check(address, 'ipv4');
  return family === 6 && globalIPv6.check(address, 'ipv6') && !blocked.check(address, 'ipv6');
}

function publicLookup(hostname, options, callback) {
  dns.lookup(hostname, { all: true, verbatim: true }, (error, addresses) => {
    if (error) return callback(error);
    if (!addresses.length || addresses.some(({ address }) => !isPublicAddress(address))) {
      return callback(new Error('Alamat sumber bukan jaringan publik'));
    }
    const selected = options.family ? addresses.filter((a) => a.family === options.family) : addresses;
    if (!selected.length) return callback(new Error('Alamat sumber tidak tersedia'));
    if (options.all) return callback(null, selected);
    callback(null, selected[0].address, selected[0].family);
  });
}

function checkURL(value, allowedHosts, allowSubdomains) {
  const url = new URL(value);
  if (
    url.protocol !== 'https:' ||
    url.username ||
    url.password ||
    url.port ||
    isIP(url.hostname.replace(/^\[|\]$/g, '')) ||
    !allowedHosts.some((host) => url.hostname === host || (allowSubdomains && url.hostname.endsWith('.' + host)))
  )
    throw new Error('Tujuan sumber tidak diizinkan');
  return url;
}

function readResponse(url, signal, maxBytes) {
  return new Promise((resolve, reject) => {
    const request = https.get(
      url,
      {
        signal,
        agent: false,
        lookup: publicLookup,
        headers: {
          'User-Agent': 'unggas.net/1.0',
          Accept: 'application/rss+xml, application/atom+xml, application/xml, text/xml, text/html, application/json;q=0.9, */*;q=0.5',
          'Accept-Encoding': 'identity'
        }
      },
      (response) => {
        response.on('error', reject);
        if ([301, 302, 303, 307, 308].includes(response.statusCode)) {
          const location = response.headers.location;
          response.destroy();
          if (!location) return reject(new Error('Redirect sumber tanpa tujuan'));
          return resolve({ redirect: location });
        }
        if (response.statusCode < 200 || response.statusCode >= 300) {
          response.destroy();
          return reject(new Error('HTTP ' + response.statusCode));
        }
        const encoding = response.headers['content-encoding'];
        if (encoding && encoding.toLowerCase() !== 'identity') {
          response.destroy();
          return reject(new Error('Respons sumber harus tanpa kompresi'));
        }
        const length = response.headers['content-length'];
        if (length !== undefined && (!/^\d+$/.test(length) || Number(length) > maxBytes)) {
          response.destroy();
          return reject(new Error('Respons sumber melebihi batas ukuran'));
        }
        const chunks = [];
        let bytes = 0;
        response.on('aborted', () => reject(new Error('Respons sumber terputus')));
        response.on('data', (chunk) => {
          bytes += chunk.length;
          if (bytes > maxBytes) {
            reject(new Error('Respons sumber melebihi batas ukuran'));
            return response.destroy();
          }
          chunks.push(chunk);
        });
        response.on('end', () => resolve({ body: Buffer.concat(chunks), url: url.href }));
      }
    );
    request.on('error', reject);
  });
}

async function fetchResource(
  value,
  { allowedHosts, allowSubdomains = false, maxBytes = 2 * 1024 * 1024, timeoutMs = 25000, maxRedirects = 3 } = {}
) {
  const initial = new URL(value);
  if (!allowedHosts) {
    const host = initial.hostname.replace(/^www\./, '');
    allowedHosts = [host, 'www.' + host];
  }
  const signal = AbortSignal.timeout(timeoutMs);
  let url = checkURL(initial, allowedHosts, allowSubdomains);
  for (let redirects = 0; redirects <= maxRedirects; redirects++) {
    const response = await readResponse(url, signal, maxBytes);
    if (!response.redirect) return response;
    url = checkURL(new URL(response.redirect, url), allowedHosts, allowSubdomains);
  }
  throw new Error('Batas redirect sumber terlampaui');
}

async function fetchText(value, options) {
  return (await fetchDocument(value, options)).text;
}

async function fetchDocument(value, options) {
  const { body, url } = await fetchResource(value, options);
  return { text: body.toString('utf8'), url };
}

async function fetchBytes(value, options) {
  return (await fetchResource(value, options)).body;
}

module.exports = { fetchDocument, fetchText, fetchBytes, isPublicAddress, publicLookup };
