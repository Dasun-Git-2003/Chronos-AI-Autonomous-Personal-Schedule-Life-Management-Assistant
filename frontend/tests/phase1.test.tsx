import React from "react";
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import App from "@/App";

describe("Chronos AI Phase 1 Frontend", () => {
  it("renders the Chronos AI sign-in workspace when unauthenticated", async () => {
    localStorage.clear();
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({}),
      })
    );

    render(<App />);
    expect(await screen.findByText("Chronos AI")).toBeInTheDocument();
    expect(screen.getByText(/Enter Chronos Workspace/i)).toBeInTheDocument();
  });
});
