// Se ejecuta antes de cada archivo de tests: agrega los matchers del DOM
// (toBeInTheDocument, toBeDisabled…) y limpia lo que cada test renderizó.
import "@testing-library/jest-dom/vitest";
import { cleanup } from "@testing-library/react";
import { afterEach } from "vitest";

afterEach(() => cleanup());
