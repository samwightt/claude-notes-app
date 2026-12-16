import { sendJson } from "#lib/http/send-json.js";

export async function saveImageText(id: string, text: { title: string; description: string }) {
  const response = await sendJson(`/api/images/${id}`, { method: "PUT", body: text });
  return response.ok;
}
