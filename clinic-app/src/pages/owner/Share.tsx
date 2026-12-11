import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { Copy, MessageCircle, Send } from "lucide-react";
import { useData } from "@/app/providers";
import { usePet } from "@/app/pet-context";
import { Button, Card, ClinicContact, fieldClass, Segmented } from "@/components/kit";
import type { CitedAnswer } from "@/shared/schemas";

export default function Share() {
  const [tab, setTab] = useState<"share" | "ask">("share");
  return (
    <section className="space-y-4 p-4">
      <Segmented value={tab} onChange={setTab} options={[{ value: "share", label: "Share" }, { value: "ask", label: "Ask Pawfolio" }]} />
      {tab === "share" ? <ShareTab /> : <AskTab />}
    </section>
  );
}

const ttls = [
  { hours: 24, label: "24 hours" },
  { hours: 24 * 7, label: "7 days" },
  { hours: 24 * 30, label: "30 days" },
];

function ShareTab() {
  const data = useData();
  const { pet } = usePet();
  const [ttl, setTtl] = useState(24 * 7);
  const [copied, setCopied] = useState(false);
  const create = useMutation({ mutationFn: () => data.createShareLink(pet.id, ttl) });
  const link = create.data;
  const url = link ? `${window.location.origin}/share/${link.token}` : "";

  return (
    <div className="space-y-4">
      <Card className="space-y-3">
        <p className="text-sm">Give any vet a read-only view of {pet.name}'s records.</p>
        <div className="flex gap-2">
          {ttls.map((t) => (
            <button
              key={t.hours}
              onClick={() => setTtl(t.hours)}
              className={`flex-1 rounded-lg border px-2 py-1.5 text-sm ${ttl === t.hours ? "border-primary bg-primary text-primary-foreground" : "bg-card"}`}
            >
              {t.label}
            </button>
          ))}
        </div>
        <Button className="w-full" onClick={() => create.mutate()} disabled={create.isPending}>
          Create link
        </Button>
      </Card>

      {link && (
        <Card className="space-y-3">
          <div className="break-all rounded-lg bg-secondary p-3 text-sm">{url}</div>
          <div className="text-xs text-muted-foreground">Expires {new Date(link.expiresAt).toLocaleString()}</div>
          <div className="flex gap-2">
            <Button
              variant="soft"
              className="flex-1"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(url);
                  setCopied(true);
                } catch {
                  setCopied(false);
                }
              }}
            >
              <Copy className="size-4" /> {copied ? "Copied" : "Copy"}
            </Button>
            <a
              href={`https://wa.me/?text=${encodeURIComponent(`${pet.name}'s health records: ${url}`)}`}
              target="_blank"
              rel="noreferrer"
              className="flex min-h-10 flex-1 items-center justify-center gap-2 rounded-lg bg-sage-deep text-sm font-medium text-white"
            >
              <MessageCircle className="size-4" /> WhatsApp
            </a>
          </div>
        </Card>
      )}
    </div>
  );
}

const suggestions = ["When was the last rabies shot?", "What is the current weight?", "What medicine is Milo on?"];

function AskTab() {
  const data = useData();
  const { pet } = usePet();
  const [q, setQ] = useState("");
  const ask = useMutation({ mutationFn: (question: string) => data.ask(pet.id, question) });

  const submit = (question: string) => {
    if (question.trim()) ask.mutate(question.trim());
  };

  return (
    <div className="space-y-4">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          submit(q);
        }}
        className="flex gap-2"
      >
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={`e.g. What medicine is ${pet.name} on now?`} className={fieldClass} />
        <Button type="submit" aria-label="Ask" disabled={ask.isPending}>
          <Send className="size-4" />
        </Button>
      </form>
      {!ask.data && (
        <div className="flex flex-wrap gap-2">
          {suggestions.map((s) => (
            <button
              key={s}
              onClick={() => {
                setQ(s);
                submit(s);
              }}
              className="rounded-full border bg-card px-3 py-1.5 text-xs"
            >
              {s}
            </button>
          ))}
        </div>
      )}
      {ask.data && <Answer a={ask.data} />}
    </div>
  );
}

function Answer({ a }: { a: CitedAnswer }) {
  return (
    <Card className="space-y-3">
      <p className="text-sm leading-relaxed">{a.text}</p>
      {a.citations.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {a.citations.map((c) => (
            <span key={c.entryId} className="rounded-full bg-secondary px-2.5 py-1 text-xs">
              {c.label}
            </span>
          ))}
        </div>
      )}
      {a.refused && <ClinicContact message="Hi, I have a question about my pet." />}
    </Card>
  );
}
