from pathlib import Path
from datetime import datetime
import subprocess
p=Path('/etc/nginx/sites-available/unggas.net')
old=p.read_text()
backup=p.with_name('unggas.net.portal-backup-'+datetime.now().strftime('%Y%m%d%H%M%S'))
backup.write_text(old)
start=old.index('    location = / {',old.index('listen 443 ssl'))
end=old.index('\n}',start)
new=old[:start]+'''    location / {
        proxy_pass http://127.0.0.1:3020;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_read_timeout 30s;
    }
'''+old[end:]
p.write_text(new)
r=subprocess.run(['nginx','-t'])
if r.returncode:
    p.write_text(old)
    raise SystemExit('Invalid nginx config; restored original')
subprocess.run(['systemctl','reload','nginx'],check=True)
print('Activated portal; previous vhost saved:',backup)
