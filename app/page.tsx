"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Mali, Noto_Sans_Thai } from "next/font/google";

const font = Noto_Sans_Thai({ subsets: ["thai", "latin"], weight: ["400", "500", "600", "700"] });
const noteFont = Mali({ subsets: ["thai", "latin"], weight: ["500", "600", "700"] });
const useIsoLayout = typeof window !== "undefined" ? useLayoutEffect : useEffect;

/* ---------- types & constants ---------- */
type Task = {
  id: string;
  title: string;
  time: string; // HH:mm
  done: boolean;
  date: string; // yyyy-mm-dd
  c?: number; // index สีพาสเทลของโพสต์อิท
};
type View = "single" | "grid";

const DAYS_SHORT = ["อา.", "จ.", "อ.", "พ.", "พฤ.", "ศ.", "ส."];
const MONTHS = [
  "มกราคม", "กุมภาพันธ์", "มีนาคม", "เมษายน", "พฤษภาคม", "มิถุนายน",
  "กรกฎาคม", "สิงหาคม", "กันยายน", "ตุลาคม", "พฤศจิกายน", "ธันวาคม",
];
const STORAGE_KEY = "todo-app-v1";
const MEMO_KEY = "todo-app-memos-v1";
const VIEW_KEY = "todo-app-view-v1";
const DAYS_BACK = 60;
const DAYS_FORWARD = 120;
const TILTS = [-1.2, 0.9, -0.6, 1.1];
const NEW_ID = "__new__";

/* สีพาสเทลของโพสต์อิท (bg = ปกติ, done = ตอนติ๊กเสร็จ) */
const PASTELS = [
  { bg: "#FFD6E0", done: "#F0E1E5" }, // ชมพู
  { bg: "#FFDCC2", done: "#F1E5DB" }, // พีช
  { bg: "#FFF1A8", done: "#EFEBCF" }, // เหลือง
  { bg: "#CDEFD6", done: "#E0EDE3" }, // มิ้นท์
  { bg: "#C9E5FA", done: "#DFEBF3" }, // ฟ้า
  { bg: "#DDD0FA", done: "#E8E2F2" }, // ม่วงลาเวนเดอร์
  { bg: "#F8D2F0", done: "#EDDDEA" }, // ชมพูอมม่วง
];
const randColor = () => Math.floor(Math.random() * PASTELS.length);
const hashStr = (s: string) => {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return h;
};
const colorOf = (t: Task) => PASTELS[(t.c ?? hashStr(t.id)) % PASTELS.length];
const tiltOf = (id: string) => TILTS[hashStr(id) % TILTS.length];

/* ---------- animations ---------- */
const CSS = `
html{-webkit-tap-highlight-color:transparent;-webkit-text-size-adjust:100%;text-size-adjust:100%}
body{touch-action:manipulation;overscroll-behavior-y:none}
@keyframes note-in{from{opacity:0;transform:translateY(16px) scale(.95)}to{opacity:1;transform:none}}
@keyframes note-out{to{opacity:0;transform:translateY(-14px) scale(.88)}}
@keyframes pop-a{0%{transform:scale(1)}35%{transform:scale(.93)}70%{transform:scale(1.03)}100%{transform:scale(1)}}
@keyframes pop-b{0%{transform:scale(1)}35%{transform:scale(.93)}70%{transform:scale(1.03)}100%{transform:scale(1)}}
@keyframes view-grid{from{opacity:0;transform:scale(1.12)}to{opacity:1;transform:none}}
@keyframes view-single{from{opacity:0;transform:scale(.88) rotate(-1.5deg)}to{opacity:1;transform:none}}
@keyframes paper-in{0%{opacity:0;transform:translateY(-12px) scale(1.3) rotate(var(--r,5deg))}55%{opacity:1}100%{opacity:1;transform:none}}
@keyframes stamp{0%{opacity:0;transform:scale(1.8) rotate(-14deg)}35%{opacity:1;transform:scale(1) rotate(-8deg)}75%{opacity:1;transform:scale(1) rotate(-8deg)}100%{opacity:0;transform:scale(1.05) rotate(-8deg)}}
@keyframes stamp-down{0%{opacity:0;transform:scale(2.2) rotate(-4deg)}55%{opacity:1;transform:scale(.92) rotate(-12deg)}78%{transform:scale(1.04) rotate(-12deg)}100%{opacity:.92;transform:scale(1) rotate(-12deg)}}
@keyframes float-away{0%{transform:none;opacity:1}100%{transform:translateY(-80px) scale(.8) rotate(7deg);opacity:0}}
@keyframes fade-in{from{opacity:0}to{opacity:1}}
@keyframes fade-up{from{opacity:0;transform:translateY(6px)}to{opacity:1;transform:none}}
@keyframes sheet-in{from{transform:translateY(100%)}to{transform:none}}
@keyframes ring{0%{transform:scale(1);opacity:.55}100%{transform:scale(1.9);opacity:0}}
@keyframes toast-in{from{opacity:0;transform:translateY(12px) scale(.96)}to{opacity:1;transform:none}}
.anim-note-in{animation:note-in .5s cubic-bezier(.22,1,.36,1) both}
.anim-note-out{animation:note-out .26s cubic-bezier(.4,0,1,1) forwards}
.anim-pop-a{animation:pop-a .4s cubic-bezier(.34,1.56,.64,1)}
.anim-pop-b{animation:pop-b .4s cubic-bezier(.34,1.56,.64,1)}
.anim-view-grid{animation:view-grid .55s cubic-bezier(.22,1,.36,1) both}
.anim-view-single{animation:view-single .55s cubic-bezier(.22,1,.36,1) both}
.anim-paper{animation:paper-in .65s cubic-bezier(.22,1,.36,1) both}
.anim-stamp{animation:stamp .9s cubic-bezier(.22,1,.36,1) forwards}
.anim-stamp-down{animation:stamp-down .55s cubic-bezier(.22,1,.36,1) both}
.anim-float{animation:float-away .45s cubic-bezier(.4,0,.2,1) forwards}
.anim-fade{animation:fade-in .25s ease both}
.anim-swap{animation:fade-up .35s cubic-bezier(.22,1,.36,1) both}
.anim-sheet{animation:sheet-in .42s cubic-bezier(.22,1,.36,1) both}
.anim-ring{animation:ring 1.4s cubic-bezier(0,0,.2,1) infinite}
.anim-toast{animation:toast-in .35s cubic-bezier(.22,1,.36,1) both}
@keyframes slide-r{from{opacity:0;transform:translateX(56px)}to{opacity:1;transform:none}}
@keyframes slide-l{from{opacity:0;transform:translateX(-56px)}to{opacity:1;transform:none}}
@keyframes sheet-out{from{transform:none}to{transform:translateY(100%)}}
@keyframes fade-out{from{opacity:1}to{opacity:0}}
.anim-slide-r{animation:slide-r .42s cubic-bezier(.22,1,.36,1) both}
.anim-slide-l{animation:slide-l .42s cubic-bezier(.22,1,.36,1) both}
.anim-sheet-out{animation:sheet-out .34s cubic-bezier(.4,0,.2,1) forwards}
.anim-fade-out{animation:fade-out .34s ease forwards}
@media (prefers-reduced-motion:reduce){*,*::before,*::after{animation-duration:.01ms!important;animation-iteration-count:1!important;transition-duration:.01ms!important;scroll-behavior:auto!important}}
`;

/* ---------- helpers ---------- */
const pad = (n: number) => String(n).padStart(2, "0");
const toKey = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const addDays = (d: Date, n: number) => {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  return x;
};
const buddhist = (d: Date) => d.getFullYear() + 543;
const uid = () => Math.random().toString(36).slice(2, 10);
const nowHM = () => {
  const d = new Date();
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
};
const vibrate = (ms: number) => {
  try {
    navigator.vibrate?.(ms);
  } catch {}
};
const saveView = (v: View) => {
  try {
    localStorage.setItem(VIEW_KEY, v);
  } catch {}
};

function seedTasks(todayKey: string): Task[] {
  const mk = (title: string, time: string, done = false): Task => ({
    id: uid(), title, time, done, date: todayKey, c: randColor(),
  });
  return [
    mk("วางแผนงานสัปดาห์นี้", "09:00"),
    mk("อ่านหนังสือ 20 หน้า", "12:30"),
    mk("ออกไปเดินเล่นรับลม", "17:00"),
    mk("ดื่มน้ำแก้วแรกของวัน", "07:00", true),
  ];
}

/* ---------- speech → tasks ---------- */
type SRAlt = { transcript: string };
type SRResult = { isFinal: boolean; 0: SRAlt };
type SREvent = { results: ArrayLike<SRResult> };
type SR = {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  maxAlternatives: number;
  start(): void;
  stop(): void;
  abort(): void;
  onresult: ((e: SREvent) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
};
type SRCtor = new () => SR;
const getSR = (): SRCtor | null => {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { SpeechRecognition?: SRCtor; webkitSpeechRecognition?: SRCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
};

const TH_NUM: Record<string, number> = {
  หนึ่ง: 1, สอง: 2, สาม: 3, สี่: 4, ห้า: 5, หก: 6, เจ็ด: 7, แปด: 8, เก้า: 9, สิบ: 10, สิบเอ็ด: 11, สิบสอง: 12,
};
const NUM = "(?<n>\\d{1,2}|สิบเอ็ด|สิบสอง|สิบ|หนึ่ง|สอง|สาม|สี่|ห้า|หก|เจ็ด|แปด|เก้า)";
const PRE = "(?:ตอน|เวลา)?\\s*";
const TAIL = "(?:\\s*(?<half>ครึ่ง)|\\s*(?<min>\\d{1,2})\\s*นาที)?";
type Groups = Record<string, string | undefined>;
const toN = (s?: string) => (s === undefined ? NaN : /^\d+$/.test(s) ? Number(s) : TH_NUM[s] ?? NaN);

const TIME_RULES: [RegExp, (g: Groups) => number][] = [
  [new RegExp(`${PRE}(?<h>\\d{1,2})\\s*[:.]\\s*(?<m>\\d{2})(?:\\s*(?:น\\.|นาฬิกา))?`), (g) => toN(g.h)],
  [new RegExp(`${PRE}${NUM}\\s*นาฬิกา${TAIL}`), (g) => toN(g.n)],
  [new RegExp(`${PRE}เที่ยงคืน`), () => 0],
  [new RegExp(`${PRE}ตี\\s*${NUM}${TAIL}`), (g) => toN(g.n)],
  [new RegExp(`${PRE}บ่าย\\s*(?:${NUM}\\s*)?(?:โมง)?(?:\\s*เย็น)?${TAIL}`), (g) => (g.n ? 12 + (toN(g.n) % 12) : 13)],
  [new RegExp(`${PRE}เที่ยง(?:วัน)?${TAIL}`), () => 12],
  [new RegExp(`${PRE}${NUM}\\s*ทุ่ม${TAIL}`), (g) => (18 + toN(g.n)) % 24],
  [
    new RegExp(`${PRE}${NUM}\\s*โมง\\s*(?<p>เช้า|เย็น|ค่ำ)?${TAIL}`),
    (g) => {
      const n = toN(g.n);
      if (g.p === "เช้า") return n;
      if (g.p) return n < 12 ? n + 12 : n;
      return n <= 5 ? n + 12 : n;
    },
  ],
];

function extractTime(s: string): { time: string | null; rest: string } {
  for (const [re, hourOf] of TIME_RULES) {
    const m = s.match(re);
    if (!m || m.index === undefined) continue;
    const g: Groups = m.groups ?? {};
    const h = hourOf(g);
    const min = g.m ? Number(g.m) : g.half ? 30 : g.min ? Number(g.min) : 0;
    if (!Number.isFinite(h) || h < 0 || h > 23 || min < 0 || min > 59) continue;
    return {
      time: `${pad(h)}:${pad(min)}`,
      rest: `${s.slice(0, m.index)} ${s.slice(m.index + m[0].length)}`,
    };
  }
  return { time: null, rest: s };
}

function cleanTitle(s: string) {
  let t = s.replace(/\s+/g, " ").trim();
  for (let i = 0; i < 2; i++) {
    t = t
      .replace(/^(?:ตอน|เวลา|ช่วง)\s*/, "")
      .replace(/\s*(?:ตอน|เวลา|ช่วง|นะ|น่ะ|ด้วย|ครับ|ค่ะ|คะ)$/, "")
      .trim();
  }
  return t;
}

function parseSpeech(raw: string): { title: string; time: string }[] {
  const text = raw
    .replace(/[๐-๙]/g, (d) => String("๐๑๒๓๔๕๖๗๘๙".indexOf(d)))
    .replace(/\s+/g, " ")
    .trim();
  if (!text) return [];
  const parts = text
    .split(/\s*(?:,|และก็|แล้วก็|จากนั้นก็|จากนั้น|ต่อด้วย|และ)\s*/)
    .map((s) => s.trim())
    .filter(Boolean);
  const out: { title: string; time: string; explicit: boolean }[] = [];
  for (const p of parts) {
    const { time, rest } = extractTime(p);
    const title = cleanTitle(rest);
    if (!title) {
      const last = out[out.length - 1];
      if (time && last && !last.explicit) {
        last.time = time;
        last.explicit = true;
      }
      continue;
    }
    out.push({ title, time: time ?? nowHM(), explicit: !!time });
  }
  return out.map(({ title, time }) => ({ title, time }));
}

/* ---------- icons ---------- */
type IconProps = { className?: string };
const Svg = ({ className = "w-5 h-5", children }: IconProps & { children: React.ReactNode }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden>
    {children}
  </svg>
);
const IconCheck = (p: IconProps) => <Svg {...p}><path d="M20 6 9 17l-5-5" /></Svg>;
const IconBell = (p: IconProps) => <Svg {...p}><path d="M6 8a6 6 0 1 1 12 0c0 7 3 9 3 9H3s3-2 3-9" /><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" /></Svg>;
const IconClock = (p: IconProps) => <Svg {...p}><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></Svg>;
const IconTrash = (p: IconProps) => <Svg {...p}><path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14" /></Svg>;
const IconMic = (p: IconProps) => <Svg {...p}><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5 11a7 7 0 0 0 14 0M12 18v3" /></Svg>;
const IconPlus = (p: IconProps) => <Svg {...p}><path d="M12 5v14M5 12h14" /></Svg>;
const IconCalendar = (p: IconProps) => <Svg {...p}><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M16 3v4M8 3v4M3 11h18" /></Svg>;
const IconChevL = (p: IconProps) => <Svg {...p}><path d="m15 18-6-6 6-6" /></Svg>;
const IconChevR = (p: IconProps) => <Svg {...p}><path d="m9 18 6-6-6-6" /></Svg>;
const IconStamp = (p: IconProps) => <Svg {...p}><path d="M5 22h14" /><path d="M19.27 13.73A2.5 2.5 0 0 0 17.5 13h-11A2.5 2.5 0 0 0 4 15.5V17a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-1.5c0-.66-.26-1.3-.73-1.77" /><path d="M14 13V8.5C14 7 15 7 15 5a3 3 0 0 0-3-3c-1.66 0-3 1-3 3s1 2 1 3.5V13" /></Svg>;
const IconStar = (p: IconProps) => <Svg {...p}><path d="m12 3 2.6 5.6 6.1.7-4.5 4.2 1.2 6-5.4-3-5.4 3 1.2-6L3.3 9.3l6.1-.7z" /></Svg>;

/* ---------- main ---------- */
export default function Home() {
  const [ready, setReady] = useState(false);
  const [today, setToday] = useState<Date>(() => new Date(0));
  const [selected, setSelected] = useState<Date>(() => new Date(0));
  const [tasks, setTasks] = useState<Task[]>([]);
  const [view, setView] = useState<View>("single");
  const [focusId, setFocusId] = useState<string | null>(null);
  const [voice, setVoice] = useState<{ final: string; interim: string } | null>(null);
  const [toast, setToast] = useState<{ msg: string; n: number } | null>(null);
  const [anchor, setAnchor] = useState<Date>(() => new Date(0));
  const [vis, setVis] = useState<{ m: number; y: number }>({ m: 0, y: 1970 });
  const [todayDir, setTodayDir] = useState<"left" | "right" | null>(null);
  const [memos, setMemos] = useState<Record<string, string>>({});
  const [cal, setCal] = useState<{ y: number; m: number } | null>(null);
  const [stuck, setStuck] = useState(false);
  const dateRef = useRef<HTMLElement>(null);
  const [stampMode, setStampMode] = useState(false);
  const [flipKey, setFlipKey] = useState<string | null>(null);
  const flipRef = useRef<Map<string, DOMRect> | null>(null);
  const [settled, setSettled] = useState<Set<string>>(() => new Set());
  const [floating, setFloating] = useState<Set<string>>(() => new Set());
  const tasksRef = useRef<Task[]>([]);
  tasksRef.current = tasks;
  const sinkTimers = useRef<Record<string, number[]>>({});

  const stripRef = useRef<HTMLDivElement>(null);
  const pinchRef = useRef<HTMLDivElement>(null);
  const zoomRef = useRef<HTMLDivElement>(null);
  const viewRef = useRef<View>("single");
  const actionsRef = useRef<{ toGrid: () => void; toSingle: (id: string | null) => void }>({
    toGrid: () => {},
    toSingle: () => {},
  });
  const recRef = useRef<SR | null>(null);
  const voiceTextRef = useRef("");
  const voiceErrRef = useRef<string | null>(null);
  const discardRef = useRef(false);

  // load from localStorage
  useEffect(() => {
    const now = new Date();
    setToday(now);
    setSelected(now);
    setAnchor(now);
    setVis({ m: now.getMonth(), y: now.getFullYear() });
    let loaded: Task[] | null = null;
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) loaded = JSON.parse(raw);
    } catch {}
    try {
      const rm = localStorage.getItem(MEMO_KEY);
      if (rm) setMemos(JSON.parse(rm));
    } catch {}
    try {
      // จำมุมมองล่าสุด (โน้ตเต็ม / 3 ช่อง) ที่ผู้ใช้เลือกไว้
      const sv = localStorage.getItem(VIEW_KEY);
      if (sv === "grid" || sv === "single") {
        viewRef.current = sv;
        setView(sv);
      }
    } catch {}
    const initial = loaded ?? seedTasks(toKey(now));
    setTasks(initial);
    setSettled(new Set(initial.filter((t) => t.done).map((t) => t.id)));
    setReady(true);
  }, []);

  useEffect(() => {
    if (!ready) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(tasks));
    } catch {}
  }, [tasks, ready]);

  useEffect(() => {
    if (!ready) return;
    try {
      localStorage.setItem(MEMO_KEY, JSON.stringify(memos));
    } catch {}
  }, [memos, ready]);

  useEffect(() => {
    if (!ready) return;
    saveView(view);
  }, [view, ready]);

  // block browser zoom (pinch, iOS gestures, ctrl +/-)
  useEffect(() => {
    const prevent = (e: Event) => e.preventDefault();
    const onTouchMove = (e: TouchEvent) => {
      if (e.touches.length > 1) e.preventDefault();
    };
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && ["+", "-", "=", "0"].includes(e.key)) e.preventDefault();
    };
    const opts: AddEventListenerOptions = { passive: false };
    document.addEventListener("gesturestart", prevent, opts);
    document.addEventListener("gesturechange", prevent, opts);
    document.addEventListener("gestureend", prevent, opts);
    document.addEventListener("touchmove", onTouchMove, opts);
    window.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("gesturestart", prevent);
      document.removeEventListener("gesturechange", prevent);
      document.removeEventListener("gestureend", prevent);
      document.removeEventListener("touchmove", onTouchMove);
      window.removeEventListener("keydown", onKey);
    };
  }, []);

  const toGrid = () => {
    vibrate(8);
    saveView("grid");
    setFlipKey(flipRef.current ? toKey(selected) : null);
    setView("grid");
  };
  const toSingle = (id: string | null) => {
    vibrate(8);
    saveView("single");
    setFocusId(id);
    setView("single");
  };
  useEffect(() => {
    viewRef.current = view;
    actionsRef.current = { toGrid, toSingle };
  });

  // pinch (2 fingers) to switch views + ctrl/trackpad pinch on desktop
  useEffect(() => {
    if (!ready) return;
    const area = pinchRef.current;
    const zoom = zoomRef.current;
    if (!area || !zoom) return;

    const g = {
      active: false,
      fired: false,
      start: 0,
      base: 1,
      mx: 0,
      my: 0,
      last: 1, // ระยะนิ้วล่าสุด
      lastS: 1, // สเกลล่าสุด
      timer: 0,
      bases: [] as { el: HTMLElement; dx: number; dy: number }[],
    };
    let lastWheel = 0;
    const dist = (t: TouchList) => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
    const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
    const noteAt = (x: number, y: number) =>
      document.elementFromPoint(x, y)?.closest<HTMLElement>("[data-note-id]")?.dataset.noteId ?? null;
    const noteEls = () => Array.from(zoom.querySelectorAll<HTMLElement>("[data-note-id]"));
    const clearNotes = (animated: boolean) => {
      g.bases.forEach(({ el }) => {
        if (!el.isConnected) return;
        el.style.transition = animated ? "transform .6s cubic-bezier(.22,1,.36,1)" : "none";
        el.style.transform = "";
      });
    };
    // จำตำแหน่งโน้ตของมุมมองปัจจุบัน ไว้ใช้ทำแอนิเมชันตามนิ้ว
    const capture = () => {
      const r = zoom.getBoundingClientRect();
      const zs = zoom.offsetWidth ? r.width / zoom.offsetWidth : 1;
      const cx = r.left + r.width / 2;
      const single = viewRef.current === "single";
      g.bases = noteEls().map((el) => {
        const nr = el.getBoundingClientRect();
        const ex = nr.left + nr.width / 2;
        const ey = nr.top + nr.height / 2;
        return single ? { el, dx: (ex - cx) / zs, dy: 0 } : { el, dx: (ex - g.mx) / zs, dy: (ey - g.my) / zs };
      });
    };
    // มุมมองโน้ตเต็ม: โน้ตค่อย ๆ หดและขยับเข้าหากันตามนิ้วที่จีบ
    const squeeze = (p: number) => {
      g.bases.forEach(({ el, dx }) => {
        el.style.transition = "transform .14s ease-out";
        el.style.transform = `translateX(${-dx * 0.28 * p}px) scale(${1 - 0.22 * p})`;
      });
    };
    // มุมมอง 3 ช่อง: โน้ตค่อย ๆ ขยายและแยกออกจากจุดที่ถ่างนิ้ว
    const spread = (q: number) => {
      g.bases.forEach(({ el, dx, dy }) => {
        el.style.transition = "transform .14s ease-out";
        el.style.transform = `translate(${dx * 0.22 * q}px, ${dy * 0.22 * q}px) scale(${1 + 0.16 * q})`;
      });
    };
    const reset = () => {
      zoom.style.transition = "transform .6s cubic-bezier(.22,1,.36,1)";
      zoom.style.transform = "";
      clearNotes(true);
    };
    // เก็บตำแหน่งโน้ตตอนนี้ไว้ แล้วให้ตารางค่อย ๆ เรียงต่อจากตรงนั้น (FLIP)
    const goGrid = () => {
      const m = new Map<string, DOMRect>();
      noteEls().forEach((el) => m.set(el.dataset.noteId as string, el.getBoundingClientRect()));
      flipRef.current = m;
      actionsRef.current.toGrid();
    };
    // หลังสลับมุมมอง: ปล่อยให้แอนิเมชันเดินต่อโดยไม่ถูกตัด แล้วค่อยกลับมาตามนิ้วต่อในมุมมองใหม่
    const afterFire = () => {
      g.fired = true;
      g.bases = [];
      g.base = g.lastS;
      g.start = g.last || 1;
      window.clearTimeout(g.timer);
      g.timer = window.setTimeout(() => {
        if (!g.active) return;
        g.base = g.lastS;
        g.start = g.last || 1;
        capture();
        g.fired = false;
      }, 800);
    };

    const onStart = (e: TouchEvent) => {
      if (e.touches.length !== 2) return;
      window.clearTimeout(g.timer);
      g.active = true;
      g.fired = false;
      g.base = 1;
      g.start = dist(e.touches) || 1;
      g.last = g.start;
      g.lastS = 1;
      g.mx = (e.touches[0].clientX + e.touches[1].clientX) / 2;
      g.my = (e.touches[0].clientY + e.touches[1].clientY) / 2;
      const r = zoom.getBoundingClientRect();
      zoom.style.transformOrigin = `${g.mx - r.left}px ${g.my - r.top}px`;
      zoom.style.transition = "none";
      capture();
    };
    const onMove = (e: TouchEvent) => {
      if (!g.active || e.touches.length !== 2) return;
      e.preventDefault();
      const d = dist(e.touches);
      const ratio = d / g.start;
      // ขยับตามนิ้วแบบนุ่ม ๆ เหมือนกระดาษเอียงเล็กน้อย (ต่อเนื่องแม้สลับมุมมองไปแล้ว จนกว่าจะปล่อยมือ)
      const s = Math.min(1.3, Math.max(0.75, g.base * ratio));
      g.last = d;
      g.lastS = s;
      zoom.style.transition = "transform .14s ease-out";
      zoom.style.transform = `scale(${s}) rotate(${(1 - s) * 6}deg)`;
      if (g.fired) return;
      const v = viewRef.current;
      if (v === "single") squeeze(clamp01((1 - ratio) / 0.2));
      else spread(clamp01((ratio - 1) / 0.25));
      if (v === "single" && ratio < 0.8) {
        goGrid();
        afterFire();
      } else if (v === "grid" && ratio > 1.25) {
        actionsRef.current.toSingle(noteAt(g.mx, g.my));
        afterFire();
      }
    };
    const onEnd = (e: TouchEvent) => {
      if (g.active && e.touches.length < 2) {
        g.active = false;
        window.clearTimeout(g.timer);
        reset();
      }
    };
    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey) return;
      e.preventDefault();
      if (!area.contains(e.target as Node)) return;
      const now = Date.now();
      if (now - lastWheel < 500) return;
      if (e.deltaY > 2 && viewRef.current === "single") {
        lastWheel = now;
        goGrid();
      } else if (e.deltaY < -2 && viewRef.current === "grid") {
        lastWheel = now;
        actionsRef.current.toSingle(noteAt(e.clientX, e.clientY));
      }
    };

    area.addEventListener("touchstart", onStart, { passive: true });
    area.addEventListener("touchmove", onMove, { passive: false });
    area.addEventListener("touchend", onEnd);
    area.addEventListener("touchcancel", onEnd);
    window.addEventListener("wheel", onWheel, { passive: false });
    return () => {
      window.clearTimeout(g.timer);
      area.removeEventListener("touchstart", onStart);
      area.removeEventListener("touchmove", onMove);
      area.removeEventListener("touchend", onEnd);
      area.removeEventListener("touchcancel", onEnd);
      window.removeEventListener("wheel", onWheel);
    };
  }, [ready]);

  // FLIP: โน้ตค่อย ๆ ย่อและเรียงเข้าช่องตอนจีบเป็น 3 ช่อง
  useIsoLayout(() => {
    if (view !== "grid") return;
    const from = flipRef.current;
    flipRef.current = null;
    const root = zoomRef.current;
    if (!from || !root) return;
    const vw = window.innerWidth;
    const zs = root.offsetWidth ? root.getBoundingClientRect().width / root.offsetWidth : 1;
    Array.from(root.querySelectorAll<HTMLElement>("[data-note-id]")).forEach((el, i) => {
      const first = from.get(el.dataset.noteId as string);
      if (!first) return;
      const last = el.getBoundingClientRect();
      if (!last.width) return;
      const off = first.right < 0 || first.left > vw;
      let dx = (first.left + first.width / 2 - (last.left + last.width / 2)) / zs;
      const dy = (first.top + first.height / 2 - (last.top + last.height / 2)) / zs;
      const sc = first.width / last.width;
      if (off) dx = Math.sign(dx) * Math.min(Math.abs(dx), vw * 0.7);
      el.animate(
        [
          { transform: `translate(${dx}px, ${dy}px) scale(${sc})`, opacity: off ? 0 : 1 },
          { transform: "none", opacity: 1 },
        ],
        { duration: 720, delay: Math.min(i, 10) * 40, easing: "cubic-bezier(.22,1,.36,1)", fill: "backwards" }
      );
    });
  }, [view]);

  // toast auto hide
  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast(null), 2400);
    return () => clearTimeout(id);
  }, [toast]);
  const showToast = useCallback((msg: string) => setToast((t) => ({ msg, n: (t?.n ?? 0) + 1 })), []);

  // stop mic on unmount
  useEffect(
    () => () => {
      discardRef.current = true;
      recRef.current?.abort();
    },
    []
  );

  const selectedKey = toKey(selected);
  const todayKey = toKey(today);
  const isToday = selectedKey === todayKey;

  const days = useMemo(
    () => Array.from({ length: DAYS_BACK + DAYS_FORWARD + 1 }, (_, i) => addDays(anchor, i - DAYS_BACK)),
    [anchor]
  );

  const scrollStripTo = useCallback((key: string, behavior: ScrollBehavior = "smooth") => {
    const c = stripRef.current;
    const el = c?.querySelector<HTMLElement>(`[data-key="${key}"]`);
    if (!c || !el) return;
    c.scrollTo({ left: el.offsetLeft - (c.clientWidth - el.clientWidth) / 2, behavior });
  }, []);

  // center the selected day in the strip
  useEffect(() => {
    if (!ready) return;
    scrollStripTo(selectedKey);
  }, [selectedKey, ready, days, scrollStripTo]);

  // เดือน/ปีเปลี่ยนตามวันที่แสดงอยู่ + ปุ่ม "วันนี้" ที่ขอบเมื่อวันนี้หลุดจอ
  const updateStrip = useCallback(() => {
    const c = stripRef.current;
    if (!c || c.children.length < 2) return;
    const first = c.children[0] as HTMLElement;
    const step = (c.children[1] as HTMLElement).offsetLeft - first.offsetLeft;
    if (step <= 0) return;
    const idx = Math.min(
      days.length - 1,
      Math.max(0, Math.floor((c.scrollLeft + c.clientWidth / 2 - first.offsetLeft) / step))
    );
    const d = days[idx];
    setVis((v) => (v.m === d.getMonth() && v.y === d.getFullYear() ? v : { m: d.getMonth(), y: d.getFullYear() }));
    const el = c.querySelector<HTMLElement>(`[data-key="${todayKey}"]`);
    let dir: "left" | "right" | null = null;
    if (!el) dir = todayKey < toKey(days[0]) ? "left" : "right";
    else if (el.offsetLeft + el.offsetWidth < c.scrollLeft + 6) dir = "left";
    else if (el.offsetLeft > c.scrollLeft + c.clientWidth - 6) dir = "right";
    setTodayDir(dir);
  }, [days, todayKey]);

  useEffect(() => {
    if (!ready) return;
    const id = requestAnimationFrame(updateStrip);
    return () => cancelAnimationFrame(id);
  }, [ready, updateStrip]);

  // เงาใต้แถบวันที่ตอนที่มันลอยติดขอบบน
  useEffect(() => {
    if (!ready) return;
    const onScroll = () => setStuck((dateRef.current?.getBoundingClientRect().top ?? 1) <= 0.5);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [ready]);

  const dayTasks = useMemo(() => {
    const list = tasks.filter((t) => t.date === selectedKey);
    const isBack = (t: Task) => t.done && settled.has(t.id);
    return [...list.filter((t) => !isBack(t)), ...list.filter(isBack)];
  }, [tasks, selectedKey, settled]);
  const markedDates = useMemo(() => {
    const set = new Set<string>();
    tasks.forEach((t) => set.add(t.date));
    Object.entries(memos).forEach(([k, v]) => {
      if (v.trim()) set.add(k);
    });
    return set;
  }, [tasks, memos]);
  const doneCount = dayTasks.filter((t) => t.done).length;
  const percent = dayTasks.length ? Math.round((doneCount / dayTasks.length) * 100) : 0;

  const toggle = (id: string) => {
    vibrate(12);
    const cur = tasksRef.current.find((t) => t.id === id);
    const willDone = !!cur && !cur.done;
    sinkTimers.current[id]?.forEach((tm) => clearTimeout(tm));
    sinkTimers.current[id] = [];
    setTasks((ts) => ts.map((t) => (t.id === id ? { ...t, done: !t.done } : t)));
    if (!willDone) {
      setSettled((st) => {
        if (!st.has(id)) return st;
        const n = new Set(st);
        n.delete(id);
        return n;
      });
      setFloating((f) => {
        if (!f.has(id)) return f;
        const n = new Set(f);
        n.delete(id);
        return n;
      });
      return;
    }
    // ประทับตราแล้ว รอสักครู่ ให้โน้ตลอยไปอยู่หลังสุด แล้วใบที่ยังไม่ทำเลื่อนมาแทน
    // ถ้าไม่มีใบที่ยังไม่ทำเหลือให้เลื่อนเข้ามา ก็ไม่ต้องขยับอะไรเลย
    const idx = dayTasks.findIndex((t) => t.id === id);
    const hasNext = dayTasks.slice(idx + 1).some((t) => t.id !== id && !t.done);
    const settle = () => {
      const t = tasksRef.current.find((x) => x.id === id);
      if (!t?.done) return;
      setFloating((f) => {
        if (!f.has(id)) return f;
        const n = new Set(f);
        n.delete(id);
        return n;
      });
      // ไม่มีงานที่ยังไม่ทำเหลือ = ไม่มีอะไรให้เลื่อนเข้ามาแทน ปล่อยโน้ตไว้ที่เดิม
      if (!tasksRef.current.some((x) => x.date === t.date && !x.done)) return;
      setSettled((st) => new Set(st).add(id));
    };
    if (!hasNext) {
      sinkTimers.current[id] = [window.setTimeout(settle, 900)];
      return;
    }
    if (viewRef.current === "grid") {
      // มุมมอง 3 ช่อง: ไม่ลอยหาย รอตราประทับลงเสร็จแล้วสลับตำแหน่งกันเลย
      sinkTimers.current[id] = [window.setTimeout(settle, 800)];
      return;
    }
    sinkTimers.current[id] = [
      window.setTimeout(() => setFloating((f) => new Set(f).add(id)), 850),
      window.setTimeout(settle, 1300),
    ];
  };
  const remove = (id: string) => setTasks((ts) => ts.filter((t) => t.id !== id));
  const edit = (id: string, patch: Partial<Task>) =>
    setTasks((ts) => ts.map((t) => (t.id === id ? { ...t, ...patch } : t)));
  const add = (title: string, time: string, c: number) =>
    setTasks((ts) => [...ts, { id: uid(), title, time, done: false, date: selectedKey, c }]);
  const addMany = (items: { title: string; time: string }[]) => {
    const created: Task[] = items.map((it) => ({
      id: uid(), title: it.title, time: it.time, done: false, date: selectedKey, c: randColor(),
    }));
    setTasks((ts) => [...ts, ...created]);
    return created;
  };
  const clearFocus = useCallback(() => setFocusId(null), []);
  const setMemo = (key: string, text: string) =>
    setMemos((m) => {
      const n = { ...m };
      if (text) n[key] = text;
      else delete n[key];
      return n;
    });
  const outOfRange = (k: string) => k < toKey(days[0]) || k > toKey(days[days.length - 1]);
  const pickDate = (d: Date) => {
    if (outOfRange(toKey(d))) setAnchor(d);
    setSelected(d);
    setVis({ m: d.getMonth(), y: d.getFullYear() });
  };
  const goToday = () => {
    if (outOfRange(todayKey)) setAnchor(today);
    setSelected(today);
    scrollStripTo(todayKey);
  };
  const openCal = () => setCal({ y: selected.getFullYear(), m: selected.getMonth() });
  const toggleStamp = () => {
    vibrate(10);
    const next = !stampMode;
    setStampMode(next);
    showToast(next ? "แตะโน้ตที่ต้องการเพื่อประทับตรา" : "ปิดโหมดตราประทับแล้ว");
  };

  /* ---------- voice ---------- */
  const startVoice = () => {
    if (recRef.current) {
      recRef.current.stop();
      return;
    }
    const Ctor = getSR();
    if (!Ctor) {
      showToast("เบราว์เซอร์นี้ยังไม่รองรับการพูดสั่งงาน");
      return;
    }
    const rec = new Ctor();
    rec.lang = "th-TH";
    rec.interimResults = true;
    rec.continuous = false;
    rec.maxAlternatives = 1;
    discardRef.current = false;
    voiceTextRef.current = "";
    voiceErrRef.current = null;

    rec.onresult = (e) => {
      let fin = "";
      let inter = "";
      for (let i = 0; i < e.results.length; i++) {
        const r = e.results[i];
        if (r.isFinal) fin += r[0].transcript;
        else inter += r[0].transcript;
      }
      voiceTextRef.current = `${fin} ${inter}`.trim();
      setVoice({ final: fin, interim: inter });
    };
    rec.onerror = (e) => {
      voiceErrRef.current = e.error;
    };
    rec.onend = () => {
      recRef.current = null;
      setVoice(null);
      if (discardRef.current) return;
      const err = voiceErrRef.current;
      if (err === "not-allowed" || err === "service-not-allowed") {
        showToast("กรุณาอนุญาตให้ใช้ไมโครโฟนก่อนนะ");
        return;
      }
      const items = parseSpeech(voiceTextRef.current);
      if (!items.length) {
        showToast(err === "network" ? "เชื่อมต่อไม่ได้ ลองใหม่อีกครั้งนะ" : "ไม่ได้ยินเสียง ลองพูดอีกครั้งนะ");
        return;
      }
      const created = addMany(items);
      setFocusId(created[0].id);
      vibrate(20);
      showToast(`บันทึกแล้ว ${created.length} งาน`);
    };

    recRef.current = rec;
    setVoice({ final: "", interim: "" });
    try {
      rec.start();
      vibrate(10);
    } catch {
      recRef.current = null;
      setVoice(null);
      showToast("เริ่มฟังไม่สำเร็จ ลองใหม่อีกครั้งนะ");
    }
  };
  const stopVoice = () => recRef.current?.stop();
  const cancelVoice = () => {
    discardRef.current = true;
    recRef.current?.abort();
  };

  const headline =
    dayTasks.length === 0
      ? "วันนี้ยังว่างอยู่เลย"
      : percent === 100
      ? "เยี่ยมมาก! ทำครบแล้ว"
      : percent >= 50
      ? "ใกล้เสร็จแล้ว สู้ ๆ!"
      : percent > 0
      ? "เริ่มต้นได้ดีแล้วนะ!"
      : "มาเริ่มกันทีละอย่างนะ";

  return (
    <div className={`${font.className} min-h-screen bg-[#EDE9DC]`}>
      <style dangerouslySetInnerHTML={{ __html: CSS }} />
      <div className="relative mx-auto min-h-screen w-full max-w-[430px] overflow-x-clip bg-[#FFFDF5] pb-32 text-[#2B2A26] shadow-sm">
        {/* header */}
        <header className="flex items-center justify-between px-5 pt-5">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#F7E28C]">
              <IconCheck className="h-4 w-4" />
            </span>
            <span className="text-lg font-semibold">ละมุน</span>
          </div>
          <button
            aria-label="การแจ้งเตือน"
            className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#FAF3D6] transition duration-200 active:scale-90"
          >
            <IconBell className="h-[18px] w-[18px]" />
          </button>
        </header>

        {ready && (
          <main className="anim-fade px-5">
            {/* progress */}
            <section className="mt-6 flex items-center justify-between rounded-3xl bg-[#F7E28C] p-5">
              <div className="min-w-0 flex-1 pr-3">
                <p key={headline} className="anim-swap text-[17px] font-semibold">{headline}</p>
                <p className="mt-1 text-xs text-[#6F6540]">
                  สำเร็จแล้ว {doneCount} จาก {dayTasks.length} งาน{isToday ? "วันนี้" : "ของวันนี้"}
                </p>
                <div className="mt-4 h-1.5 w-full overflow-hidden rounded-full bg-[#E8D07A]">
                  <div
                    className="h-full rounded-full bg-[#4A4527] transition-[width] duration-700 ease-[cubic-bezier(.22,1,.36,1)]"
                    style={{ width: `${percent}%` }}
                  />
                </div>
              </div>
              <div className="flex h-[60px] w-[60px] shrink-0 items-center justify-center rounded-full bg-[#FDF3C4] text-sm font-bold">
                <span key={percent} className="anim-swap">{percent}%</span>
              </div>
            </section>

            {/* date strip (sticky) */}
            <section
              ref={dateRef}
              className={`sticky top-0 z-20 -mx-5 mt-4 bg-[#FFFDF5] px-5 pb-2 transition-shadow duration-300 ${
                stuck ? "shadow-[0_8px_14px_-10px_rgba(74,69,39,0.35)]" : ""
              }`}
              style={{ paddingTop: "calc(env(safe-area-inset-top) + 8px)" }}
            >
              <div className="flex items-center justify-between">
                <h2 key={`${vis.m}-${vis.y}`} className="anim-swap text-base font-semibold">
                  {MONTHS[vis.m]} {vis.y + 543}
                </h2>
                <div className="flex items-center gap-2">
                  {!isToday && (
                    <button
                      onClick={goToday}
                      className="anim-fade rounded-full bg-[#F3EDD3] px-3 py-1 text-xs font-medium transition duration-200 active:scale-90"
                    >
                      วันนี้
                    </button>
                  )}
                  <button
                    onClick={openCal}
                    aria-label="เปิดปฏิทินทั้งเดือน"
                    className="flex h-8 w-8 items-center justify-center rounded-full bg-[#F7E28C] transition duration-200 active:scale-90"
                  >
                    <IconCalendar className="h-4 w-4" />
                  </button>
                </div>
              </div>
              <div className="relative -mx-5 mt-3">
                <div
                  ref={stripRef}
                  onScroll={updateStrip}
                  className="relative flex gap-1 overflow-x-auto scroll-smooth px-5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
                >
                  {days.map((d) => {
                    const k = toKey(d);
                    const active = k === selectedKey;
                    const hasTask = markedDates.has(k);
                    return (
                      <button
                        key={k}
                        data-key={k}
                        onClick={() => setSelected(d)}
                        className={`flex w-[52px] shrink-0 flex-col items-center gap-1.5 rounded-2xl py-2.5 transition-all duration-300 ease-[cubic-bezier(.22,1,.36,1)] active:scale-90 ${
                          active ? "bg-[#F7E28C]" : "hover:bg-[#F8F2DA]"
                        }`}
                      >
                        <span className={`text-[11px] transition-colors duration-300 ${active ? "text-[#5E5530]" : "text-[#8A867A]"}`}>
                          {DAYS_SHORT[d.getDay()]}
                        </span>
                        <span className={`text-[17px] font-semibold ${k === todayKey && !active ? "text-[#B8860B]" : ""}`}>
                          {d.getDate()}
                        </span>
                        <span
                          className={`h-1 w-1 rounded-full transition-colors duration-300 ${
                            hasTask ? (active ? "bg-[#4A4527]" : "bg-[#D9A15A]") : "bg-transparent"
                          }`}
                        />
                      </button>
                    );
                  })}
                </div>
                {todayDir && (
                  <button
                    key={todayDir}
                    onClick={goToday}
                    aria-label="กลับไปวันนี้"
                    className={`anim-fade absolute top-1/2 z-10 flex w-[52px] -translate-y-1/2 flex-col items-center gap-1.5 rounded-2xl bg-[#F7E28C] py-2.5 shadow-[0_6px_14px_rgba(120,100,20,0.25)] transition-transform duration-200 active:scale-90 ${
                      todayDir === "left" ? "left-2" : "right-2"
                    }`}
                  >
                    <span className="text-[11px] text-[#5E5530]">{DAYS_SHORT[today.getDay()]}</span>
                    <span className="text-[17px] font-semibold">{today.getDate()}</span>
                    {todayDir === "left" ? (
                      <IconChevL className="h-3 w-3 text-[#4A4527]" />
                    ) : (
                      <IconChevR className="h-3 w-3 text-[#4A4527]" />
                    )}
                  </button>
                )}
              </div>
            </section>

            {/* notes area (pinch here) */}
            <div ref={pinchRef} style={{ touchAction: "pan-x pan-y" }}>
              <div className="mt-5 flex items-center gap-2">
                <h2 className="text-base font-semibold">
                  {isToday ? "งานของวันนี้" : `งานวันที่ ${selected.getDate()}`}
                </h2>
                <span key={dayTasks.length} className="anim-swap rounded-full bg-[#F3EDD3] px-2 py-0.5 text-[11px] font-medium">
                  {dayTasks.length}
                </span>
              </div>

              <div ref={zoomRef} className="will-change-transform">
                {view === "single" ? (
                  <div key={`s-${selectedKey}`} className="anim-view-single">
                    <NoteCarousel
                      tasks={dayTasks}
                      focusId={focusId}
                      onFocused={clearFocus}
                      onToggle={toggle}
                      onRemove={remove}
                      onEdit={edit}
                      onAdd={add}
                      stampMode={stampMode}
                      floatingIds={floating}
                    />
                  </div>
                ) : (
                  <div key={`g-${selectedKey}`} className={flipKey === selectedKey ? "" : "anim-view-grid"}>
                    <NoteGrid
                      tasks={dayTasks}
                      focusId={focusId}
                      onFocused={clearFocus}
                      onOpen={(id) => toSingle(id)}
                      onToggle={toggle}
                      flip={flipKey === selectedKey}
                      stampMode={stampMode}
                      floatingIds={floating}
                    />
                  </div>
                )}
              </div>
            </div>

            <DayMemo
              key={selectedKey}
              label={isToday ? "โน้ตสำคัญของวันนี้" : `โน้ตสำคัญวันที่ ${selected.getDate()}`}
              value={memos[selectedKey] ?? ""}
              onChange={(v) => setMemo(selectedKey, v)}
            />
          </main>
        )}
      </div>

      {/* mic button */}
      {ready && (
        <div
          className="pointer-events-none fixed inset-x-0 bottom-0 z-30 mx-auto flex max-w-[430px] items-center justify-end gap-3 px-5"
          style={{ paddingBottom: "calc(env(safe-area-inset-bottom) + 20px)" }}
        >
          <button
            onClick={toggleStamp}
            aria-label="ตราประทับ"
            aria-pressed={stampMode}
            className={`pointer-events-auto flex h-14 w-14 items-center justify-center rounded-full shadow-[0_10px_24px_rgba(74,69,39,0.25)] transition-all duration-300 ease-[cubic-bezier(.34,1.56,.64,1)] active:scale-90 ${
              stampMode ? "scale-110 bg-[#C2563F] text-white" : "bg-[#F7E28C] text-[#4A4527]"
            }`}
          >
            <IconStamp className="h-6 w-6" />
          </button>
          <button
            onClick={startVoice}
            aria-label="พูดเพื่อเพิ่มงาน"
            className="anim-note-in pointer-events-auto flex h-14 w-14 items-center justify-center rounded-full bg-[#4A4527] text-[#FFE680] shadow-[0_10px_24px_rgba(74,69,39,0.35)] transition-transform duration-200 ease-[cubic-bezier(.34,1.56,.64,1)] hover:scale-105 active:scale-90"
          >
            <IconMic className="h-6 w-6" />
          </button>
        </div>
      )}

      {/* listening sheet */}
      {voice && (
        <div className="fixed inset-0 z-40 mx-auto max-w-[430px]">
          <div className="anim-fade absolute inset-0 bg-[#2B2A26]/25 backdrop-blur-[2px]" onClick={cancelVoice} />
          <div
            className="anim-sheet absolute inset-x-0 bottom-0 rounded-t-[28px] bg-[#FFFDF5] px-6 pt-4 shadow-[0_-10px_30px_rgba(0,0,0,0.12)]"
            style={{ paddingBottom: "calc(env(safe-area-inset-bottom) + 24px)" }}
          >
            <div className="mx-auto h-1 w-10 rounded-full bg-[#E3DCC0]" />
            <p className="mt-4 text-center text-sm font-medium text-[#8A867A]">กำลังฟัง… พูดงานที่ต้องทำได้เลย</p>
            <div
              className={`${noteFont.className} mt-4 min-h-[96px] rounded-2xl bg-[#FFF2B3] px-4 py-3 text-xl font-semibold leading-snug text-[#3A3520] shadow-[0_5px_0_rgba(60,48,8,0.55)]`}
            >
              {voice.final || voice.interim ? (
                <>
                  {voice.final}
                  <span className="text-[#3A3520]/45 transition-colors duration-200">{voice.interim}</span>
                </>
              ) : (
                <span className="text-base font-medium text-[#3A3520]/40">
                  เช่น “ประชุมบ่ายสามโมง แล้วก็ ซื้อนมหกโมงเย็น”
                </span>
              )}
            </div>
            <div className="mt-6 flex items-center justify-between">
              <button
                onClick={cancelVoice}
                className="w-20 text-left text-sm font-medium text-[#8A867A] transition duration-200 active:scale-95"
              >
                ยกเลิก
              </button>
              <div className="relative h-16 w-16">
                <span className="anim-ring absolute inset-0 rounded-full bg-[#F7E28C]" />
                <span className="anim-ring absolute inset-0 rounded-full bg-[#F7E28C]" style={{ animationDelay: ".7s" }} />
                <button
                  onClick={stopVoice}
                  aria-label="หยุดและบันทึก"
                  className="relative z-10 flex h-16 w-16 items-center justify-center rounded-full bg-[#4A4527] text-[#FFE680] transition-transform duration-200 active:scale-90"
                >
                  <IconMic className="h-7 w-7" />
                </button>
              </div>
              <button
                onClick={stopVoice}
                className="w-20 text-right text-sm font-semibold text-[#4A4527] transition duration-200 active:scale-95"
              >
                บันทึก
              </button>
            </div>
          </div>
        </div>
      )}

      {/* full month calendar */}
      {cal && (
        <CalendarSheet
          cal={cal}
          setCal={setCal}
          selectedKey={selectedKey}
          todayKey={todayKey}
          today={today}
          marked={markedDates}
          onPick={pickDate}
          onClose={() => setCal(null)}
        />
      )}

      {/* toast */}
      {toast && (
        <div
          key={toast.n}
          className="pointer-events-none fixed inset-x-0 z-50 flex justify-center px-5"
          style={{ bottom: "calc(env(safe-area-inset-bottom) + 92px)" }}
        >
          <div className="anim-toast rounded-full bg-[#2B2A26] px-4 py-2 text-sm text-[#FFFDF5] shadow-lg">{toast.msg}</div>
        </div>
      )}
    </div>
  );
}

/* ---------- stamp (serrated "สำเร็จ" seal) ---------- */
const SEAL_PTS = (() => {
  const n = 28;
  const R = 48;
  const r = 44.5;
  return Array.from({ length: n * 2 }, (_, i) => {
    const ang = (Math.PI * i) / n - Math.PI / 2;
    const rad = i % 2 ? r : R;
    return `${(50 + rad * Math.cos(ang)).toFixed(2)},${(50 + rad * Math.sin(ang)).toFixed(2)}`;
  }).join(" ");
})();

function StampMark({ size, animate }: { size: number; animate: boolean }) {
  return (
    <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
      <svg
        viewBox="0 0 100 100"
        width={size}
        height={size}
        className={`${noteFont.className} mix-blend-multiply text-[#C2563F] ${animate ? "anim-stamp-down" : ""}`}
        style={animate ? undefined : { transform: "rotate(-12deg)", opacity: 0.92 }}
        aria-hidden
      >
        <polygon points={SEAL_PTS} fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinejoin="round" />
        <circle cx="50" cy="50" r="38" fill="none" stroke="currentColor" strokeWidth="1.6" />
        <path d="M39 38l8 8 14-15" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
        <text x="50" y="69" textAnchor="middle" fontSize="19" fontWeight="700" fill="currentColor">
          สำเร็จ
        </text>
      </svg>
    </div>
  );
}

/* ---------- reorder animation (FLIP) ---------- */
function useFlipReorder(
  ref: React.RefObject<HTMLElement | null>,
  sig: string,
  onReorder?: () => void,
  swap = false
) {
  const pos = useRef<Map<string, { x: number; y: number }>>(new Map());
  const order = useRef<string[]>([]);
  useIsoLayout(() => {
    const c = ref.current;
    if (!c) return;
    const els = Array.from(c.children) as HTMLElement[];
    const ids = els.map((el) => el.dataset.noteId ?? "");
    const next = new Map<string, { x: number; y: number }>();
    els.forEach((el, i) => next.set(ids[i], { x: el.offsetLeft, y: el.offsetTop }));
    const prev = pos.current;
    const prevOrder = order.current;
    const same = prevOrder.length === ids.length && ids.every((id) => prev.has(id));
    if (same && prevOrder.join("|") !== ids.join("|")) {
      onReorder?.();
      els.forEach((el, i) => {
        const o = prev.get(ids[i]);
        const n = next.get(ids[i]);
        if (!o || !n) return;
        if (swap) {
          if (o.x === n.x && o.y === n.y) return;
          const dx = o.x - n.x;
          const dy = o.y - n.y;
          const back = i > prevOrder.indexOf(ids[i]);
          el.animate(
            back
              ? [
                  { transform: `translate(${dx}px, ${dy}px) scale(1)` },
                  { transform: `translate(${dx / 2}px, ${dy / 2}px) scale(1.12)`, offset: 0.5 },
                  { transform: "none" },
                ]
              : [{ transform: `translate(${dx}px, ${dy}px)` }, { transform: "none" }],
            { duration: 700, easing: "cubic-bezier(.22,1,.36,1)" }
          );
          return;
        }
        if (i > prevOrder.indexOf(ids[i])) {
          // ใบที่ไปอยู่หลังสุด ค่อย ๆ โผล่ตรงที่ใหม่
          el.animate(
            [
              { opacity: 0, transform: "scale(.9)" },
              { opacity: 1, transform: "none" },
            ],
            { duration: 500, delay: 250, easing: "ease-out", fill: "backwards" }
          );
        } else if (o.x !== n.x || o.y !== n.y) {
          // ใบที่เหลือเลื่อนเข้ามาแทนที่อย่างนุ่มนวล (เลื่อนจากที่เดิม + จางเข้า + ขยายเล็กน้อย)
          el.animate(
            [
              { transform: `translate(${o.x - n.x}px, ${o.y - n.y}px) scale(.94)`, opacity: 0.4 },
              { transform: "none", opacity: 1 },
            ],
            { duration: 850, easing: "cubic-bezier(.22,1,.36,1)" }
          );
        }
      });
    }
    pos.current = next;
    order.current = ids;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sig]);
}

/* ---------- post-it carousel (single view) ---------- */
function NoteCarousel({
  tasks,
  focusId,
  onFocused,
  onToggle,
  onRemove,
  onEdit,
  onAdd,
  stampMode,
  floatingIds,
}: {
  tasks: Task[];
  focusId: string | null;
  onFocused: () => void;
  onToggle: (id: string) => void;
  onRemove: (id: string) => void;
  onEdit: (id: string, patch: Partial<Task>) => void;
  onAdd: (title: string, time: string, c: number) => void;
  stampMode: boolean;
  floatingIds: Set<string>;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const prevLen = useRef(tasks.length);
  const first = useRef(true);
  const [page, setPage] = useState(0);
  const pageRef = useRef(0);
  const snapTimer = useRef(0);
  const total = tasks.length + 1;
  // หลังโน้ตที่ประทับลอยไปหลังสุด ให้หน้าจอค้างอยู่ที่ช่องเดิม = ใบใหม่ที่เลื่อนมาแทน
  // ปิด scroll-snap ชั่วคราว กันเบราว์เซอร์ดีดกลับไปหาโน้ตใบเดิมที่ถูกย้ายตำแหน่ง
  useFlipReorder(ref, tasks.map((t) => t.id).join("|"), () => {
    const c = ref.current;
    if (!c) return;
    c.style.scrollSnapType = "none";
    goTo(pageRef.current, "auto");
    window.clearTimeout(snapTimer.current);
    snapTimer.current = window.setTimeout(() => {
      if (ref.current) ref.current.style.scrollSnapType = "";
    }, 950);
  });

  useEffect(() => () => window.clearTimeout(snapTimer.current), []);

  const goTo = (i: number, behavior: ScrollBehavior = "smooth") => {
    const c = ref.current;
    const el = c?.children[i] as HTMLElement | undefined;
    if (!c || !el) return;
    c.scrollTo({ left: el.offsetLeft - (c.clientWidth - el.clientWidth) / 2, behavior });
  };

  // jump to a focused note (from grid / voice) or to the blank page after adding
  useEffect(() => {
    const grew = tasks.length > prevLen.current;
    prevLen.current = tasks.length;
    if (focusId) {
      const idx = focusId === NEW_ID ? tasks.length : tasks.findIndex((t) => t.id === focusId);
      if (idx >= 0) {
        const behavior: ScrollBehavior = first.current ? "auto" : "smooth";
        requestAnimationFrame(() => goTo(idx, behavior));
      }
      onFocused();
    } else if (grew && !first.current) {
      goTo(tasks.length);
    }
    first.current = false;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tasks.length, focusId]);

  const onScroll = () => {
    const c = ref.current;
    if (!c) return;
    const mid = c.scrollLeft + c.clientWidth / 2;
    let best = 0;
    let bestDist = Infinity;
    Array.from(c.children).forEach((child, i) => {
      const el = child as HTMLElement;
      const dist = Math.abs(el.offsetLeft + el.clientWidth / 2 - mid);
      if (dist < bestDist) {
        bestDist = dist;
        best = i;
      }
    });
    pageRef.current = best;
    setPage(best);
  };

  return (
    <section className="mt-2">
      <div
        ref={ref}
        onScroll={onScroll}
        style={{ overflowAnchor: "none" }}
        className="relative -mx-5 flex snap-x snap-mandatory gap-4 overflow-x-auto overscroll-x-contain px-[8%] py-5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {tasks.map((t) => (
          <div
            key={t.id}
            data-note-id={t.id}
            className={`w-[84%] shrink-0 snap-center ${floatingIds.has(t.id) ? "anim-float" : ""}`}
          >
            <Note
              task={t}
              tilt={tiltOf(t.id)}
              onToggle={() => onToggle(t.id)}
              onRemove={() => onRemove(t.id)}
              onEdit={(patch) => onEdit(t.id, patch)}
              stampMode={stampMode}
            />
          </div>
        ))}
        <div data-note-id={NEW_ID} className="w-[84%] shrink-0 snap-center">
          <BlankNote tilt={TILTS[tasks.length % TILTS.length]} onAdd={onAdd} />
        </div>
      </div>

      <div className="flex items-center justify-center gap-1.5">
        {Array.from({ length: total }, (_, i) => (
          <button
            key={i}
            onClick={() => goTo(i)}
            aria-label={`หน้า ${i + 1}`}
            className={`h-1.5 rounded-full transition-all duration-500 ease-[cubic-bezier(.22,1,.36,1)] ${
              i === page ? "w-5 bg-[#4A4527]" : "w-1.5 bg-[#D8D0A8]"
            }`}
          />
        ))}
      </div>
    </section>
  );
}

/* ---------- note grid (zoomed-out view, 3 columns) ---------- */
function NoteGrid({
  tasks,
  focusId,
  onFocused,
  onOpen,
  onToggle,
  flip,
  stampMode,
  floatingIds,
}: {
  tasks: Task[];
  focusId: string | null;
  onFocused: () => void;
  onOpen: (id: string) => void;
  onToggle: (id: string) => void;
  flip: boolean;
  stampMode: boolean;
  floatingIds: Set<string>;
}) {
  const ref = useRef<HTMLDivElement>(null);

  useFlipReorder(ref, tasks.map((t) => t.id).join("|"), undefined, true);

  useEffect(() => {
    if (!focusId) return;
    const el = ref.current?.querySelector<HTMLElement>(`[data-note-id="${focusId}"]`);
    el?.scrollIntoView({ behavior: "smooth", block: "center" });
    onFocused();
  }, [focusId, onFocused]);

  return (
    <section className="mt-2">
      <div ref={ref} className="grid grid-cols-3 gap-3 py-4">
        {tasks.map((t, i) => (
          <GridNote
            key={t.id}
            task={t}
            index={i}
            flip={flip}
            stampMode={stampMode}
            floating={floatingIds.has(t.id)}
            onOpen={() => onOpen(t.id)}
            onToggle={() => onToggle(t.id)}
          />
        ))}
        <div
          data-note-id={NEW_ID}
          className={flip ? "" : "anim-paper"}
          style={
            flip
              ? undefined
              : ({
                  animationDelay: `${Math.min(tasks.length, 11) * 45}ms`,
                  "--r": `${tasks.length % 2 ? -5 : 5}deg`,
                } as React.CSSProperties)
          }
        >
          <button
            type="button"
            onClick={() => onOpen(NEW_ID)}
            aria-label="เขียนงานใหม่"
            className="flex aspect-square w-full items-center justify-center rounded-sm border-2 border-dashed border-[#D8C77A] text-[#B8A55A] transition duration-200 hover:bg-[#FFF8D9] active:scale-95"
          >
            <IconPlus className="h-6 w-6" />
          </button>
        </div>
      </div>
    </section>
  );
}

function GridNote({
  task,
  index,
  flip,
  stampMode,
  onOpen,
  onToggle,
}: {
  task: Task;
  index: number;
  flip: boolean;
  stampMode: boolean;
  floating: boolean;
  onOpen: () => void;
  onToggle: () => void;
}) {
  const [paper, setPaper] = useState(() => !flip);
  const [burst, setBurst] = useState(0);
  const tilt = tiltOf(task.id) * 1.6;
  const col = colorOf(task);

  const tap = () => {
    if (stampMode) {
      onToggle();
      setBurst((b) => b + 1);
    } else {
      onOpen();
    }
  };

  return (
    <div
      data-note-id={task.id}
      className={paper ? "anim-paper" : ""}
      onAnimationEnd={(e) => {
        if (e.target === e.currentTarget) setPaper(false);
      }}
      style={
        paper
          ? ({
              animationDelay: `${Math.min(index, 11) * 45}ms`,
              "--r": `${index % 2 ? -5 : 5}deg`,
            } as React.CSSProperties)
          : undefined
      }
    >
      <button
        type="button"
        onClick={tap}
        aria-label={task.title}
        className={`relative flex aspect-square w-full select-none flex-col rounded-sm p-2.5 text-left shadow-[0_5px_0_rgba(60,48,8,0.6)] transition-[background-color,box-shadow,scale] duration-300 ease-[cubic-bezier(.22,1,.36,1)] [-webkit-touch-callout:none] active:scale-95 active:shadow-[0_2px_0_rgba(60,48,8,0.6)]`}
        style={{ background: task.done ? col.done : col.bg, rotate: `${tilt}deg` }}
      >
        <span
          className={`${noteFont.className} line-clamp-4 break-words text-[13px] font-semibold leading-snug transition-colors duration-300 ${
            task.done ? "text-[#3A3520]/55" : "text-[#3A3520]"
          }`}
        >
          {task.title}
        </span>
        <span className="mt-auto text-[10px] text-[#4A4527]/70">{task.time}</span>
        {task.done && <StampMark key={burst} size={68} animate={burst > 0} />}
      </button>
    </div>
  );
}

/* ---------- note (existing task) ---------- */
function Note({
  task,
  tilt,
  onToggle,
  onRemove,
  onEdit,
  stampMode,
}: {
  task: Task;
  tilt: number;
  onToggle: () => void;
  onRemove: () => void;
  onEdit: (patch: Partial<Task>) => void;
  stampMode: boolean;
}) {
  const [editing, setEditing] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [burst, setBurst] = useState(0);
  const taRef = useRef<HTMLTextAreaElement>(null);
  const col = colorOf(task);

  const remove = () => {
    if (leaving) return;
    setLeaving(true);
    window.setTimeout(onRemove, 240);
  };
  const flip = () => {
    onToggle();
    setBurst((b) => b + 1);
  };

  // แตะที่โน้ต = แก้ไขข้อความ (โฟกัสทันทีให้คีย์บอร์ดเด้ง)
  const onNoteClick = (e: React.MouseEvent) => {
    if ((e.target as HTMLElement).closest("button,input,label")) return;
    if (stampMode) {
      taRef.current?.blur();
      flip();
      return;
    }
    if (task.done) return;
    if (!editing) taRef.current?.focus();
  };

  return (
    <div className={leaving ? "anim-note-out" : burst === 0 ? "anim-note-in" : burst % 2 ? "anim-pop-a" : "anim-pop-b"}>
      <div
        onClick={onNoteClick}
        className="relative flex h-[320px] cursor-text select-none flex-col rounded-sm p-5 shadow-[0_7px_0_rgba(60,48,8,0.6)] transition-[background-color,box-shadow] duration-500 ease-[cubic-bezier(.22,1,.36,1)] [-webkit-touch-callout:none]"
        style={{ background: task.done ? col.done : col.bg, rotate: `${tilt}deg` }}
      >
        <div className="flex items-center justify-end">
          <button
            onClick={remove}
            aria-label="ลบงาน"
            className="text-[#4A4527]/50 transition duration-200 hover:text-[#C2563F] active:scale-90"
          >
            <IconTrash className="h-5 w-5" />
          </button>
        </div>

        <textarea
          ref={taRef}
          value={task.title}
          readOnly={task.done}
          onChange={(e) => onEdit({ title: e.target.value })}
          onFocus={(e) => {
            setEditing(true);
            const el = e.currentTarget;
            requestAnimationFrame(() => {
              const len = el.value.length;
              el.setSelectionRange(len, len);
            });
          }}
          onBlur={() => {
            setEditing(false);
            if (!task.title.trim()) remove();
          }}
          className={`${noteFont.className} mt-3 w-full flex-1 resize-none bg-transparent text-[28px] font-semibold leading-[1.3] outline-none transition-colors duration-300 ${
            editing ? "pointer-events-auto select-text" : "pointer-events-none"
          } ${task.done ? "text-[#3A3520]/55" : "text-[#3A3520]"}`}
        />

        <label className="mt-2 flex items-center gap-1.5 text-sm text-[#4A4527]/80">
          <IconClock className="h-4 w-4" />
          <input
            type="time"
            value={task.time}
            disabled={task.done}
            onChange={(e) => onEdit({ time: e.target.value })}
            className="bg-transparent outline-none"
          />
        </label>

        {task.done && <StampMark key={burst} size={150} animate={burst > 0} />}
      </div>
    </div>
  );
}

/* ---------- blank note (write a new task) ---------- */
function BlankNote({ tilt, onAdd }: { tilt: number; onAdd: (title: string, time: string, c: number) => void }) {
  const [title, setTitle] = useState("");
  const [time, setTime] = useState("09:00");
  const [ci, setCi] = useState(randColor);

  const submit = () => {
    if (!title.trim()) return;
    onAdd(title.trim(), time, ci);
    setTitle("");
    setCi(randColor());
    vibrate(12);
  };

  return (
    <div className="anim-note-in">
      <div
        className="flex h-[320px] flex-col rounded-sm p-5 shadow-[0_7px_0_rgba(60,48,8,0.6)] transition-[background-color] duration-500"
        style={{ background: PASTELS[ci].bg, rotate: `${tilt}deg` }}
      >
        <textarea
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="เขียนงานใหม่ตรงนี้…"
          className={`${noteFont.className} w-full flex-1 resize-none bg-transparent text-[28px] font-semibold leading-[1.3] text-[#3A3520] outline-none placeholder:text-[#3A3520]/30`}
        />
        <div className="mt-2 flex items-center justify-between">
          <label className="flex items-center gap-1.5 text-sm text-[#4A4527]/80">
            <IconClock className="h-4 w-4" />
            <input
              type="time"
              value={time}
              onChange={(e) => setTime(e.target.value)}
              className="bg-transparent outline-none"
            />
          </label>
          <button
            onClick={submit}
            disabled={!title.trim()}
            className="rounded-full bg-[#4A4527] px-4 py-1.5 text-sm font-semibold text-[#FFF2B3] transition-all duration-300 ease-[cubic-bezier(.34,1.56,.64,1)] active:scale-90 disabled:opacity-30"
          >
            แปะโน้ต
          </button>
        </div>
      </div>
    </div>
  );
}

/* ---------- important note of the day ---------- */
function DayMemo({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
}) {
  const ref = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }, [value]);

  return (
    <section className="anim-swap mt-4 pb-2">
      <h2 className="flex items-center gap-1.5 text-base font-semibold">
        <IconStar className="h-4 w-4 text-[#E5604D]" />
        {label}
      </h2>
      <div
        className="relative mt-4 rounded-sm px-5 pb-4 pt-6 shadow-[0_7px_0_rgba(110,40,28,0.6)]"
        style={{ background: "#FFCFC7", rotate: "-0.6deg" }}
      >
        <span className="absolute -top-2 left-1/2 h-4 w-4 -translate-x-1/2 rounded-full bg-[#E5604D] shadow-[0_3px_5px_rgba(120,30,20,0.35)]" />
        <textarea
          ref={ref}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          rows={3}
          placeholder="เขียนสิ่งสำคัญที่ห้ามลืมไว้ตรงนี้…"
          className={`${noteFont.className} block min-h-[88px] w-full resize-none bg-transparent text-xl font-semibold leading-[1.4] text-[#4A2A24] outline-none placeholder:text-[#4A2A24]/35`}
        />
      </div>
    </section>
  );
}

/* ---------- full month calendar ---------- */
function CalendarSheet({
  cal,
  setCal,
  selectedKey,
  todayKey,
  today,
  marked,
  onPick,
  onClose,
}: {
  cal: { y: number; m: number };
  setCal: (v: { y: number; m: number }) => void;
  selectedKey: string;
  todayKey: string;
  today: Date;
  marked: Set<string>;
  onPick: (d: Date) => void;
  onClose: () => void;
}) {
  const lead = new Date(cal.y, cal.m, 1).getDay();
  const count = new Date(cal.y, cal.m + 1, 0).getDate();
  const cells: (number | null)[] = [
    ...Array.from({ length: lead }, () => null),
    ...Array.from({ length: count }, (_, i) => i + 1),
  ];
  const [closing, setClosing] = useState(false);
  const [entered, setEntered] = useState(false);
  const [slide, setSlide] = useState<"l" | "r" | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const swipeRef = useRef<HTMLDivElement>(null);
  const touch = useRef({ x: 0, y: 0, t: 0, axis: "" as "" | "x" | "y", dx: 0, dy: 0, busy: false });
  const timers = useRef<number[]>([]);

  // ล็อกพื้นหลังไม่ให้เลื่อนขึ้นลงขณะเปิดปฏิทิน (รวมถึงบน iOS)
  useEffect(() => {
    const html = document.documentElement;
    const prevBody = document.body.style.overflow;
    const prevHtml = html.style.overflow;
    document.body.style.overflow = "hidden";
    html.style.overflow = "hidden";
    const root = rootRef.current;
    const stop = (e: Event) => e.preventDefault();
    root?.addEventListener("touchmove", stop, { passive: false });
    root?.addEventListener("wheel", stop, { passive: false });
    return () => {
      document.body.style.overflow = prevBody;
      html.style.overflow = prevHtml;
      root?.removeEventListener("touchmove", stop);
      root?.removeEventListener("wheel", stop);
      timers.current.forEach((id) => clearTimeout(id));
    };
  }, []);

  // ปิดแบบถูกดึงลงอย่างนุ่มนวล (ต่อจากตำแหน่งที่ลากอยู่) แล้วค่อยถอดชีตออก
  const closeWith = (fn?: () => void) => {
    if (closing) return;
    setClosing(true);
    const p = panelRef.current;
    if (p) {
      const from = p.style.transform || "translateY(0px)";
      p.style.transition = "none";
      p.animate([{ transform: from }, { transform: "translateY(110%)" }], {
        duration: 360,
        easing: "cubic-bezier(.32,.72,0,1)",
        fill: "forwards",
      });
    }
    fn?.();
    timers.current.push(window.setTimeout(onClose, 380));
  };

  const shift = (n: number) => {
    const d = new Date(cal.y, cal.m + n, 1);
    setSlide(n > 0 ? "r" : "l");
    setCal({ y: d.getFullYear(), m: d.getMonth() });
  };

  // ปัดซ้าย/ขวาเปลี่ยนเดือน (ตามนิ้ว แล้วสไลด์ออก/เข้า) และลากลงเพื่อปิด
  const movingEl = () => swipeRef.current?.firstElementChild as HTMLElement | null;
  const onTS = (e: React.TouchEvent) => {
    if (touch.current.busy || closing || e.touches.length !== 1) return;
    const t = e.touches[0];
    touch.current = { ...touch.current, x: t.clientX, y: t.clientY, t: Date.now(), axis: "", dx: 0, dy: 0 };
  };
  const onTM = (e: React.TouchEvent) => {
    const s = touch.current;
    if (s.busy || closing || e.touches.length !== 1) return;
    const dx = e.touches[0].clientX - s.x;
    const dy = e.touches[0].clientY - s.y;
    if (!s.axis) {
      if (Math.abs(dx) > 8 && Math.abs(dx) > Math.abs(dy)) s.axis = "x";
      else if (Math.abs(dy) > 8) s.axis = "y";
    }
    if (s.axis === "x") {
      s.dx = dx;
      const el = movingEl();
      if (!el) return;
      el.style.transition = "none";
      el.style.transform = `translateX(${dx * 0.85}px)`;
      el.style.opacity = String(Math.max(0.35, 1 - Math.abs(dx) / 320));
    } else if (s.axis === "y") {
      s.dy = Math.max(0, dy);
      const p = panelRef.current;
      if (!p) return;
      p.style.transition = "none";
      p.style.transform = `translateY(${s.dy * 0.9}px)`;
    }
  };
  const onTE = () => {
    const s = touch.current;
    const axis = s.axis;
    s.axis = "";
    if (axis === "y") {
      const p = panelRef.current;
      const fast = s.dy / Math.max(1, Date.now() - s.t) > 0.6;
      if (s.dy > 110 || (fast && s.dy > 30)) {
        closeWith();
      } else if (p) {
        p.style.transition = "transform .38s cubic-bezier(.22,1,.36,1)";
        p.style.transform = "";
        timers.current.push(
          window.setTimeout(() => {
            if (p) p.style.transition = "";
          }, 400)
        );
      }
      s.dy = 0;
      return;
    }
    const el = movingEl();
    if (axis !== "x" || !el || s.busy) return;
    const w = el.clientWidth || 300;
    const fast = Math.abs(s.dx) / Math.max(1, Date.now() - s.t) > 0.5;
    if (Math.abs(s.dx) > w * 0.22 || (fast && Math.abs(s.dx) > 24)) {
      const dir = s.dx < 0 ? 1 : -1;
      s.busy = true;
      el.style.transition = "transform .22s cubic-bezier(.4,0,1,1), opacity .22s ease-in";
      el.style.transform = `translateX(${-dir * w * 0.5}px)`;
      el.style.opacity = "0";
      timers.current.push(
        window.setTimeout(() => {
          shift(dir);
          s.busy = false;
        }, 200)
      );
    } else {
      el.style.transition = "transform .38s cubic-bezier(.22,1,.36,1), opacity .38s ease";
      el.style.transform = "";
      el.style.opacity = "";
    }
  };

  return (
    <div
      ref={rootRef}
      className={`fixed inset-0 z-40 mx-auto max-w-[430px] ${closing ? "pointer-events-none" : ""}`}
      style={{ touchAction: "none" }}
    >
      <div
        className={`${closing ? "anim-fade-out" : "anim-fade"} absolute inset-0 bg-[#2B2A26]/25 backdrop-blur-[2px]`}
        onClick={() => closeWith()}
      />
      <div
        ref={panelRef}
        onTouchStart={onTS}
        onTouchMove={onTM}
        onTouchEnd={onTE}
        onTouchCancel={onTE}
        onAnimationEnd={(e) => {
          if (e.target === e.currentTarget) setEntered(true);
        }}
        className={`${entered ? "" : "anim-sheet"} absolute inset-x-0 bottom-0 rounded-t-[28px] bg-[#FFFDF5] px-6 pt-4 shadow-[0_-10px_30px_rgba(0,0,0,0.12)]`}
        style={{ paddingBottom: "calc(env(safe-area-inset-bottom) + 20px)" }}
      >
        <div className="mx-auto h-1 w-10 rounded-full bg-[#E3DCC0]" />

        <div className="mt-5 flex items-center justify-between">
          <h3 key={`${cal.y}-${cal.m}`} className="anim-swap text-lg font-semibold">
            {MONTHS[cal.m]} {cal.y + 543}
          </h3>
          <div className="flex items-center gap-1 text-[#4A4527]">
            <button
              onClick={() => shift(-1)}
              aria-label="เดือนก่อนหน้า"
              className="flex h-9 w-9 items-center justify-center rounded-full transition duration-200 hover:bg-[#F3EDD3] active:scale-90"
            >
              <IconChevL className="h-5 w-5" />
            </button>
            <button
              onClick={() => shift(1)}
              aria-label="เดือนถัดไป"
              className="flex h-9 w-9 items-center justify-center rounded-full transition duration-200 hover:bg-[#F3EDD3] active:scale-90"
            >
              <IconChevR className="h-5 w-5" />
            </button>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-7 text-center text-xs text-[#8A867A]">
          {DAYS_SHORT.map((d) => (
            <span key={d} className="py-1">{d}</span>
          ))}
        </div>

        <div ref={swipeRef} className="overflow-hidden">
          <div
            key={`${cal.y}-${cal.m}`}
            className={`${slide === "r" ? "anim-slide-r" : slide === "l" ? "anim-slide-l" : "anim-swap"} mt-1 grid grid-cols-7 gap-y-1`}
          >
            {cells.map((d, i) => {
              if (d === null) return <span key={`e${i}`} />;
              const k = `${cal.y}-${pad(cal.m + 1)}-${pad(d)}`;
              const active = k === selectedKey;
              const isT = k === todayKey;
              return (
                <div key={k} className="flex justify-center">
                  <button
                    onClick={() => closeWith(() => onPick(new Date(cal.y, cal.m, d)))}
                    className={`relative flex h-10 w-10 items-center justify-center rounded-full text-[15px] transition-all duration-200 active:scale-90 ${
                      active
                        ? "bg-[#F7E28C] font-semibold"
                        : isT
                        ? "font-semibold text-[#B8860B] ring-1 ring-[#E8D07A]"
                        : "hover:bg-[#F8F2DA]"
                    }`}
                  >
                    {d}
                    {marked.has(k) && (
                      <span
                        className={`absolute bottom-1 h-1 w-1 rounded-full ${active ? "bg-[#4A4527]" : "bg-[#D9A15A]"}`}
                      />
                    )}
                  </button>
                </div>
              );
            })}
          </div>
        </div>

        <button
          onClick={() => closeWith(() => onPick(today))}
          className="mx-auto mt-4 block rounded-full px-4 py-1.5 text-sm font-medium text-[#4A4527] transition duration-200 hover:bg-[#F3EDD3] active:scale-95"
        >
          ไปวันนี้
        </button>
      </div>
    </div>
  );
}