import { afterEach, describe, expect, test } from "bun:test";
import { act, cleanup, render, screen } from "@testing-library/react";
import { Pagination } from "../components/catalog/pagination";
import { Alert } from "../components/ui/alert";
import { Checkbox } from "../components/ui/checkbox";
import { FormField } from "../components/ui/form-field";
import { Markdown } from "../lib/markdown";

afterEach(() => {
  cleanup();
});

describe("Pagination component", () => {
  test("links to neighbour pages and keeps extra params", () => {
    render(
      <Pagination
        path="/dashboard/products"
        query={{ page: "2" }}
        page={2}
        totalPages={3}
        extraParams={{ status: "draft" }}
      />,
    );
    expect(screen.getByText("Halaman 2 dari 3")).toBeDefined();
    expect(screen.getByRole("link", { name: "Sebelumnya" }).getAttribute("href")).toBe(
      "/dashboard/products?status=draft",
    );
    expect(screen.getByRole("link", { name: "Berikutnya" }).getAttribute("href")).toBe(
      "/dashboard/products?page=3&status=draft",
    );
  });

  test("disables the previous link on the first page and hides a single page", () => {
    const { rerender } = render(<Pagination path="/search" query={{}} page={1} totalPages={2} />);
    expect(screen.getByRole("link", { name: "Sebelumnya" }).getAttribute("aria-disabled")).toBe("true");
    rerender(<Pagination path="/search" query={{}} page={1} totalPages={1} />);
    expect(screen.queryByRole("navigation")).toBeNull();
  });
});

describe("Markdown component", () => {
  test("renders safe links and drops unsafe ones without raw HTML", () => {
    render(
      <Markdown
        source={"## Ketentuan\n\nLihat [privasi](/privacy) dan [jahat](javascript:alert(1)). <b>tebal</b>"}
      />,
    );
    expect(screen.getByRole("heading", { name: "Ketentuan" })).toBeDefined();
    expect(screen.getByRole("link", { name: "privasi" }).getAttribute("href")).toBe("/privacy");
    expect(screen.queryByRole("link", { name: "jahat" })).toBeNull();
    expect(document.querySelector("b")).toBeNull();
    expect(screen.getByText(/<b>tebal<\/b>/)).toBeDefined();
  });
});

describe("form components", () => {
  test("FormField links the error message for screen readers", () => {
    render(<FormField id="email" label="Email" error="Format email tidak valid." />);
    const input = screen.getByLabelText("Email");
    expect(input.getAttribute("aria-invalid")).toBe("true");
    expect(input.getAttribute("aria-describedby")).toBe("email-error");
    expect(screen.getByText("Format email tidak valid.")).toBeDefined();
  });

  test("FormField password toggles visibility with an accessible button", () => {
    render(<FormField id="password" label="Password" type="password" />);
    const input = screen.getByLabelText("Password", { exact: true });
    expect(input.getAttribute("type")).toBe("password");
    const toggle = screen.getByRole("button", { name: "Tampilkan password" });
    expect(toggle.getAttribute("aria-pressed")).toBe("false");
    act(() => {
      toggle.click();
    });
    expect(input.getAttribute("type")).toBe("text");
    const hide = screen.getByRole("button", { name: "Sembunyikan password" });
    expect(hide.getAttribute("aria-pressed")).toBe("true");
  });

  test("Checkbox is labelled and Alert uses the alert role for errors", () => {
    render(
      <>
        <Checkbox id="age" label="Saya berusia 17 tahun ke atas." />
        <Alert variant="error">Gagal</Alert>
      </>,
    );
    expect(screen.getByLabelText("Saya berusia 17 tahun ke atas.")).toBeDefined();
    expect(screen.getByRole("alert").textContent).toBe("Gagal");
  });
});
