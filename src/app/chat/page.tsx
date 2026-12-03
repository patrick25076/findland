import { redirect } from "next/navigation";

// The chat page is gone: assistants book through the connector (https://mcp.findland.app/mcp).
export default function ChatPage() {
  redirect("/");
}
