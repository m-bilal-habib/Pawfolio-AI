import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { Send, Sparkles } from "lucide-react";
import { useData } from "@/app/providers";
import { Button, Card, fieldClass } from "@/components/kit";
import type { CitedAnswer, Pet } from "@/shared/schemas";

/** Questions answered only from this pet's own records, with a numbered source for every claim. */
export function AskPanel({ pet, onCite }: { pet: Pet; onCite: (entryId: string) => void }) {
  const data = useData();
  const [q, setQ] = useState("");
  const ask = useMutation({ mutationFn: (question: string) => data.ask(pet.id, question) });
  const run = (question: string) => {
    if (question.trim()) ask.mutate(question.trim());
  };
  const chips = [`When was ${pet.name}'s last vaccine?`, "What medicines is he on now?", "Any allergies on record?"];

  return (
    <Card className="space-y-3">
      <div className="flex items-center gap-2 font-semibold"><Sparkles className="size-4 text-info" aria-hidden /> Ask Pawfolio about {pet.name}</div>
      <form onSubmit={(e) => { e.preventDefault(); run(q); }} className="flex gap-2">
        <input className={fieldClass} value={q} onChange={(e) => setQ(e.target.value)} placeholder={`e.g. When is ${pet.name}'s next vaccine due?`} aria-label="Question" />
        <Button type="submit" aria-label="Ask" loading={ask.isPending}><Send className="size-4" /></Button>
      </form>
      {!ask.data && !ask.isPending && (
        <div className="flex flex-wrap gap-2">
          {chips.map((c) => (
            <button key={c} type="button" onClick={() => { setQ(c); run(c); }} className="min-h-9 cursor-pointer rounded-full border bg-card px-3 py-1.5 text-xs transition hover:bg-secondary">{c}</button>
          ))}
        </div>
      )}
      {ask.error && <p role="alert" className="text-xs text-destructive">{(ask.error as Error).message}</p>}
      {ask.data && <Answer a={ask.data} onCite={onCite} />}
    </Card>
  );
}

function Answer({ a, onCite }: { a: CitedAnswer; onCite: (id: string) => void }) {
  return (
    <div className="space-y-2 text-sm">
      <p className="leading-relaxed">{a.text}</p>
      {a.citations.length > 0 && (
        <ol className="space-y-1">
          {a.citations.map((c, i) => (
            <li key={c.entryId}>
              <button type="button" onClick={() => onCite(c.entryId)} className="tap cursor-pointer text-left text-xs text-muted-foreground underline">[{i + 1}] {c.label}</button>
            </li>
          ))}
        </ol>
      )}
      {!a.refused && a.citations.length === 0 && <p className="text-xs text-muted-foreground">Not found in this pet's records.</p>}
    </div>
  );
}
