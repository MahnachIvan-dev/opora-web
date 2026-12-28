export async function callBotInternal(path: string, body: Record<string, unknown>) {
  const baseUrl = process.env.BOT_INTERNAL_URL?.trim();
  const secret = process.env.INTERNAL_API_SECRET || "dev_secret";
  if (!baseUrl) return null;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 7500);

  try {
    const res = await fetch(`${baseUrl.replace(/\/$/, "")}${path}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Internal-Secret": secret,
      },
      body: JSON.stringify(body),
      signal: controller.signal,
      cache: "no-store",
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || `Ошибка сервера бота (${res.status})`);
    }
    return data;
  } catch (err: any) {
    if (err?.name === "AbortError") {
      throw new Error("Сервер бота не ответил вовремя (проверьте BOT_INTERNAL_URL на Vercel)");
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}
