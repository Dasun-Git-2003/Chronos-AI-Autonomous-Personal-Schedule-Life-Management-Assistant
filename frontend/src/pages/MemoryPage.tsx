import React, { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Brain, Plus, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Select } from "@/components/ui/input";
import { apiFetch } from "@/services/api";
import type { UserMemory } from "@/types";

export function MemoryPage() {
  const qc = useQueryClient();
  const [memoryType, setMemoryType] = useState("preference");
  const [memoryKey, setMemoryKey] = useState("");
  const [memoryValue, setMemoryValue] = useState("");
  const [error, setError] = useState<string | null>(null);

  const { data: memories = [] } = useQuery({
    queryKey: ["memories"],
    queryFn: () => apiFetch<UserMemory[]>("/memories"),
  });

  const createMutation = useMutation({
    mutationFn: () =>
      apiFetch<UserMemory>("/memories", {
        method: "POST",
        body: JSON.stringify({
          memory_type: memoryType,
          memory_key: memoryKey,
          memory_value: memoryValue,
          source: "manual",
        }),
      }),
    onSuccess: () => {
      setError(null);
      setMemoryKey("");
      setMemoryValue("");
      void qc.invalidateQueries({ queryKey: ["memories"] });
    },
    onError: (err) => setError(err instanceof Error ? err.message : "Failed to save memory"),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => apiFetch(`/memories/${id}`, { method: "DELETE" }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["memories"] }),
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Persistent Memory</h1>
        <p className="text-sm text-muted-foreground">
          View, add, or remove long-term personal preferences and routines (credentials are strictly excluded)
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Store New Memory</CardTitle>
        </CardHeader>
        <CardContent>
          {error && (
            <p className="mb-3 rounded-lg border border-red-500/30 bg-red-500/10 p-2 text-xs text-red-400">
              {error}
            </p>
          )}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (memoryKey && memoryValue) createMutation.mutate();
            }}
            className="grid gap-3 sm:grid-cols-4"
          >
            <Select value={memoryType} onChange={(e) => setMemoryType(e.target.value)}>
              <option value="preference">Preference</option>
              <option value="routine">Routine</option>
              <option value="goal">Personal Goal</option>
              <option value="productivity">Productivity</option>
            </Select>
            <Input
              placeholder="Key (e.g. study_time)"
              value={memoryKey}
              onChange={(e) => setMemoryKey(e.target.value)}
              required
            />
            <Input
              placeholder="Value (e.g. Prefers studying after 8 PM)"
              value={memoryValue}
              onChange={(e) => setMemoryValue(e.target.value)}
              required
            />
            <Button type="submit">
              <Plus className="h-4 w-4" />
              Save Memory
            </Button>
          </form>
        </CardContent>
      </Card>

      <div className="grid gap-4 md:grid-cols-2">
        {memories.map((m) => (
          <Card key={m.id}>
            <CardHeader className="flex flex-row items-start justify-between pb-2">
              <div className="flex items-center gap-2">
                <Brain className="h-4 w-4 text-accent" />
                <div>
                  <CardTitle className="text-sm">{m.memory_key}</CardTitle>
                  <CardDescription className="text-xs">{m.memory_type} · {m.source}</CardDescription>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <Badge variant="outline">{Math.round(m.confidence * 100)}%</Badge>
                <Button
                  size="icon"
                  variant="ghost"
                  onClick={() => deleteMutation.mutate(m.id)}
                  aria-label={`Delete ${m.memory_key}`}
                >
                  <Trash2 className="h-4 w-4 text-muted-foreground" />
                </Button>
              </div>
            </CardHeader>
            <CardContent>
              <p className="text-sm">{m.memory_value}</p>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
