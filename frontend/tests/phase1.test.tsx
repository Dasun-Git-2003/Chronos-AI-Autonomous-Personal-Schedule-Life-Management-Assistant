import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import App from "@/App";
import { resolveApiBase } from "@/services/api";

describe("Chronos AI Phase 1 Frontend", () => {
  it("renders Landing Page, navigates to Log In, and switches cleanly to Create Account", async () => {
    localStorage.clear();
    window.history.pushState({}, "", "/");
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({}),
      })
    );

    render(<App />);
    expect(await screen.findByText(/Your AI Personal Assistant/i)).toBeInTheDocument();
    expect(screen.getByText(/Everything You Need, in One Intelligent/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("link", { name: "Log In" }));
    expect(await screen.findByText("Log In to Your Account")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Log In" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Create an account/i }));
    expect(screen.getByText("Create Your Account")).toBeInTheDocument();
    expect(screen.getByLabelText("Full Name")).toBeInTheDocument();
    expect(screen.getByLabelText("Confirm Password")).toBeInTheDocument();
  });

  it("normalizes VITE_API_URL trailing slashes and missing /api/v1 suffix", () => {
    expect(resolveApiBase("")).toBe("/api/v1");
    expect(resolveApiBase("https://chronos-ai.onrender.com/")).toBe(
      "https://chronos-ai.onrender.com/api/v1"
    );
    expect(resolveApiBase("https://chronos-ai.onrender.com/api/v1/")).toBe(
      "https://chronos-ai.onrender.com/api/v1"
    );
  });
});
