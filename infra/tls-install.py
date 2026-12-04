#!/usr/bin/env python3
"""Install owner-obtained certificates; never obtains a domain or contacts a CA."""
import argparse
import os
from pathlib import Path
import subprocess
from urllib.parse import urlsplit
import ops


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    for name in ('env','certificate','key'): parser.add_argument('--'+name,type=Path,required=True)
    args=parser.parse_args();deployment=ops.Deployment(args.env)
    certificate=args.certificate.resolve();key=args.key.resolve()
    domain=urlsplit(deployment.values['SITE_URL']).hostname
    subprocess.run(['openssl','x509','-in',str(certificate),'-noout','-checkend','604800','-checkhost',domain],check=True)
    public=subprocess.check_output(['openssl','x509','-in',str(certificate),'-pubkey','-noout'])
    private_public=subprocess.check_output(['openssl','pkey','-in',str(key),'-pubout'])
    if public!=private_public: raise ValueError('Certificate and private key do not match')
    previous={}
    for name,source in (('fullchain.pem',certificate),('privkey.pem',key)):
        target=deployment.directory/'tls'/name;previous[name]=target.read_bytes() if target.exists() else None
        temporary=target.with_suffix('.partial');temporary.write_bytes(source.read_bytes());temporary.chmod(0o600);temporary.replace(target)
    # On initial bootstrap there is no proxy yet. Renewal reloads only after syntax validation.
    if deployment.compose('ps','--status','running','-q','proxy',capture_output=True,text=True).stdout.strip():
        try:
            deployment.compose('exec','-T','proxy','nginx','-t')
            deployment.compose('exec','-T','proxy','nginx','-s','reload')
        except subprocess.CalledProcessError:
            for name,data in previous.items():
                if data is not None: (deployment.directory/'tls'/name).write_bytes(data)
            raise
    print('TLS certificate installed; no public deployment performed')


if __name__=='__main__':
    os.umask(0o077);main()
