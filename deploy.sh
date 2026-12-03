set -eu
cd /home/ubuntu/unggas-portal
if [ ! -f .env ]; then
  umask 077
  node -e 'const fs=require("fs"),c=require("crypto"),p=c.randomBytes(32).toString("hex"),a=c.randomBytes(24).toString("hex"); fs.writeFileSync(".env",`DATABASE_URL=postgresql://unggas_portal:${p}@127.0.0.1:5435/unggas_portal\nADMIN_PASSWORD=${a}\n`); fs.writeFileSync("postgres.env",`POSTGRES_USER=unggas_portal\nPOSTGRES_DB=unggas_portal\nPOSTGRES_PASSWORD=${p}\n`);'
fi
if ! docker inspect unggas-portal-postgres >/dev/null 2>&1; then
  docker run -d --name unggas-portal-postgres --restart unless-stopped --memory 256m --env-file postgres.env -p 127.0.0.1:5435:5432 -v unggas-portal-data:/var/lib/postgresql/data postgres:16-alpine >/dev/null
fi
for i in $(seq 1 20); do docker exec unggas-portal-postgres pg_isready -U unggas_portal >/dev/null 2>&1 && break; sleep 1; done
node --check server.cjs
sudo cp unggas-portal.service /etc/systemd/system/unggas-portal.service
sudo systemctl daemon-reload
sudo systemctl enable --now unggas-portal.service
sudo systemctl restart unggas-portal.service
