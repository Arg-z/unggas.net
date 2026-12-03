import http.client
from pathlib import Path
import subprocess
import tempfile
import time
import unittest


class NginxSecurity(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        source = Path(__file__).resolve().parents[1] / 'nginx'
        cls.directory = tempfile.TemporaryDirectory(dir='/scratch')
        root = Path(cls.directory.name)
        (root / 'ok.html').write_text('<!doctype html><title>Fixture</title>')
        site = (source / 'unggas.net.conf').read_text()
        marker = '    location ~* ^/internal(?:/|$) {'
        assert site.count(marker) == 1
        internal = site[site.index(marker):].split('\n    }', 1)[0] + '\n    }'
        internal = '\n'.join(line for line in internal.splitlines() if not line.strip().startswith('proxy_'))
        internal = internal.replace('\n    }', '\n        try_files /missing =401;\n    }')
        limits = (source / 'ratelimit-unggas.conf').read_text()
        # Substitute only the peer input so trusted-proxy branches can be tested offline.
        limits = limits.replace('geo $unggas_cloudflare_peer {', 'geo $arg_peer $unggas_cloudflare_peer {')
        config = root / 'nginx.conf'
        config.write_text(
            f'pid {root}/nginx.pid;\nerror_log {root}/error.log warn;\n'
            'worker_processes 1;\nevents { worker_connections 64; }\nhttp {\n'
            + ''.join(f'{kind}_temp_path {root}/{kind};\n' for kind in ['client_body', 'proxy', 'fastcgi', 'uwsgi', 'scgi'])
            + limits
            + f'\naccess_log off;\nserver {{ listen 127.0.0.1:18080; root {root};\n'
            + f'include {source}/security-headers.conf;\n'
            + internal
            + '\nlocation = /client-key { return 200 "$unggas_client_ip"; }\n'
            + 'location = /forbidden { deny all; }\n'
            + 'location = /missing { try_files /missing =404; }\n'
            + 'location / { try_files /ok.html =404; }\n}\n}\n'
        )
        command = ['/usr/sbin/nginx', '-p', str(root) + '/', '-c', str(config)]
        validation = subprocess.run(command + ['-t'], capture_output=True, timeout=5)
        if validation.returncode:
            raise RuntimeError(validation.stderr.decode())
        cls.process = subprocess.Popen(command + ['-g', 'daemon off;'], stdout=subprocess.DEVNULL, stderr=subprocess.PIPE)
        for _ in range(50):
            try:
                cls.request('/')
                break
            except OSError:
                time.sleep(0.05)
        else:
            raise RuntimeError('Fixture did not start')

    @classmethod
    def tearDownClass(cls):
        cls.process.terminate()
        cls.process.communicate(timeout=5)
        cls.directory.cleanup()

    @staticmethod
    def request(path, method='GET', headers=None):
        connection = http.client.HTTPConnection('127.0.0.1', 18080, timeout=2)
        try:
            connection.request(method, path, headers=headers or {})
            response = connection.getresponse()
            return response.status, dict(response.getheaders()), response.read().decode()
        finally:
            connection.close()

    def test_1_proxy_identity(self):
        for peer in ['', '127.0.0.1', '100.64.0.2', '203.0.113.1']:
            for ip in ['', '198.51.100.1']:
                headers = {'CF-Connecting-IP': ip} if ip else {}
                status, _, key = self.request('/client-key?peer=' + peer, headers=headers)
                self.assertEqual(status, 200)
                self.assertEqual(key, '127.0.0.1')
        for peer in ['173.245.48.1', '2606:4700::1']:
            for ip in ['198.51.100.2', '2001:db8::2']:
                _, _, key = self.request('/client-key?peer=' + peer, headers={'CF-Connecting-IP': ip})
                self.assertEqual(key, ip)
            _, _, key = self.request('/client-key?peer=' + peer)
            self.assertEqual(key, '127.0.0.1')

    def test_2_case_variants_share_limits(self):
        headers = {'CF-Connecting-IP': '198.51.100.10'}
        peer = '?peer=173.245.48.1'
        paths = ['/internal', '/INTERNAL', '/Internal', '/iNtErNaL/price', '/internal/article', '/%69nternal', '//internal', '/internal/../INTERNAL']
        self.assertEqual(self.request(paths[0] + peer, headers=headers)[0], 401)
        for _ in range(8):
            self.request(paths[0] + peer, headers=headers)
        for path in paths:
            for method in ['GET', 'POST', 'HEAD', 'OPTIONS']:
                self.assertEqual(self.request(path + peer, method, headers)[0], 429, (path, method))
        other = {'CF-Connecting-IP': '198.51.100.11'}
        status, response_headers, _ = self.request('/internal' + peer, headers=other)
        self.assertEqual(status, 401)
        self.assertEqual(response_headers['X-Frame-Options'], 'DENY')
        self.assertIn("script-src 'self'", response_headers['Content-Security-Policy'])
        self.assertEqual(self.request('/internal-news' + peer, headers=headers)[0], 200)

    def test_3_direct_requests_cannot_rotate_header(self):
        self.assertEqual(self.request('/INTERNAL')[0], 401)
        for i in range(12):
            self.request('/INTERNAL', headers={'CF-Connecting-IP': f'198.51.100.{i + 20}'})
        self.assertEqual(self.request('/internal')[0], 429)
        self.assertEqual(self.request('/Internal', headers={'CF-Connecting-IP': '203.0.113.99'})[0], 429)
        self.assertEqual(self.request('/')[0], 200)

    def test_4_csp_and_error_headers(self):
        for path, expected in [('/', 200), ('/forbidden', 403), ('/missing', 404), ('/INTERNAL', 429)]:
            status, headers, _ = self.request(path)
            self.assertEqual(status, expected)
            policy = headers['Content-Security-Policy']
            self.assertNotIn('unsafe-inline', policy)
            self.assertIn("script-src 'self'", policy)
            self.assertIn("style-src 'self'", policy)
            self.assertIn("form-action 'self'", policy)
            self.assertEqual(headers['X-Frame-Options'], 'DENY')


if __name__ == '__main__':
    unittest.main(verbosity=2)
