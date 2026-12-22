#!/usr/bin/env bash
# Yangi kompaniya: alohida baza, Redis, api, worker, beat va zaxira (o'z docker compose loyihasi).
#
#   deploy/new-company.sh <nom> <domen> <soha>
#   deploy/new-company.sh uycrm uycrm-api.savdoapp.uz uy
#
# nom   — lotin kichik harf va raqam (2–20), compose loyihasi, baza va volume nomi bo'ladi
# domen — shu kompaniya backendi ulanadigan domen
# soha  — uy | kurs | umumiy
#
# Nima qiladi:
#   1. .env.<nom> yaratadi (kalit va baza paroli shu yerda tasodifiy, faqat shu faylda; chmod 600).
#      Fayl bor bo'lsa — qayta ishlatadi (skriptni xavfsiz qayta ishga tushirish mumkin).
#   2. Umumiy "savdo-proxy" tarmog'ini yaratadi (bo'lmasa) va stack'ni ko'taradi.
#   3. Baza bo'sh bo'lsa: setup_company — soha shabloni va birinchi ROP (parol so'raladi, hech qayerga yozilmaydi).
#   4. deploy/proxy/sites/<nom>.caddy yozadi; Caddy ishlab tursa — qayta o'qitadi (domen darhol ulanadi).
#
# Asosiy kompaniyaga (docker-compose.prod.yml + .env.prod) TEGMAYDI: boshqa loyiha nomi, boshqa volume,
# boshqa image, boshqa env fayl, zaxira ./backups/<nom>. 80/443 portlarni ham olmaydi — nginx faqat
# savdo-proxy tarmog'ida (<nom>-web), api 127.0.0.1:<port> da. Domen: docs/MULTI_COMPANY.md.
set -euo pipefail

die() { echo "XATO: $*" >&2; exit 1; }

[ $# -eq 3 ] || die "foydalanish: $0 <nom> <domen> <soha>   (masalan: $0 uycrm uycrm-api.savdoapp.uz uy)"
NOM=$1 DOMEN=$2 SOHA=$3

[[ $NOM =~ ^[a-z][a-z0-9]{1,19}$ ]] || die "nom: lotin kichik harf va raqam, 2–20 belgi, harf bilan boshlanadi"
[[ $DOMEN =~ ^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$ ]] || die "domen noto'g'ri: $DOMEN"
case $SOHA in uy|kurs|umumiy) ;; *) die "soha: uy, kurs yoki umumiy" ;; esac

cd "$(dirname "$0")/.."
[ -f docker-compose.prod.yml ] && [ -f docker-compose.company.yml ] && [ -f .env.prod.example ] \
  || die "skriptni uy-crm repozitoriyasi ichidan ishga tushiring"

# docker-compose.proxy.yml dagi "!reset" 2.24 dan beri bor.
CV=$(docker compose version --short 2>/dev/null | sed 's/^v//') || die "docker compose topilmadi"
[ "$(printf '%s\n2.24.0\n' "$CV" | sort -V | head -1)" = 2.24.0 ] || die "docker compose $CV eski, 2.24+ kerak"

# Asosiy kompaniya loyihasi papka nomi bilan ishlaydi (masalan uy-crm) — u bilan to'qnashmaslik kerak.
# Compose nomni kichik harfga o'tkazadi va [a-z0-9_-] dan boshqasini olib tashlaydi.
MAIN_PROJECT=$(basename "$PWD" | tr '[:upper:]' '[:lower:]' | tr -cd 'a-z0-9_-')
case $NOM in "$MAIN_PROJECT"|prod|main) die "'$NOM' nomi band (asosiy kompaniya loyihasi)" ;; esac

ENV_FILE=.env.$NOM
compose() {
  docker compose -p "$NOM" -f docker-compose.prod.yml -f docker-compose.proxy.yml -f docker-compose.company.yml \
    --env-file "$ENV_FILE" "$@"
}

# Bo'sh port: boshqa kompaniyalar band qilganidan keyingisi, 8101 dan boshlab.
free_port() {
  local port=8101 used
  used=$(cat .env.* 2>/dev/null | sed -n 's/^API_PORT=//p' | sort -n | tail -1 || true)
  [ -n "$used" ] && port=$((used + 1))
  while command -v ss >/dev/null && ss -ltn | awk '{print $4}' | grep -q ":$port\$"; do port=$((port + 1)); done
  echo "$port"
}

secret() { openssl rand -hex 32; }

if [ -f "$ENV_FILE" ]; then
  echo "• $ENV_FILE bor — qayta ishlatiladi"
  grep -q "^COMPANY=$NOM\$" "$ENV_FILE" || die "$ENV_FILE boshqa kompaniyaga tegishli (COMPANY=$NOM emas)"
else
  # Env fayl yo'q-u, baza volume'i bor — eski ma'lumot ustiga yozmaymiz.
  if docker volume inspect "${NOM}_pgdata" >/dev/null 2>&1; then
    die "${NOM}_pgdata volume bor, lekin $ENV_FILE yo'q. Eski kompaniya bo'lishi mumkin — qo'lda tekshiring."
  fi
  command -v openssl >/dev/null || die "openssl kerak"
  PORT=$(free_port)
  umask 077
  # Namunadagi kalitlar shu qiymatlar bilan almashtiriladi, qolganlari (Telegram, Meta...) bo'sh qoladi.
  awk -v nom="$NOM" -v domen="$DOMEN" -v port="$PORT" -v key="$(secret)" -v dbpass="$(secret)" '
    BEGIN {
      v["SERVER_NAME"] = domen; v["DJANGO_ALLOWED_HOSTS"] = domen; v["DJANGO_CSRF_TRUSTED_ORIGINS"] = "https://" domen
      v["DJANGO_SECRET_KEY"] = key; v["POSTGRES_DB"] = nom; v["POSTGRES_USER"] = nom; v["POSTGRES_PASSWORD"] = dbpass
      v["GUNICORN_WORKERS"] = 2; v["CELERY_CONCURRENCY"] = 1
      # Caddy, nginx: mijoz manzili X-Forwarded-For oxiridan ikkinchi (oldida Vercel turgan kompaniyada 3)
      v["DJANGO_NUM_PROXIES"] = 2
      v["COMPANY"] = nom; v["API_PORT"] = port; v["API_IMAGE"] = "uycrm-api-" nom
      v["APP_ENV_FILE"] = ".env." nom; v["BACKUP_DIR"] = "./backups/" nom
    }
    /^[A-Z_]+=/ { k = substr($0, 1, index($0, "=") - 1); if (k in v) { print k "=" v[k]; seen[k] = 1; next } }
    { print }
    END {
      print ""; print "# --- Kompaniya stack (deploy/new-company.sh) ---"
      n = split("DJANGO_NUM_PROXIES COMPANY API_PORT API_IMAGE APP_ENV_FILE BACKUP_DIR", order, " ")
      for (i = 1; i <= n; i++) if (!(order[i] in seen)) print order[i] "=" v[order[i]]
    }' .env.prod.example > "$ENV_FILE.tmp"
  sed -i.bak "1s|.*|# $NOM kompaniyasi ($SOHA). Maxfiy — gitga tushmaydi. Yaratildi: $(date +%F)|" "$ENV_FILE.tmp"
  rm -f "$ENV_FILE.tmp.bak"
  mv "$ENV_FILE.tmp" "$ENV_FILE"
  chmod 600 "$ENV_FILE"
  umask 022
  echo "• $ENV_FILE yaratildi (api: 127.0.0.1:$PORT)"
fi

docker network inspect savdo-proxy >/dev/null 2>&1 || { docker network create savdo-proxy >/dev/null; echo "• savdo-proxy tarmog'i yaratildi"; }
mkdir -p "backups/$NOM"

echo "• $NOM stack'i ko'tarilmoqda..."
compose up -d --build

echo -n "• api tayyor bo'lishini kutyapman"
for _ in $(seq 60); do
  state=$(docker inspect -f '{{.State.Health.Status}}' "$(compose ps -q api)" 2>/dev/null || echo "")
  [ "$state" = healthy ] && break
  echo -n "."; sleep 3
done
echo
[ "$state" = healthy ] || die "api tayyor bo'lmadi. Loglar: docker compose -p $NOM logs migrate api"

rc=0
compose exec -T api python manage.py shell -c \
  "import sys; from apps.configurator.services import company_is_empty; sys.exit(0 if company_is_empty() else 3)" </dev/null || rc=$?
if [ "$rc" -eq 0 ]; then
  read -rp "ROP logini: " ROP || die "ROP logini kiritilmadi"
  [ -n "$ROP" ] || die "ROP logini bo'sh"
  read -rp "ROP ismi (ixtiyoriy): " ISM || ISM=""
  compose exec api python manage.py setup_company --soha "$SOHA" --rop "$ROP" --ism "$ISM"
elif [ "$rc" -eq 3 ]; then
  echo "• Baza allaqachon tayyor — setup_company o'tkazib yuborildi"
else
  die "bazani tekshirib bo'lmadi (kod $rc)"
fi

# Caddy sayti: domen -> shu kompaniya nginx'i. Fayl bor bo'lsa tegilmaydi (qo'lda o'zgartirilgan bo'lishi mumkin).
SITE=deploy/proxy/sites/$NOM.caddy
if [ ! -f "$SITE" ]; then
  printf '%s {\n\tencode zstd gzip\n\treverse_proxy %s-web:80\n}\n' "$DOMEN" "$NOM" > "$SITE"
  echo "• $SITE yozildi"
fi
if [ -n "$(docker compose -p savdo-proxy ps -q caddy 2>/dev/null)" ]; then
  docker compose -p savdo-proxy exec -T caddy caddy reload --config /etc/caddy/Caddyfile </dev/null \
    && echo "• Caddy qayta o'qidi: https://$DOMEN" || echo "OGOH: Caddy qayta o'qimadi — $SITE ni tekshiring" >&2
else
  echo "• Caddy hali ishlamayapti — domen proksi yoqilgach ulanadi (docs/PROXY_PLAN.md)"
fi

PORT=$(sed -n 's/^API_PORT=//p' "$ENV_FILE")
cat <<EOF

Tayyor: $NOM ($SOHA)
  api:      http://127.0.0.1:$PORT  (tarmoqda: $NOM-api:8000, savdo-proxy)
  tekshir:  curl -H 'Host: $DOMEN' http://127.0.0.1:$PORT/api/health/
  loglar:   docker compose -p $NOM -f docker-compose.prod.yml -f docker-compose.proxy.yml -f docker-compose.company.yml --env-file $ENV_FILE logs -f api
  yangilash: git pull && $0 $NOM $DOMEN $SOHA

CRM sahifasi ham shu domenda ochiladi: https://$DOMEN (DNS: A yozuv shu serverga)
EOF
