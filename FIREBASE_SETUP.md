# Настройка Firebase для Fish&Split

Приложение **Fish&Split** работает в режиме **100% Local-First**: без настройки Firebase все данные сохраняются локально в браузере (IndexedDB), а приложение не требует регистрации и не падает без `.env`.

Чтобы включить облачную синхронизацию между участниками поездки, подключение по 6-значному коду и перенос истории через Google-аккаунт, выполните шаги ниже.

## 1. Создание проекта в Firebase

1. Откройте [Firebase Console](https://console.firebase.google.com/) и создайте новый проект (например, `fishsplit`).
2. Зарегистрируйте Web-приложение (`</>`), скопируйте объект `firebaseConfig`.

## 2. Настройка Authentication

1. Перейдите в **Build → Authentication → Sign-in method**.
2. Включите **Anonymous** (для мгновенного старта друзей без регистрации).
3. Включите **Google** (опционально, для переноса истории поездок между телефоном и ПК).
4. При необходимости добавьте свой домен в **Settings → Authorized domains**.

## 3. Настройка Cloud Firestore и правил доступа

1. Перейдите в **Build → Firestore Database** и создайте базу данных (в выбранном регионе).
2. Откройте вкладку **Rules** и вставьте содержимое файла [`firestore.rules`](./firestore.rules) из корня репозитория, затем нажмите **Publish**.

## 4. Настройка переменных окружения (`.env`)

1. Скопируйте шаблон `.env.example` в файл `.env` в корне проекта:
   ```bash
   cp .env.example .env
   ```
2. Заполните переменные значениями из `firebaseConfig`:
   - `VITE_FIREBASE_API_KEY`
   - `VITE_FIREBASE_AUTH_DOMAIN`
   - `VITE_FIREBASE_PROJECT_ID`
   - `VITE_FIREBASE_STORAGE_BUCKET`
   - `VITE_FIREBASE_MESSAGING_SENDER_ID`
   - `VITE_FIREBASE_APP_ID`
3. Никогда не коммитьте файл `.env` в Git (он уже добавлен в `.gitignore`).

## 5. Защита от Lie-Fi (плохого мобильного интернета)

- Для Firestore автоматически включён `experimentalAutoDetectLongPolling: true`, что помогает обходить зависания WebChannel в проблемных мобильных сетях.
- Все запросы авторизации и синхронизации ограничены таймаутами, а несинхронизированные изменения остаются в локальной очереди `Outbox` до восстановления связи.
