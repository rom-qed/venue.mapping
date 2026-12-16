import { notFound } from "next/navigation";
import { publisherNames, requireStaff } from "@/lib/auth-users";
import Editor from "./Editor";
import { loadEditor } from "./load";

export default async function EditProposal({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireStaff();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const initial = await loadEditor(id);
  if (!initial) notFound();
  return <Editor initial={initial} me={{ name: user.name, email: user.email }} canPublish={user.canPublish} publishers={publisherNames()} />;
}
