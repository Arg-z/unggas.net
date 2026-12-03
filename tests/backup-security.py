from pathlib import Path
import os
import subprocess

import tempfile
root=Path(tempfile.mkdtemp(prefix='backup-security-'))
binpath=root/'bin';binpath.mkdir()
backups=root/'backups';backups.mkdir()
source=(Path(__file__).resolve().parents[1] / 'backup.sh').read_text()
needle='dir=/home/ubuntu/unggas-portal/backups'
assert source.count(needle)==1
script=root/'backup.sh';script.write_text(source.replace(needle,'dir='+str(backups)))
docker=binpath/'docker'
env={'PATH':str(binpath)+':/usr/bin:/bin','HOME':'/scratch','TMPDIR':'/scratch'}
def run(content):
 docker.write_text('#!/bin/sh\n'+content+'\n');docker.chmod(0o700)
 return subprocess.run(['/bin/sh',str(script)],env=env,capture_output=True,timeout=5)
r=run("printf 'GOOD-DUMMY-DUMP'");assert r.returncode==0,r.stderr
files=list(backups.glob('portal-*.dump'));assert len(files)==1
final=files[0];assert final.read_text()=='GOOD-DUMMY-DUMP'
assert final.stat().st_mode & 0o777==0o600
r=run("printf 'PARTIAL'; exit 1");assert r.returncode!=0
assert final.read_text()=='GOOD-DUMMY-DUMP'
assert not list(backups.glob('.portal-*.tmp'))
print('PASS: failed backup preserves prior complete daily dump and cleans temporary file')
r=run('exit 0');assert r.returncode!=0
assert final.read_text()=='GOOD-DUMMY-DUMP'
print('PASS: empty successful command cannot replace complete daily dump')
import fcntl
with (backups/'.backup.lock').open('wb') as lock:
 fcntl.flock(lock,fcntl.LOCK_EX|fcntl.LOCK_NB)
 r=run("printf 'SHOULD-NOT-RUN'");assert r.returncode!=0
 assert final.read_text()=='GOOD-DUMMY-DUMP'
print('PASS: concurrent backup is rejected by lock')
r=run("printf 'NEW-GOOD-DUMMY-DUMP'");assert r.returncode==0,r.stderr
assert final.read_text()=='NEW-GOOD-DUMMY-DUMP'
print('PASS: complete nonempty backup is promoted atomically with mode0600')
