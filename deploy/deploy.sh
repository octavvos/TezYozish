#!/bin/sh
# Serverda ishga tushadi: /usr/local/bin/tezyozish-deploy
# GitHub Actions deploy kaliti faqat shu skriptni ishga tushira oladi (authorized_keys: command=...).
set -eu

APP=/var/www/TezYozish
cd "$APP"

echo "==> Kodni yangilash"
git fetch -q origin main
git reset -q --hard origin/main
git log --oneline -1

echo "==> Kutubxonalar"
venv/bin/pip install -q -r requirements-prod.txt

set -a; . /etc/tezyozish.env; set +a

echo "==> Migratsiyalar va statik fayllar"
venv/bin/python manage.py migrate --noinput
venv/bin/python manage.py load_texts
venv/bin/python manage.py collectstatic --noinput | tail -1

chown -R www-data:www-data "$APP"

echo "==> Qayta ishga tushirish"
systemctl restart tezyozish
sleep 3
systemctl is-active tezyozish
curl -fsS -o /dev/null -w "health %{http_code}\n" -H "Host: tezyoz.bann.uz" http://127.0.0.1:8020/
