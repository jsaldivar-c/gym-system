// Tests de la spec 0021 (docs/specs/0021-web-rediseno.md): barra lateral, menú del celular y tema.
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it } from "vitest";
import { iniciales } from "../src/componentes/iniciales";
import { crearAuthFalso, montar } from "./helpers";

const u = () => userEvent.setup();

afterEach(() => {
  delete document.documentElement.dataset.tema;
  localStorage.clear();
});

describe("barra lateral", () => {
  it("1. muestra el gimnasio, las secciones con ícono y la persona con su rol", async () => {
    montar({ auth: crearAuthFalso({ sesion: true }) });
    const lateral = within(await screen.findByRole("complementary"));
    expect(lateral.getByText("Gym Centro")).toBeInTheDocument();
    // El ícono es decorativo: el nombre del enlace sigue siendo solo el texto
    expect(lateral.getByRole("link", { name: "Clientes" })).toBeInTheDocument();
    expect(lateral.getByText("Ana López")).toBeInTheDocument();
  });

  it("2. el botón del menú dice si está abierto y Escape lo cierra", async () => {
    montar({ auth: crearAuthFalso({ sesion: true }) });
    const boton = await screen.findByRole("button", { name: "Menú" });
    expect(boton).toHaveAttribute("aria-expanded", "false");
    expect(boton).toHaveAttribute("aria-controls", "barra-lateral");

    await u().click(boton);
    expect(boton).toHaveAttribute("aria-expanded", "true");

    await u().keyboard("{Escape}");
    expect(boton).toHaveAttribute("aria-expanded", "false");
  });

  it("3. elegir una sección cierra el menú", async () => {
    montar({ auth: crearAuthFalso({ sesion: true }) });
    const usuario = u();
    const boton = await screen.findByRole("button", { name: "Menú" });
    await usuario.click(boton);
    await usuario.click(within(screen.getByRole("navigation", { name: "Secciones" })).getByRole("link", { name: "Clientes" }));
    expect(boton).toHaveAttribute("aria-expanded", "false");
  });
});

describe("tema", () => {
  it("4. cambia entre claro y oscuro, lo pone en <html> y lo recuerda", async () => {
    document.documentElement.dataset.tema = "claro";
    montar({ auth: crearAuthFalso({ sesion: true }) });
    const usuario = u();

    await usuario.click(await screen.findByRole("button", { name: "Tema oscuro" }));
    expect(document.documentElement.dataset.tema).toBe("oscuro");
    expect(localStorage.getItem("tema")).toBe("oscuro");

    await usuario.click(screen.getByRole("button", { name: "Tema claro" }));
    expect(document.documentElement.dataset.tema).toBe("claro");
    expect(localStorage.getItem("tema")).toBe("claro");
  });

  it("5. si la página ya abrió en oscuro, el botón ofrece volver a claro", async () => {
    document.documentElement.dataset.tema = "oscuro";
    montar({ auth: crearAuthFalso({ sesion: true }) });
    expect(await screen.findByRole("button", { name: "Tema claro" })).toBeInTheDocument();
  });
});

it("6. iniciales del avatar", () => {
  expect(iniciales("Ana María López")).toBe("AL");
  expect(iniciales("  ana  ")).toBe("A");
  expect(iniciales("")).toBe("");
});
