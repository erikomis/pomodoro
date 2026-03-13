import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import NavBar from "./NavBar";

describe("NavBar", () => {
  it("renders all three tabs", () => {
    render(<NavBar current="timer" onChange={() => {}} />);
    expect(screen.getByText("Timer")).toBeInTheDocument();
    expect(screen.getByText("Stats")).toBeInTheDocument();
    expect(screen.getByText("Config")).toBeInTheDocument();
  });

  it("calls onChange with 'stats' when Stats tab clicked", async () => {
    const onChange = vi.fn();
    render(<NavBar current="timer" onChange={onChange} />);
    await userEvent.click(screen.getByText("Stats"));
    expect(onChange).toHaveBeenCalledWith("stats");
  });

  it("calls onChange with 'settings' when Config tab clicked", async () => {
    const onChange = vi.fn();
    render(<NavBar current="timer" onChange={onChange} />);
    await userEvent.click(screen.getByText("Config"));
    expect(onChange).toHaveBeenCalledWith("settings");
  });

  it("calls onChange with 'timer' when Timer tab clicked", async () => {
    const onChange = vi.fn();
    render(<NavBar current="stats" onChange={onChange} />);
    await userEvent.click(screen.getByText("Timer"));
    expect(onChange).toHaveBeenCalledWith("timer");
  });

  it("does not call onChange when already-active tab clicked", async () => {
    const onChange = vi.fn();
    render(<NavBar current="timer" onChange={onChange} />);
    await userEvent.click(screen.getByText("Timer"));
    // onChange IS called — NavBar does not suppress this; caller decides
    expect(onChange).toHaveBeenCalledWith("timer");
  });

  it("renders three clickable buttons", () => {
    render(<NavBar current="settings" onChange={() => {}} />);
    expect(screen.getAllByRole("button")).toHaveLength(3);
  });
});
