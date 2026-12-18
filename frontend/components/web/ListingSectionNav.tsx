import { Ionicons } from "@expo/vector-icons";
import { useLayoutEffect, useRef, useState } from "react";
import { useDesktopDesign } from "@/components/ui/DesktopDesign";
import { DESKTOP_SEARCH_HEADER } from "@/constants/desktopSearchMotion";
import { Studently } from "@/constants/theme";

export type ListingSection = { id: string; label: string };

const HEIGHT = 52;
export const LISTING_SECTION_OFFSET = DESKTOP_SEARCH_HEADER.height + HEIGHT + 12;

const css = `
.listing-section-nav {
  position: sticky;
  z-index: 30;
  display: flex;
  flex: none;
  background: ${Studently.color.surface};
  box-shadow: inset 0 -1px #D0D7E1;
  font-family: ${Studently.type.bodySemi}, sans-serif;
}
.listing-section-nav .section-scroll {
  flex: 1;
  overflow-x: auto;
  scrollbar-width: none;
  overscroll-behavior-x: contain;
}
.listing-section-nav .section-scroll::-webkit-scrollbar { display: none; }
.listing-section-nav button + .section-scroll {
  mask-image: linear-gradient(to right, transparent, black 16px, black calc(100% - 16px), transparent);
}
.listing-section-nav .section-links {
  display: flex;
  width: max-content;
  height: 100%;
  gap: 2em;
  padding: 0 1.6em;
}
.listing-section-nav a {
  display: flex;
  align-items: center;
  position: relative;
  color: ${Studently.color.inkMuted};
  text-decoration: none;
  white-space: nowrap;
}
.listing-section-nav a:hover { color: ${Studently.color.ink}; }
.listing-section-nav a[aria-current] { color: ${Studently.color.primary}; }
.listing-section-nav a[aria-current]::after {
  content: "";
  position: absolute;
  bottom: 0;
  width: 100%;
  height: 3px;
  border-radius: 3px 3px 0 0;
  background: currentColor;
}
.listing-section-nav button {
  display: grid;
  place-items: center;
  flex: 0 0 42px;
  border: 0;
  background: transparent;
  color: ${Studently.color.ink};
  cursor: pointer;
}
.listing-section-nav button:hover:enabled { color: ${Studently.color.primary}; }
.listing-section-nav button:disabled { opacity: .3; cursor: default; }
.listing-section-nav :focus-visible { outline: 2px solid currentColor; outline-offset: -2px; }
`;

function motion(): ScrollBehavior {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth";
}

export function ListingSectionNav({ sections }: { sections: ListingSection[] }) {
  const { size } = useDesktopDesign();
  const nav = useRef<HTMLElement>(null);
  const viewport = useRef<HTMLDivElement>(null);
  const links = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(sections[0].id);
  const [overflow, setOverflow] = useState(false);
  const [atStart, setAtStart] = useState(true);
  const [atEnd, setAtEnd] = useState(false);
  const offset = size(LISTING_SECTION_OFFSET);
  const bottomTarget = useRef<string | null>(null);

  useLayoutEffect(() => {
    const shell = nav.current?.closest<HTMLElement>("#studently-web-shell");
    if (!shell) return;
    const targets = sections.map(({ id }) => shell.querySelector<HTMLElement>(`#${id}`));
    let previousTop = shell.scrollTop;
    const sync = () => {
      const top = shell.scrollTop;
      if (top < previousTop) bottomTarget.current = null;
      previousTop = top;
      // Short final sections can share the same maximum scroll position.
      if (top + shell.clientHeight >= shell.scrollHeight - 1) {
        setActive(bottomTarget.current ?? sections[sections.length - 1].id);
        return;
      }
      const line = shell.getBoundingClientRect().top + offset + size(12);
      let current = sections[0].id;
      for (const target of targets) {
        if (target && target.getBoundingClientRect().top <= line) current = target.id;
      }
      setActive(current);
    };
    const observer = new ResizeObserver(sync);
    observer.observe(shell);
    for (const target of targets) if (target) observer.observe(target);
    shell.addEventListener("scroll", sync, { passive: true });
    sync();
    return () => {
      observer.disconnect();
      shell.removeEventListener("scroll", sync);
    };
  }, [sections, offset, size]);

  useLayoutEffect(() => {
    const bar = nav.current!;
    const row = viewport.current!;
    const track = links.current!;
    const updateEdges = () => {
      setAtStart(row.scrollLeft < 1);
      setAtEnd(row.scrollLeft + row.clientWidth >= row.scrollWidth - 1);
    };
    const resize = new ResizeObserver(() => {
      setOverflow(track.scrollWidth > bar.clientWidth);
      updateEdges();
      revealActive(row, "auto");
    });
    resize.observe(bar);
    resize.observe(row);
    resize.observe(track);
    row.addEventListener("scroll", updateEdges, { passive: true });
    return () => {
      resize.disconnect();
      row.removeEventListener("scroll", updateEdges);
    };
  }, []);

  useLayoutEffect(() => {
    if (overflow) revealActive(viewport.current!, motion());
  }, [active, overflow]);

  function jump(id: string) {
    const shell = nav.current?.closest<HTMLElement>("#studently-web-shell");
    const target = shell?.querySelector<HTMLElement>(`#${id}`);
    if (!shell || !target) return;
    const top = shell.scrollTop + target.getBoundingClientRect().top - shell.getBoundingClientRect().top - offset;
    bottomTarget.current = top >= shell.scrollHeight - shell.clientHeight - 1 ? id : null;
    // A jump within the final viewport might not produce a scroll event.
    if (bottomTarget.current && shell.scrollTop + shell.clientHeight >= shell.scrollHeight - 1) {
      setActive(id);
    }
    shell.scrollTo({ top, behavior: motion() });
  }

  function arrow(back: boolean) {
    return (
      <button
        type="button"
        disabled={back ? atStart : atEnd}
        aria-label={back ? "Scroll sections left" : "Scroll sections right"}
        onClick={() => {
          const row = viewport.current!;
          row.scrollBy({ left: row.clientWidth * (back ? -0.8 : 0.8), behavior: motion() });
        }}
      >
        <Ionicons name={back ? "chevron-back" : "chevron-forward"} size={size(18)} color="currentColor" />
      </button>
    );
  }

  return (
    <nav
      ref={nav}
      aria-label="Listing sections"
      className="listing-section-nav"
      style={{ top: size(DESKTOP_SEARCH_HEADER.height), height: size(HEIGHT), fontSize: size(15) }}
    >
      <style>{css}</style>
      {overflow && arrow(true)}
      <div ref={viewport} className="section-scroll">
        <div ref={links} className="section-links">
          {sections.map(({ id, label }) => (
            <a
              key={id}
              href={`#${id}`}
              aria-current={id === active ? "location" : undefined}
              onClick={(event) => {
                if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
                event.preventDefault();
                jump(id);
              }}
            >
              {label}
            </a>
          ))}
        </div>
      </div>
      {overflow && arrow(false)}
    </nav>
  );
}

function revealActive(row: HTMLElement, behavior: ScrollBehavior) {
  const link = row.querySelector<HTMLElement>("[aria-current]");
  if (!link) return;
  const bounds = row.getBoundingClientRect();
  const rect = link.getBoundingClientRect();
  if (rect.left < bounds.left + 16 || rect.right > bounds.right - 16) {
    row.scrollBy({ left: rect.left - bounds.left + (rect.width - bounds.width) / 2, behavior });
  }
}
