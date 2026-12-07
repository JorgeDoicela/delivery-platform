import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { describe, it, expect, vi, afterEach } from "vitest";
import { ScrollReveal } from "./ScrollReveal";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

describe("ScrollReveal", () => {
  const originalIO = globalThis.IntersectionObserver;
  let container: HTMLDivElement | null = null;
  let root: Root | null = null;

  afterEach(() => {
    if (root) {
      act(() => {
        root?.unmount();
      });
      root = null;
    }
    if (container) {
      container.remove();
      container = null;
    }
    globalThis.IntersectionObserver = originalIO;
    vi.restoreAllMocks();
  });

  function mount(node: React.ReactElement): HTMLElement {
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
    act(() => {
      root?.render(node);
    });
    return container.firstElementChild as HTMLElement;
  }

  it("inicia oculto con desplazamiento lateral y se revela al intersectar el viewport", () => {
    let capturedCallback: IntersectionObserverCallback | null = null;
    const unobserveMock = vi.fn();

    class MockIntersectionObserver implements IntersectionObserver {
      readonly root = null;
      readonly rootMargin = "";
      readonly thresholds = [0.15];
      constructor(cb: IntersectionObserverCallback) {
        capturedCallback = cb;
      }
      observe = vi.fn();
      unobserve = unobserveMock;
      disconnect = vi.fn();
      takeRecords = vi.fn(() => []);
    }

    globalThis.IntersectionObserver = MockIntersectionObserver;

    const sentinel = mount(
      <ScrollReveal direction="left">
        <p>Bloque La Granjita</p>
      </ScrollReveal>
    );
    const animated = sentinel.firstElementChild as HTMLElement;

    expect(animated.getAttribute("data-revealed")).toBe("false");
    expect(animated.className).toContain("-translate-x-6");

    act(() => {
      capturedCallback?.(
        [{ isIntersecting: true, target: sentinel } as unknown as IntersectionObserverEntry],
        {} as IntersectionObserver
      );
    });

    expect(animated.getAttribute("data-revealed")).toBe("true");
    expect(animated.className).toContain("opacity-100");
    expect(unobserveMock).toHaveBeenCalledWith(sentinel);
  });

  it("aplica desplazamiento desde la derecha cuando direction es right", () => {
    class MockIntersectionObserver implements IntersectionObserver {
      readonly root = null;
      readonly rootMargin = "";
      readonly thresholds = [0.15];
      observe = vi.fn();
      unobserve = vi.fn();
      disconnect = vi.fn();
      takeRecords = vi.fn(() => []);
    }

    globalThis.IntersectionObserver = MockIntersectionObserver;

    const sentinel = mount(
      <ScrollReveal direction="right">
        <p>Bloque Derecho</p>
      </ScrollReveal>
    );
    const animated = sentinel.firstElementChild as HTMLElement;

    expect(animated.className).toContain("translate-x-6");
  });

  it("aplica barrido horizontal completo (-translate-x-full / translate-x-full) cuando distance es full", () => {
    class MockIntersectionObserver implements IntersectionObserver {
      readonly root = null;
      readonly rootMargin = "";
      readonly thresholds = [0.15];
      observe = vi.fn();
      unobserve = vi.fn();
      disconnect = vi.fn();
      takeRecords = vi.fn(() => []);
    }

    globalThis.IntersectionObserver = MockIntersectionObserver;

    const sentinel = mount(
      <ScrollReveal direction="left" distance="full">
        <div>Banda Izquierda</div>
      </ScrollReveal>
    );
    const animated = sentinel.firstElementChild as HTMLElement;
    expect(animated.className).toContain("-translate-x-full");
  });
});
