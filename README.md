# OpenTracker

A free, local-first habit and goal tracker. This is an MVP verified in Chromium. Public hosting and physical-device installation have yet to be verified.

## Run locally

Serve the static app from a local HTTP server:

```sh
python3 -m http.server 4173 --bind 127.0.0.1 --directory app
```

Open [http://localhost:4173](http://localhost:4173). Use the same hostname and port each time to keep the same browser storage. Installation and offline use require a modern browser and HTTPS or localhost. Open Settings and wait for the offline-ready message on the first visit. Use your browser’s **Install app** or **Add to Home Screen** option.

## Features

- Today shows the habits due on the current local date. Each habit has a separate progress segment.
- Calendar shows history and monthly counts. Future dates do not contribute to statistics.
- Daily and weekday schedules are supported. Schedule changes and archiving take effect the next day, preserving earlier planned days and marks.
- Goals store the target, current value, unit, deadline and next step.
- Settings offers system, light and dark themes plus versioned JSON backups. Import previews the counts, then asks before replacing local data.

No account, server database, analytics, network-loaded assets or sync. Manrope and Space Grotesk are bundled with their OFL licenses. The app shell is cached for offline use. Habit records, goals and marks stay in browser storage. Browser data deletion or origin changes can make records inaccessible. Save an export before either. An installed iPhone web app may use separate storage.

The bounded v1 snapshot uses one localStorage key. Replacing that key is atomic. Writes are serialized across tabs when Web Locks is available. JSON files are limited to 2 MiB, with up to 500 habits and 500 goals. Imported values are validated and rendered as text. The service worker caches only the bundled app files. Bump its cache version whenever cached files change before publishing an update.

## Test

Node.js 22 or later:

```sh
npm test
```

Browser checklist — add a weekday habit and a goal, toggle a mark, reload after offline readiness, review calendar statistics, export and restore in a fresh profile, then try a malformed JSON file and verify that existing data is intact. Try both themes at narrow and wide sizes and use the keyboard to reach and operate controls.

## По-русски

OpenTracker — локальный трекер привычек и целей. Это рабочая версия MVP, проверенная в Chromium. Чтобы запустить её, выполните команду из раздела Run locally и откройте указанный адрес.

«Сегодня» показывает привычки по расписанию и прогресс. В «Календаре» можно открыть прошлые даты и посмотреть статистику месяца. Будущие даты в статистику не входят. Расписание можно менять, привычки можно архивировать. Изменения действуют со следующего дня, предыдущие расчёты сохраняются. В «Целях» укажите текущий и целевой результат, единицу, срок и следующий шаг.

JSON можно скачать и восстановить через «Настройки». Перед заменой данных приложение покажет содержимое копии в цифрах и попросит подтверждение. Импорт повреждённого файла оставляет текущие данные на месте. Между браузерами и устройствами автоматической синхронизации нет. Храните резервные копии отдельно.

Лицензия [MIT](LICENSE). Порядок работы с проектом описан в [CONTRIBUTING.md](CONTRIBUTING.md).

