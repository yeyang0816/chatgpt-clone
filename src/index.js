const MODEL = "@cf/meta/llama-3.1-8b-instruct";

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8" },
  });
}

function newId() {
  return crypto.randomUUID();
}

async function listConversations(env) {
  const { results } = await env.DB.prepare(
    "SELECT id, title, created_at, updated_at FROM conversations ORDER BY updated_at DESC"
  ).all();
  return json({ conversations: results });
}

async function createConversation(env) {
  const id = newId();
  await env.DB.prepare(
    "INSERT INTO conversations (id, title) VALUES (?, ?)"
  )
    .bind(id, "New Chat")
    .run();
  return json({ id });
}

async function deleteConversation(env, id) {
  await env.DB.prepare("DELETE FROM conversations WHERE id = ?").bind(id).run();
  return json({ ok: true });
}

async function getMessages(env, conversationId) {
  const { results } = await env.DB.prepare(
    "SELECT id, role, content, created_at FROM messages WHERE conversation_id = ? ORDER BY created_at ASC"
  )
    .bind(conversationId)
    .all();
  return json({ messages: results });
}

async function postMessage(request, env, conversationId) {
  const body = await request.json();
  const userContent = (body.content || "").toString().trim();
  if (!userContent) return json({ error: "content is required" }, 400);

  const conv = await env.DB.prepare(
    "SELECT id, title FROM conversations WHERE id = ?"
  )
    .bind(conversationId)
    .first();
  if (!conv) return json({ error: "conversation not found" }, 404);

  const userMsgId = newId();
  await env.DB.prepare(
    "INSERT INTO messages (id, conversation_id, role, content) VALUES (?, ?, 'user', ?)"
  )
    .bind(userMsgId, conversationId, userContent)
    .run();

  const { results: history } = await env.DB.prepare(
    "SELECT role, content FROM messages WHERE conversation_id = ? ORDER BY created_at ASC"
  )
    .bind(conversationId)
    .all();

  const messages = [
    {
      role: "system",
      content: "あなたは親切で正確なAIアシスタントです。日本語で分かりやすく回答してください。",
    },
    ...history.map((m) => ({ role: m.role, content: m.content })),
  ];

  const aiResponse = await env.AI.run(MODEL, { messages });
  const assistantContent = (aiResponse && aiResponse.response) || "";

  const assistantMsgId = newId();
  await env.DB.prepare(
    "INSERT INTO messages (id, conversation_id, role, content) VALUES (?, ?, 'assistant', ?)"
  )
    .bind(assistantMsgId, conversationId, assistantContent)
    .run();

  await env.DB.prepare(
    "UPDATE conversations SET updated_at = datetime('now') WHERE id = ?"
  )
    .bind(conversationId)
    .run();

  if (conv.title === "New Chat") {
    const title = userContent.slice(0, 40);
    await env.DB.prepare("UPDATE conversations SET title = ? WHERE id = ?")
      .bind(title, conversationId)
      .run();
  }

  return json({
    userMessage: { id: userMsgId, role: "user", content: userContent },
    assistantMessage: {
      id: assistantMsgId,
      role: "assistant",
      content: assistantContent,
    },
  });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const { pathname } = url;

    try {
      if (pathname === "/api/conversations" && request.method === "GET") {
        return await listConversations(env);
      }
      if (pathname === "/api/conversations" && request.method === "POST") {
        return await createConversation(env);
      }

      const convMatch = pathname.match(/^\/api\/conversations\/([^/]+)$/);
      if (convMatch && request.method === "DELETE") {
        return await deleteConversation(env, convMatch[1]);
      }

      const msgListMatch = pathname.match(
        /^\/api\/conversations\/([^/]+)\/messages$/
      );
      if (msgListMatch && request.method === "GET") {
        return await getMessages(env, msgListMatch[1]);
      }
      if (msgListMatch && request.method === "POST") {
        return await postMessage(request, env, msgListMatch[1]);
      }

      if (env.ASSETS) {
        return env.ASSETS.fetch(request);
      }
      return json({ error: "not found" }, 404);
    } catch (err) {
      return json({ error: err.message || "internal error" }, 500);
    }
  },
};
