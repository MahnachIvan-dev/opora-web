# opora-web (Репозиторий 2 — для Vercel)

Telegram Mini App проекта «Точка опоры» (Next.js App Router, TypeScript, Tailwind CSS, PostgreSQL, SSE).

## Деплой на Vercel
1. Загрузите файлы из этого архива в GitHub-репозиторий `opora-web`.
2. В Vercel нажмите **Add New → Project** и выберите `opora-web`.
3. Добавьте переменные окружения из `.env.example` (`DATABASE_URL` — строка Supabase Transaction Pooler порт 6543, `DEV_AUTH_BYPASS=false`).
4. Нажмите **Deploy** и вставьте полученный HTTPS-адрес в настройки Menu Button у `@BotFather` и в переменную `WEBAPP_URL` бота на Bothost.ru.
