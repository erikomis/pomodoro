import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import PostureIndicator from "./PostureIndicator";

describe("PostureIndicator", () => {
  it("shows label and symbol for good posture", () => {
    render(<PostureIndicator posture="good" score={90} />);
    expect(screen.getByText("Postura correta")).toBeInTheDocument();
    expect(screen.getByText("✓")).toBeInTheDocument();
  });

  it("shows label and symbol for warning posture", () => {
    render(<PostureIndicator posture="warning" score={0} />);
    expect(screen.getByText("Atenção à postura")).toBeInTheDocument();
    expect(screen.getByText("!")).toBeInTheDocument();
  });

  it("shows label and symbol for bad posture", () => {
    render(<PostureIndicator posture="bad" score={0} />);
    expect(screen.getByText("Postura incorreta")).toBeInTheDocument();
    expect(screen.getByText("✗")).toBeInTheDocument();
  });

  it("shows label and symbol for unknown posture", () => {
    render(<PostureIndicator posture="unknown" score={0} />);
    expect(screen.getByText("Aguardando câmera...")).toBeInTheDocument();
    expect(screen.getByText("?")).toBeInTheDocument();
  });

  it("shows score when score > 0", () => {
    render(<PostureIndicator posture="good" score={75} />);
    expect(screen.getByText("75/100")).toBeInTheDocument();
  });

  it("hides score when score is 0", () => {
    render(<PostureIndicator posture="good" score={0} />);
    expect(screen.queryByText(/\/100/)).not.toBeInTheDocument();
  });
});
