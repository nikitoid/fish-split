# Настройка Firebase для Fish&Split

Приложение **Fish&Split** работает в режиме **100% Local-First**: без настройки Firebase все данные сохраняются локально в браузере (IndexedDB), а приложение не требует регистрации и не падает без `.env`.

Чтобы включить облачную синхронизацию между участниками поездки, подключение по 6-значному коду и перенос истории через Google-аккаунт, выполните шаги ниже.

## 1. Создание проекта в Firebase

1. Откройте [Firebase Console](https://console.firebase.google.com/) и создайте новый проект (например, `fish-split`).
2. На экране **Project Overview** нажмите иконку **`</>`** (*Web*), зарегистрируйте приложение и скопируйте объект `firebaseConfig` (позже его можно найти, нажав на пилюлю **`</>`** под названием проекта или в **Settings → Project settings**).

## 2. Настройка Authentication

1. В левом меню выберите **Security → Authentication** (или найдите `Authentication` через **Search for products**) и нажмите **Get started**.
2. На вкладке **Sign-in method** включите:
   - **Anonymous** — обязательно (для мгновенного старта друзей без регистрации). Переключатель **Enable** включите, а галочку **Enable Auto clean-up** оставьте **выключенной**, чтобы через 30 дней анонимные пользователи не теряли доступ к своим поездкам в облаке.
   - **Google** — опционально (для привязки аккаунта и переноса истории поездок между телефоном и ПК).
3. При необходимости добавьте свой продакшен-домен в **Settings → Authorized domains** (`localhost` обычно добавлен по умолчанию).

## 3. Настройка Cloud Firestore и правил доступа

1. В левом меню выберите **Databases & Storage → Firestore Database** (или найдите `Firestore Database` через **Search for products**) и нажмите **Create database**.
2. Выберите ближайший регион и режим **Start in production mode**.
3. Откройте вкладку **Rules**, замените содержимое на правила из файла [`firestore.rules`](./firestore.rules) в корне репозитория и нажмите **Publish**.

## 4. Настройка переменных окружения (`.env`)

1. Скопируйте шаблон `.env.example` в файл `.env` в корне проекта:
   - Bash: `cp .env.example .env`
   - PowerShell: `Copy-Item .env.example .env`
2. Заполните переменные значениями из `firebaseConfig`:
   - `VITE_FIREBASE_API_KEY`
   - `VITE_FIREBASE_AUTH_DOMAIN`
   - `VITE_FIREBASE_PROJECT_ID`
   - `VITE_FIREBASE_STORAGE_BUCKET`
   - `VITE_FIREBASE_MESSAGING_SENDER_ID`
   - `VITE_FIREBASE_APP_ID`
3. Если dev-сервер (`npm run dev`) уже запущен, перезапустите его, чтобы Vite подхватил новый `.env`.
4. Никогда не коммитьте файл `.env` в Git (он уже добавлен в `.gitignore`).

## 5. Защита от Lie-Fi (плохого мобильного интернета)

- Для Firestore автоматически включён `experimentalAutoDetectLongPolling: true`, что помогает обходить зависания WebChannel в проблемных мобильных сетях.
- Все запросы авторизации и синхронизации ограничены таймаутами, а несинхронизированные изменения остаются в локальной очереди `Outbox` до восстановления связи.
