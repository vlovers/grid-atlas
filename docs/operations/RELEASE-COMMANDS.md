# Команди для staging і production

Нічого з цього ще не виконано на справжньому сервері. Спершу весь список проходить staging, потім production. Пояснення: [production-контейнери](production-containers.md).

Позначки: `ENV` – `staging` або `production`; `SHA` – повний 40-символьний коміт із `main`; `SITE` – адреса сайту. Великими літерами записано те, що треба підставити.

## 0. Що готує власник

- Сервер x86 Linux: production – 4 vCPU, 8 ГБ пам'яті, 80 ГБ диска; staging – 2 vCPU, 4 ГБ. Краще два окремі сервери.
- Домен у Cloudflare.
- Два S3-сховища: приватне для копій, доступне для читання через HTTPS для фото. Ключ для копій не повинен мати права видалення, якщо сховище це дозволяє.
- HTTPS-адреса для сповіщень (Slack, Discord або інший webhook) і адреса зовнішнього сторожа.
- На сервері: Docker з Compose v2, Git, Python 3.11+, OpenSSL, curl, користувач `grid-atlas` із доступом до Docker.

## 1. Підготовка сервера, один раз

```sh
sudo install -d -o grid-atlas -g grid-atlas -m 750 /srv/grid-atlas /srv/grid-atlas/releases
sudo -iu grid-atlas
cd /srv/grid-atlas
git clone https://github.com/vlovers/grid-atlas.git repository
git -C repository worktree add --detach /srv/grid-atlas/releases/SHA SHA
cd releases/SHA
```

## 2. Конфігурація й секрети, один раз на середовище

```sh
# staging
python3 infra/ops.py init /srv/grid-atlas/staging --environment staging --project grid-atlas-staging \
  --site https://STAGING.DOMAIN --images ghcr.io/vlovers/grid-atlas
# production: без сховища копій команда відмовить
python3 infra/ops.py init /srv/grid-atlas/production --environment production --project grid-atlas-production \
  --site https://DOMAIN --images ghcr.io/vlovers/grid-atlas --offsite backups:BUCKET/grid-atlas
```

У `/srv/grid-atlas/ENV/config.env` (без паролів):

```ini
OFFSITE_REMOTE=backups:BUCKET/grid-atlas
MEDIA_REMOTE=media:PHOTO-BUCKET
MEDIA_ORIGIN=https://PHOTO-BUCKET-PUBLIC-ADDRESS
EDGE=cloudflare
```

Секрети вводяться зі стандартного вводу й не потрапляють в аргументи чи історію команд:

```sh
python3 infra/ops.py --env /srv/grid-atlas/ENV/config.env set-secret rclone_config < /PRIVATE/rclone.conf
python3 infra/ops.py --env /srv/grid-atlas/ENV/config.env set-secret alert_webhook   # вставити адресу, Ctrl-D
python3 infra/ops.py --env /srv/grid-atlas/ENV/config.env set-secret heartbeat_url   # вставити адресу, Ctrl-D
```

`rclone.conf` для S3-сумісного сховища; розділи `backups` і `media` мають різні ключі:

```ini
[backups]
type = s3
provider = Other
endpoint = https://S3-ENDPOINT
access_key_id = ...
secret_access_key = ...
no_check_bucket = true

[media]
type = s3
provider = Other
endpoint = https://S3-ENDPOINT
access_key_id = ...
secret_access_key = ...
no_check_bucket = true
```

## 3. Сертифікат

З Cloudflare найпростіше взяти Origin Certificate для домену (SSL/TLS → Origin Server) і режим **Full (strict)**. Без Cloudflare – certbot, як описано в [production-контейнерах](production-containers.md).

```sh
python3 infra/tls-install.py --env /srv/grid-atlas/ENV/config.env --certificate /PRIVATE/fullchain.pem --key /PRIVATE/privkey.pem
```

## 4. Cloudflare

| Налаштування | Значення |
|---|---|
| DNS | запис A на IPv4 сервера, проксі ввімкнено; без AAAA |
| SSL/TLS | Full (strict), мінімум TLS 1.2, Always Use HTTPS |
| Cache Rule 1 | шлях починається з `/_next/static/`, `/fonts/`, `/maps/`, `/circuit-layouts/`, `/media/`: Eligible for cache, Edge TTL «Use cache-control header» |
| Cache Rule 2 | решта: Bypass cache |
| Rocket Loader, Email Obfuscation | вимкнено: вони змінюють HTML і суперечать CSP |
| Cookies, Workers, Analytics-скрипти | не вмикати |
| Firewall сервера | порти 80 і 443 лише з діапазонів `infra/cloudflare-ips.txt`; SSH лише з адрес операторів |

`EDGE=cloudflare` змушує nginx відмовляти всім, хто прийшов повз Cloudflare, і рахувати ліміти за справжньою адресою читача. Перед релізом звірити діапазони:

```sh
{ curl -fsS https://www.cloudflare.com/ips-v4; echo; curl -fsS https://www.cloudflare.com/ips-v6; } | sort | diff - <(grep -v '^#' infra/cloudflare-ips.txt | sort)
```

## 5. Перший запуск

```sh
E=/srv/grid-atlas/ENV/config.env
python3 infra/ops.py --env $E validate
docker compose --env-file $E -f infra/compose.yaml --profile maintenance pull api web tools postgres
python3 infra/ops.py --env $E keygen
python3 infra/ops.py --env $E export-secrets --recipient age1ОСОБИСТИЙ-КЛЮЧ-ОПЕРАТОРА --output /srv/grid-atlas/ENV-secrets.age
# Забрати файл в офлайн-сховище. Без нього копії бази не розшифрувати після втрати сервера.
python3 infra/ops.py --env $E bootstrap
python3 infra/ops.py --env $E backup
python3 infra/ops.py --env $E restore-check
python3 infra/ops.py --env $E media-sync
```

`bootstrap` слухає лише `127.0.0.1`. Відкрити назовні можна тільки після приймання: `BIND_ADDRESS=0.0.0.0`, `ALLOW_PUBLIC_DEPLOYMENT=PUBLISH_AFTER_REDESIGN_APPROVAL` і правдивий `owner-release-gates.json` з цим `SHA`, далі `python3 infra/ops.py --env $E activate`.

Щотижнева перевірка відновлення:

```sh
sudo cp infra/systemd/grid-atlas-restore-check@.* /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now grid-atlas-restore-check@ENV.timer
```

Перевірка ззовні: змінні репозиторію `PUBLIC_SITE_URL=https://DOMAIN` і `UPTIME_ENABLED=true` вмикають `.github/workflows/uptime.yml`.

## 6. Приймання

```sh
curl -fsS SITE/api/ready
curl -sI SITE/uk | grep -i 'strict-transport\|content-security\|x-robots'   # x-robots лише на staging
curl -s -o /dev/null -w '%{http_code}\n' --resolve DOMAIN:443:SERVER-IP https://DOMAIN/uk   # з іншого комп'ютера, з EDGE=cloudflare: 403 або відмова firewall
python3 scripts/verify-encyclopedia-publication.py --production --web SITE --api SITE --requests-per-second 6 --output /PRIVATE/coverage.json
node scripts/load-pages.mjs https://STAGING.DOMAIN --visitors 40 --seconds 60 --i-own-this-host   # лише staging
```

Зупинити API на staging на три хвилини й переконатися, що сповіщення прийшло, а потім прийшло «Recovered»:

```sh
docker compose --env-file $E -f infra/compose.yaml stop api; sleep 180
docker compose --env-file $E -f infra/compose.yaml start api
```

## 7. Наступний випуск

```sh
git -C /srv/grid-atlas/repository fetch origin main
git -C /srv/grid-atlas/repository worktree add --detach /srv/grid-atlas/releases/SHA SHA
cd /srv/grid-atlas/releases/SHA
sed -i "s/^RELEASE_SHA=.*/RELEASE_SHA=SHA/" $E          # і новий SHA в owner-release-gates.json
docker compose --env-file $E -f infra/compose.yaml --profile maintenance pull api web tools postgres
python3 infra/ops.py --env $E media-sync                # фото раніше за сторінки, які на них посилаються
python3 infra/ops.py --env $E deploy                    # із новими міграціями: deploy --allow-migrations
python3 infra/ops.py --env $E upgrade-archive           # лише коли змінився випуск F1DB
```

## 8. Відкат

Запускати з каталогу **поточного** (невдалого) випуску.

| Що сталося | Команда |
|---|---|
| Поганий код, міграцій не було | `python3 infra/ops.py --env $E rollback` |
| Поганий випуск із новими міграціями | `python3 infra/ops.py --env $E rollback --with-database` |
| Погані дані після `upgrade-archive` | `restore ФАЙЛ grid_restore_РРРРММДД`, потім `promote-restore grid_restore_РРРРММДД` |

`rollback --with-database` повертає копію, зроблену перед цим deploy. Усе записане в базу пізніше лишається в `grid_replaced_<час>`; нічого не видаляється.

## 9. Планове обслуговування

```sh
python3 infra/ops.py --env $E status
python3 infra/ops.py --env $E restore-check
python3 infra/ops.py --env $E rotate-passwords          # після неї знову export-secrets
```
