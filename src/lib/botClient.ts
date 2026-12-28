export async function callBotInternal(path: string, body: Record<string, unknown>) {
  const baseUrl = process.env.BOT_INTERNAL_URL;
  const secret = process.env.INTERNAL_API_SECRET || "dev_secret";
  if (!baseUrl) return null;

  const res = await fetch(`${baseUrl.replace(/\/$/, "")}${path}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Internal-Secret": secret,
    },
    body: JSON.stringify(body),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || "Ошибка связи с сервером бота");
  }
  return data;
}
