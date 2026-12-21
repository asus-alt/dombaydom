# Приёмник формы «Оставить контакты» (site-2026)

Статус на 16.12.2026: **форма и автосохранение работают, карточки копятся в SQLite на VPS. CRM и Telegram НЕ подключены.** CRM настраивают маркетологи — нужно связаться с ними и настроить связку сайта с CRM через вебхуки/API (внесено в ТЗ v3 и план продаж); вторая точка после CRM — дубликат в Telegram. Это только записанный план, не реализованная интеграция.

## Что происходит

- На главной `concepts/main-showcase.html` справа после первого экрана появляется плашка «Оставить контакты». На телефоне — круглая кнопка внизу справа.
- Клик открывает форму: «Как к вам обращаться» (необязательно) и «Телефон» (обязательно), кнопка «Оставить контакты».
- Через 800 мс после последнего ввода, при уходе с поля (`blur`) и при уходе со страницы (`visibilitychange`/`pagehide`, через `navigator.sendBeacon`) уходит снимок введённых данных.
- У каждого визита в `sessionStorage` свой `session_id`. Все снимки обновляют одну строку `lead_cards`; количество снимков — в `snapshots`. Черновик остаётся `draft`.
- Нажатие «Оставить контакты» проверяет телефон: по умолчанию в поле уже стоит «+7» (семёрку можно стереть и ввести другой код страны). Для +7 нужно 11 цифр, для других кодов — от 8 до 15 цифр; российские номера без плюса (10 цифр или 8+10) тоже принимаются. Затем `POST .../submit`, карточка того же `session_id` становится `submitted`. Повторный submit идемпотентен.
- При закрытии вкладки/уходе последний ввод уходит через `sendBeacon` с типом `text/plain;charset=utf-8` (простой CORS-запрос без preflight; JSON внутри). Сервер принимает `application/json` и `text/plain` с JSON.
- `sendBeacon` не используется для «конвертации»: статус `submitted` ставит только явное нажатие кнопки.

## Куда пишутся данные

- VPS (45.129.2.192): `/var/lib/dombay-leads/leads.sqlite` (WAL). Права только у системного пользователя `dombay-leads`.
- Код на VPS: `/opt/dombay-leads/lead_capture.py`; systemd-юнит `dombay-leads`; nginx проксирует `https://rdevlp.ru/dombaydom/api/lead/*` на `127.0.0.1:8099`.
- GitHub Pages (https://asus-alt.github.io/dombaydom/) использует тот же API по абсолютному адресу из `<meta name="dw-leads-api">` (CORS-разрешены rdevlp.ru, www.rdevlp.ru, asus-alt.github.io и http://45.129.2.192).
- Всё, что пришло, лежит только в этой базе; писем, бота, вебхука и записей в CRM нет. Никто автоматически не узнаёт о новой карточке.

## Таблица `lead_cards` (главные поля)

`id`, `session_id` (уникальный), `status` (`draft`/`submitted`), `created_at`, `updated_at`, `first_seen`, `last_seen`, `submitted_at`, `name`, `phone_raw`, `phone_digits`, `phone_normalized` (`+` и цифры только для полного номера: `+7XXXXXXXXXX` или международный номер с другим кодом страны), `phone_complete`, `page`, `referrer`, `utm_source`, `utm_medium`, `utm_campaign`, `utm_content`, `utm_term`, `elapsed_ms`, `snapshots`, `last_reason` (`input`/`blur`/`open`/`hidden`/`pagehide`/`submit`/`queued`), `source`, `ip`, `user_agent`, `viewport`, `notice_shown`, `consent`.

Срок хранения: **старые черновики (`draft`) старше 90 дней удаляются автоматически** (проверка при старте и раз в 6 часов). Отправленные заявки автоматически не удаляются. Срок задаётся `DW_LEADS_DRAFT_RETENTION_DAYS` (0 — отключить).

## API

База: `/dombaydom/api/lead`.

| Метод | Путь | Назначение |
|---|---|---|
| POST | `/snapshot` | Черновик. Тело JSON: `session_id`, `name`, `phone`, `page`, `referrer`, UTM-поля, `elapsed_ms`, `viewport`, `reason`, `source`, `notice_shown`. Один `session_id` = одна карточка. Пустые имя+телефон игнорируются. |
| POST | `/submit` | Заявка. Те же поля + `consent:true`. Телефон обязателен и полный. Повторный submit того же `session_id` идемпотентен. |
| GET | `/health` | `ok`, `storage`, счётчики карточек, `integrations:{crm:false,telegram:false}`, `delivery:"stored_only"`, `draft_retention_days`. Без персональных данных. |
| OPTIONS | любой из путей | CORS-preflight только для разрешённых Origin. |

Есть honeypot-поле `website` (если заполнено — 200 `ignored`, в базу не пишем). Лимит — 300 POST с одного IP за 10 минут (in-memory). Максимальное тело — 16 КБ. CORS-Origin сверяется по белому списку; запрос без Origin (curl) допускается.

### Как посмотреть карточки (пока вручную)

На VPS:

```bash
sudo -u dombay-leads python3 - <<'PY'
import sqlite3, json
con = sqlite3.connect("/var/lib/dombay-leads/leads.sqlite")
con.row_factory = sqlite3.Row
for row in con.execute("SELECT id, status, created_at, name, phone_raw, page, utm_source, snapshots FROM lead_cards ORDER BY id DESC LIMIT 50"):
    print(dict(row))
PY
```

До подключения CRM/Telegram заявки не пересылаются и уведомлений нет. Не публиковать сырую базу и телефоны в открытых отчётах.

## Развёртывание

1. `site-2026/server/lead_capture.py` лежит в `github-export/server/lead_capture.py`.
2. GitHub Actions `.github/workflows/deploy-vps.yml` при ручном запуске копирует код и конфиги на VPS, создаёт системного пользователя и каталоги, ставит/перезапускает `dombay-leads`, подключает nginx-сниппет (однократно добавляет `include` в `/etc/nginx/snippets/rdevlp-common.conf`), проверяет `nginx -t`, перезагружает nginx и проверяет `/health`.
3. nginx-сниппет лежит в `server/dombay-leads.nginx.conf`, systemd-юнит — `server/dombay-leads.service`.
4. При откате кода VPS-сервис можно не удалять: он автономен и не влияет на статичные страницы, но форма без API покажет ошибку только при нажатии «Оставить контакты»; черновики тихо не сохранятся. Для полного отката вернуть предыдущий коммит и удалить/отключить сервис при необходимости.

## Проверки

- `python -m unittest -v test_lead_capture.py` (в `site-2026/server`) — контракт API: склейка снимков, submit, валидация, honeypot, CORS, health.
- `node tools/_lead_check.mjs` — сквозной браузерный прогон локально с временной SQLite: 42 проверки (десктоп 1440×1000, 390×844, 320×568; первый экран, меню, футер, фокус, ошибки, debounce, blur, sendBeacon при уходе, success, reload).
- `node tools/_lead_check.mjs --live --url=... --prefix=vps` — проверка на живом адресе (создаёт тестовую карточку; после проверки удалить её вручную).
- Старые регрессии: `node tools/_main_fixes_check.mjs` (50/0), `node tools/_hero_phone_check.mjs` (156/0), `node tools/_menus_check.mjs` (70/0).
