"use client";

/**
 * Nukkad: hyperlocal, voice-first inventory app.
 * Drop this file in as app/page.tsx (or app/nukkad/page.tsx).
 *
 * - Single file, no extra packages (icons are inline SVG, styles are scoped under `.nk`)
 * - Uses the Geist font configured by app/layout.tsx
 * - Screens: login -> setup -> home (shopper) / dashboard (shop owner)
 *            home -> shop (reserve) / request (upvote + alerts)
 */

import Image from "next/image";
import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import { INITIAL_INVENTORY, type Item } from "../lib/demo-inventory";
import { supabase } from "../lib/supabase";
/* ------------------------------------------------------------------ */
/* Types + data                                                        */
/* ------------------------------------------------------------------ */

type Screen = "login" | "setup" | "home" | "shop" | "request" | "dashboard";
type Role = "shopper" | "shop";

type FormState = { name: string; price: string; qty: string; barcode?: string };

const SHOP = {
  name: "Sharma Kirana",
  fullName: "Sharma Kirana Store",
  walkMins: 2,
  phone: "+910000000000", // TODO: real shop number
  mapsQuery: "Sharma Kirana Store Lajpat Nagar", // TODO: real address / coordinates
};

const LOW_STOCK_AT = 2;

const ALERTS = [
  {
    id: "a1",
    status: "available" as const,
    name: "Sugar-free biscuits",
    note: "Sharma Kirana just stocked this item based on your request!",
  },
  {
    id: "a2",
    status: "pending" as const,
    name: "Organic Honey 500g",
    note: "Alert sent to 5 nearby shops. We'll notify you when it's back.",
    waiting: 19,
  },
];

const CHIPS = ["Available Now", "Under 5 min walk", "Groceries"];

const QUICK_CATEGORIES = [
  { label: "Dairy & Bread", icon: "🥛", image: "/dairy-bread.png", tone: "blue", matches: ["milk", "bread", "dairy"] },
  { label: "Snacks & Munchies", icon: "🍪", image: "/snacks-munchies.png", tone: "orange", matches: ["biscuit", "cookie", "maggi", "noodle", "snack", "tea", "thums"] },
  { label: "Fruits & Veggies", icon: "🥕", image: "/fruits-veggies.png", tone: "green", matches: ["fruit", "vegetable", "veggie", "carrot", "tomato", "potato", "onion"] },
  { label: "Atta, Rice & Dal", icon: "🌾", image: "/atta-rice-dal.png", tone: "pink", matches: ["atta", "rice", "dal", "flour", "wheat"] },
] as const;
type QuickCategoryLabel = (typeof QUICK_CATEGORIES)[number]["label"];

/* ------------------------------------------------------------------ */
/* Voice helpers (Web Speech API, optional)                            */
/* ------------------------------------------------------------------ */

type SpeechRecognitionLike = {
  lang: string;
  interimResults: boolean;
  onresult:
    | ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void)
    | null;
  onend: (() => void) | null;
  onerror: (() => void) | null;
  start: () => void;
  stop: () => void;
};
type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

/** Spoken stock updates: "add 10 Amul butter at 30 rupees", "sold 2 atta", "butter khatam" */
const NUM_WORDS = new Map<string, number>(
  Object.entries({
    zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7,
    eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13,
    fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18,
    nineteen: 19, twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60,
    seventy: 70, eighty: 80, ninety: 90, hundred: 100, thousand: 1000,
  })
);
const FILLER = new Set([
  "add", "added", "stock", "stocked", "received", "receive", "got", "sold", "sell", "remove",
  "reduce", "less", "set", "now", "total", "only", "quantity", "qty", "count", "to",
  "packets", "packet", "pack", "packs", "pieces", "piece", "units", "unit", "of", "the",
  "and", "out", "left", "more", "new", "item", "items", "please", "hai", "ho", "gaya",
  "khatam", "kg", "gm", "grams", "g", "ml", "litre", "litres", "l", "price", "cost",
  "rate", "rupee", "rupees", "rs", "inr", "at", "for", "worth",
]);
const PRICE_MARKERS = new Set(["price", "cost", "rate", "rupee", "rupees", "rs", "inr", "at", "for", "worth"]);
const QUANTITY_MARKERS = new Set(["quantity", "qty", "count", "stock", "add", "added", "received", "receive", "got", "sold", "sell", "remove", "reduce", "less", "set", "total", "now", "only", "to"]);
const QUANTITY_UNITS = new Set(["packets", "packet", "pack", "packs", "pieces", "piece", "units", "unit"]);

type NumberSpan = { start: number; end: number; value: number };

function wordsToNumber(words: string[]) {
  let total = 0;
  let current = 0;

  for (const word of words) {
    const value = NUM_WORDS.get(word);
    if (value === undefined || word === "zero") continue;
    if (word === "hundred") {
      current = (current || 1) * 100;
    } else if (word === "thousand") {
      total += (current || 1) * 1000;
      current = 0;
    } else {
      current += value;
    }
  }

  return total + current;
}

function numberSpans(words: string[]): NumberSpan[] {
  const spans: NumberSpan[] = [];

  for (let i = 0; i < words.length;) {
    if (/^\d+$/.test(words[i])) {
      spans.push({ start: i, end: i + 1, value: Number(words[i]) });
      i += 1;
      continue;
    }

    if (!NUM_WORDS.has(words[i])) {
      i += 1;
      continue;
    }

    const start = i;
    const phrase: string[] = [];
    while (i < words.length && (NUM_WORDS.has(words[i]) || words[i] === "and")) {
      phrase.push(words[i]);
      i += 1;
    }
    spans.push({ start, end: i, value: wordsToNumber(phrase) });
  }

  return spans;
}

// Speech engines mis-spell brand names, so match on the first 4 letters too.
const sameWord = (a: string, b: string) =>
  a === b || (a.length > 3 && b.length > 3 && a.slice(0, 4) === b.slice(0, 4));

function parseStockUpdate(text: string, items: Item[]) {
  const t = text.toLowerCase().replace(/\u20b9/g, " ").replace(/\brs\.?\b/g, "rs");
  const words = t.split(/[^a-z0-9]+/).filter(Boolean);
  const spans = numberSpans(words);
  const mode: "add" | "remove" | "set" | "out" = /out of stock|finished|khatam|none left/.test(t)
    ? "out"
    : /\b(sold|sell|remove|reduce|less)\b/.test(t)
      ? "remove"
      : /\b(set|total|now|only)\b/.test(t)
        ? "set"
        : "add";
  const priceSpan = spans.find(
    (span) =>
      PRICE_MARKERS.has(words[span.start - 1]) ||
      PRICE_MARKERS.has(words[span.start - 2]) ||
      ["rupee", "rupees", "rs", "inr"].includes(words[span.end])
  ) ?? (spans.length > 1 ? spans[spans.length - 1] : null);
  const qtySpan = spans.find(
    (span) =>
      span !== priceSpan &&
      (QUANTITY_MARKERS.has(words[span.start - 1]) ||
        QUANTITY_MARKERS.has(words[span.start - 2]) ||
        QUANTITY_UNITS.has(words[span.end]))
  ) ?? spans.find((span) => span !== priceSpan);
  const qty = qtySpan?.value ?? null;
  const price = priceSpan?.value ?? null;
  const isNum = (w: string) => /^\d+$/.test(w) || NUM_WORDS.has(w);
  const spoken = words.filter((w) => !FILLER.has(w) && !isNum(w));

  let item: Item | null = null;
  let best = 0;
  for (const it of items) {
    const tokens = it.name
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter((w) => w.length > 2 && !/^\d/.test(w));
    const score = tokens.filter((tk) => spoken.some((w) => sameWord(w, tk))).length;
    if (score > best) {
      best = score;
      item = it;
    }
  }
  return { item, qty, price, mode, leftover: spoken.join(" ") };
}

type BarcodeDetectorLike = { detect: (src: HTMLVideoElement) => Promise<{ rawValue: string }[]> };
type BarcodeDetectorCtor = new (opts?: { formats: string[] }) => BarcodeDetectorLike;

type InventoryJoinRow = {
  id: string;
  quantity: number;
  unit: string;
  price: number | string;
  shops: {
    name: string;
  } | null;
  products: {
    name: string;
    category: string;
    barcode: string | null;
    default_unit: string;
  } | null;
};

function categoryEmoji(category: string) {
  const emojis: Record<string, string> = {
    Grocery: "🛒",
    Dairy: "🥛",
    Snacks: "🍪",
    "Personal care": "🧴",
    Hardware: "🛠️",
    Electrical: "💡",
    Stationery: "📓",
    Beverages: "🥤",
  };
  return emojis[category] ?? "📦";
}

/* ------------------------------------------------------------------ */
/* Icons                                                               */
/* ------------------------------------------------------------------ */

const ICONS = {
  back: (
    <>
      <path d="m12 19-7-7 7-7" />
      <path d="M19 12H5" />
    </>
  ),
  phone: (
    <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z" />
  ),
  check: <path d="M20 6 9 17l-5-5" />,
  mic: (
    <>
      <path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z" />
      <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
      <line x1="12" x2="12" y1="19" y2="22" />
    </>
  ),
  search: (
    <>
      <circle cx="11" cy="11" r="8" />
      <path d="m21 21-4.3-4.3" />
    </>
  ),
  zoomOut: (
    <>
      <circle cx="11" cy="11" r="8" />
      <path d="m21 21-4.3-4.3" />
      <path d="M8 11h6" />
    </>
  ),
  volume: (
    <>
      <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
      <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
      <path d="M19.07 4.93a10 10 0 0 1 0 14.14" />
    </>
  ),
  store: (
    <>
      <path d="m2 7 4.41-4.41A2 2 0 0 1 7.83 2h8.34a2 2 0 0 1 1.42.59L22 7" />
      <path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8" />
      <path d="M15 22v-4a2 2 0 0 0-2-2h-2a2 2 0 0 0-2 2v4" />
      <path d="M2 7h20" />
    </>
  ),
  bag: (
    <>
      <path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z" />
      <path d="M3 6h18" />
      <path d="M16 10a4 4 0 0 1-8 0" />
    </>
  ),
  users: (
    <>
      <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
      <circle cx="9" cy="7" r="4" />
      <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
      <path d="M16 3.13a4 4 0 0 1 0 7.75" />
    </>
  ),
  navigate: <polygon points="3 11 22 2 13 21 11 13 3 11" />,
  locate: (
    <>
      <line x1="2" x2="5" y1="12" y2="12" />
      <line x1="19" x2="22" y1="12" y2="12" />
      <line x1="12" x2="12" y1="2" y2="5" />
      <line x1="12" x2="12" y1="19" y2="22" />
      <circle cx="12" cy="12" r="7" />
      <circle cx="12" cy="12" r="3" />
    </>
  ),
  user: (
    <>
      <path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2" />
      <circle cx="12" cy="7" r="4" />
    </>
  ),
  gear: (
    <>
      <path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z" />
      <circle cx="12" cy="12" r="3" />
    </>
  ),
  scan: (
    <>
      <path d="M3 7V5a2 2 0 0 1 2-2h2" />
      <path d="M17 3h2a2 2 0 0 1 2 2v2" />
      <path d="M21 17v2a2 2 0 0 1-2 2h-2" />
      <path d="M7 21H5a2 2 0 0 1-2-2v-2" />
      <path d="M7 12h10" />
    </>
  ),
  plus: (
    <>
      <path d="M5 12h14" />
      <path d="M12 5v14" />
    </>
  ),
  minus: <path d="M5 12h14" />,
  pencil: (
    <>
      <path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z" />
      <path d="m15 5 4 4" />
    </>
  ),
  box: (
    <>
      <path d="m7.5 4.27 9 5.15" />
      <path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z" />
      <path d="m3.3 7 8.7 5 8.7-5" />
      <path d="M12 22V12" />
    </>
  ),
  chevronRight: <path d="m9 18 6-6-6-6" />,
  chevronDown: <path d="m6 9 6 6 6-6" />,
};
type IconName = keyof typeof ICONS;

function Icon({
  name,
  size = 18,
  stroke = 2,
}: {
  name: IconName;
  size?: number;
  stroke?: number;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={stroke}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {ICONS[name]}
    </svg>
  );
}

/* ------------------------------------------------------------------ */
/* Small presentational pieces                                         */
/* ------------------------------------------------------------------ */

function Header({
  title,
  sub,
  onBack,
  right,
}: {
  title: string;
  sub?: ReactNode;
  onBack?: () => void;
  right?: ReactNode;
}) {
  return (
    <header className="nk-header">
      {onBack && (
        <button className="nk-circle" onClick={onBack} aria-label="Go back">
          <Icon name="back" size={16} />
        </button>
      )}
      <div className="nk-header-text">
        <div className="nk-header-title">{title}</div>
        {sub && <div className="nk-header-sub">{sub}</div>}
      </div>
      {right}
    </header>
  );
}

function Switch({
  on,
  onChange,
  label,
}: {
  on: boolean;
  onChange: (v: boolean) => void;
  label: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      className="nk-switch"
      onClick={() => onChange(!on)}
    />
  );
}

function stockBadge(stock: number) {
  if (stock <= 0) return { label: "OUT OF STOCK", tone: "out" };
  if (stock <= LOW_STOCK_AT) return { label: `LOW: ${stock}`, tone: "low" };
  return { label: `IN STOCK: ${stock}`, tone: "ok" };
}

/* ------------------------------------------------------------------ */
/* Page                                                                */
/* ------------------------------------------------------------------ */

export default function NukkadPage() {
  const [screen, setScreen] = useState<Screen>("login");

  // login + setup
  const [phone, setPhone] = useState("9876543210");
  const [role, setRole] = useState<Role>("shopper");
  const [spoken, setSpoken] = useState(true);
  const [highContrast, setHighContrast] = useState(false);
  const [locState, setLocState] = useState<"idle" | "ok" | "denied">("idle");
  const [address, setAddress] = useState("B-42, Lajpat Nagar");
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);

  // shopper
  const [query, setQuery] = useState("");
  const [quickCategory, setQuickCategory] = useState<QuickCategoryLabel | null>(null);
  const [chips, setChips] = useState<string[]>(["Available Now"]);
  const [micOn, setMicOn] = useState(false);
  // Set to null if you want the banner hidden until the mic is used.
  const [voiceNote, setVoiceNote] = useState<string | null>(
    "Finding Aashirvaad Atta near you..."
  );
  const [reservation, setReservation] = useState<Item | null>(null);
  const [upvoted, setUpvoted] = useState(false);
  const [demand, setDemand] = useState<{ item: string; count: number } | null>(null);

  // shared inventory (shopper reads it, shop owner edits it)
  const [inventory, setInventory] = useState<Item[]>(INITIAL_INVENTORY);

  // shop owner
  const [shopOpen, setShopOpen] = useState(true);
  const [stockMic, setStockMic] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [form, setForm] = useState<FormState>({ name: "", price: "", qty: "1" });
  const [scanning, setScanning] = useState(false);

  const recRef = useRef<SpeechRecognitionLike | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const onCode = useRef<(code: string) => void>(() => {});

  /* ---------- helpers ---------- */

  const go = (s: Screen) => {
    setScreen(s);
    if (typeof window !== "undefined") window.scrollTo({ top: 0 });
  };

  const speak = (text: string, force = false) => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    if (!spoken && !force) return;
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = "en-IN";
    window.speechSynthesis.speak(u);
  };

  /** Returns false if the browser has no speech recognition. */
  const listen = (onText: (t: string) => void, onEnd: () => void): boolean => {
    const w = window as unknown as {
      SpeechRecognition?: SpeechRecognitionCtor;
      webkitSpeechRecognition?: SpeechRecognitionCtor;
    };
    const Ctor = w.SpeechRecognition ?? w.webkitSpeechRecognition;
    if (!Ctor) return false;
    const rec = new Ctor();
    rec.lang = "en-IN";
    rec.interimResults = false;
    rec.onresult = (e) => onText(e.results[0][0].transcript);
    rec.onerror = onEnd;
    rec.onend = onEnd;
    recRef.current = rec;
    rec.start();
    return true;
  };

  const requestedItem = query.trim() || "Sugar-free biscuits";
  // Server count when the API answered, otherwise the demo number.
  const neighbours =
    demand?.item === requestedItem ? demand.count : 18 + (upvoted ? 1 : 0);

  /* ---------- effects ---------- */

  // The demo list renders instantly, then live rows replace it when the
  // Supabase seed dataset is available. A missing table or policy never leaves
  // the presentation screen blank.
  useEffect(() => {
    let active = true;

    async function loadLiveInventory() {
      const { data, error } = await supabase
        .from("inventory_items")
        .select(
          `
            id,
            quantity,
            unit,
            price,
            products!inner ( name, category, barcode, default_unit ),
            shops!inner ( name )
          `
        )
        .eq("is_available", true)
        .gt("quantity", 0)
        .order("price", { ascending: true })
        .limit(25);

      if (error || !data?.length || !active) return;

      const items = (data as unknown as InventoryJoinRow[]).flatMap((row) => {
        if (!row.products) return [];

        return [{
          id: row.id,
          name: row.products.name,
          short: row.products.name,
          size: row.unit || row.products.default_unit,
          price: Number(row.price),
          stock: row.quantity,
          emoji: categoryEmoji(row.products.category),
          barcode: row.products.barcode ?? undefined,
          shopName: row.shops?.name ?? SHOP.fullName,
        }];
      });

      if (items.length) setInventory(items);
    }

    void loadLiveInventory();
    return () => {
      active = false;
    };
  }, []);

  // Load how many neighbours asked for this item (app/api/requests/route.ts)
  useEffect(() => {
    if (screen !== "request") return;
    fetch(`/api/requests?item=${encodeURIComponent(requestedItem)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d && typeof d.count === "number")
          setDemand({ item: requestedItem, count: d.count });
      })
      .catch(() => {}); // no backend yet: keep the demo number
  }, [screen, requestedItem]);

  // Barcode scanner: camera + the browser's BarcodeDetector (Chrome/Edge/Android).
  // Needs HTTPS or localhost for camera access.
  useEffect(() => {
    if (!scanning) return;
    let cancelled = false;
    let stream: MediaStream | null = null;
    let timer: ReturnType<typeof setInterval> | undefined;

    (async () => {
      try {
        const Detector = (window as unknown as { BarcodeDetector?: BarcodeDetectorCtor })
          .BarcodeDetector;
        if (!Detector) throw new Error("BarcodeDetector unsupported");
        const detector = new Detector({
          formats: ["ean_13", "ean_8", "upc_a", "upc_e", "code_128"],
        });
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: "environment" },
        });
        const video = videoRef.current;
        if (cancelled || !video) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        video.srcObject = stream;
        await video.play();
        timer = setInterval(async () => {
          try {
            const [hit] = await detector.detect(video);
            if (hit) {
              clearInterval(timer);
              onCode.current(hit.rawValue);
            }
          } catch {
            /* frame not ready, try again */
          }
        }, 400);
      } catch {
        if (!cancelled) {
          setScanning(false);
          setNotice("Scanner isn't available here. Use Add Manual instead.");
        }
      }
    })();

    return () => {
      cancelled = true;
      clearInterval(timer);
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [scanning]);

  /* ---------- actions ---------- */

  function shareLocation() {
    if (!("geolocation" in navigator)) {
      setLocState("denied");
      return;
    }
    navigator.geolocation.getCurrentPosition(
      async ({ coords: c }) => {
        setCoords({ lat: c.latitude, lng: c.longitude });
        setLocState("ok");
        try {
          // Free OpenStreetMap geocoder: fine for dev. For production, call it
          // from your own API route (or use Google/Mapbox) to respect rate limits.
          const r = await fetch(
            `https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=18&lat=${c.latitude}&lon=${c.longitude}`
          );
          const a = (await r.json()).address ?? {};
          const parts = [a.road, a.suburb ?? a.neighbourhood ?? a.city_district].filter(Boolean);
          if (parts.length) setAddress(parts.join(", "));
        } catch {
          /* keep the previous address */
        }
      },
      () => setLocState("denied"),
      { timeout: 10000 }
    );
  }

  function finishSetup() {
    speak(
      role === "shop"
        ? "Welcome to your shop dashboard."
        : "What do you need today?"
    );
    go(role === "shop" ? "dashboard" : "home");
  }

  function toggleChip(c: string) {
    setChips((cs) => (cs.includes(c) ? cs.filter((x) => x !== c) : [...cs, c]));
  }

  function browseCategory(label: QuickCategoryLabel | null) {
    setQuickCategory((current) => (current === label ? null : label));
    setQuery("");
    requestAnimationFrame(() => {
      document.querySelector(".nk-home-results")?.scrollIntoView({
        behavior: "smooth",
        block: "start",
      });
    });
  }

  function toggleSearchMic() {
    if (micOn) {
      recRef.current?.stop();
      setMicOn(false);
      return;
    }
    const ok = listen(
      (text) => {
        setQuery(text);
        setQuickCategory(null);
        setVoiceNote(`Finding "${text}" near you...`);
        speak(`Looking for ${text} near you`);
      },
      () => {
        setMicOn(false);
        setVoiceNote((n) => (n && n.startsWith("Listening") ? null : n));
      }
    );
    if (ok) {
      setMicOn(true);
      setVoiceNote("Listening... say an item name");
    } else {
      setVoiceNote("Voice search isn't supported in this browser. Type instead.");
    }
  }

  function reserve(item: Item) {
    if (item.stock <= 0) return;
    setInventory((inv) =>
      inv.map((i) => (i.id === item.id ? { ...i, stock: i.stock - 1 } : i))
    );
    setReservation(item);
    speak(
      `${item.short} reserved at ${item.shopName ?? SHOP.name}. Pay ${item.price} rupees at the shop.`
    );
    go("shop");
  }

  function cancelReservation() {
    if (!reservation) return;
    setInventory((inv) =>
      inv.map((i) =>
        i.id === reservation.id ? { ...i, stock: i.stock + 1 } : i
      )
    );
    setReservation(null);
  }

  function toggleStockMic() {
    if (stockMic) {
      recRef.current?.stop();
      setStockMic(false);
      return;
    }
    const ok = listen(
      (text) => applyVoiceUpdate(text),
      () => setStockMic(false)
    );
    if (ok) {
      setStockMic(true);
      setNotice("Listening... say the item, quantity, and price");
    } else {
      setNotice("Voice input isn't supported in this browser.");
    }
  }

  function applyVoiceUpdate(text: string) {
    const { item, qty, price, mode, leftover } = parseStockUpdate(text, inventory);
    if (!item) {
      // Unknown product: open the add form pre-filled with what was heard.
      setForm({
        name: leftover.replace(/\b\w/g, (c) => c.toUpperCase()),
        price: price === null ? "" : String(price),
        qty: String(qty ?? 1),
      });
      setAdding(true);
      setNotice(
        price === null
          ? `Heard "${text}". It's a new item. Add the price to save it.`
          : `Heard "${text}". Review the item details before saving.`
      );
      return;
    }
    const n = qty ?? 1;
    const next =
      mode === "out" ? 0
      : mode === "set" ? n
      : mode === "remove" ? Math.max(0, item.stock - n)
      : item.stock + n;
    setInventory((inv) =>
      inv.map((i) =>
        i.id === item.id
          ? { ...i, stock: next, price: price ?? i.price }
          : i
      )
    );
    const msg = `${item.short}: now ${next} in stock${price === null ? "." : ` at ₹${price}.`}`;
    setNotice(msg);
    speak(msg);
  }

  function handleBarcode(code: string) {
    setScanning(false);
    const hit = inventory.find((i) => i.barcode === code);
    if (hit) {
      adjustStock(hit.id, 1);
      const msg = `${hit.short}: now ${hit.stock + 1} in stock.`;
      setNotice(msg);
      speak(msg);
    } else {
      setForm({ name: "", price: "", qty: "1", barcode: code });
      setAdding(true);
      setNotice(`New barcode ${code}. Add a name and price to save it.`);
    }
  }

  // Keep the latest handler available to the scanner loop below.
  useEffect(() => {
    onCode.current = handleBarcode;
  });

  async function toggleUpvote() {
    const next = !upvoted;
    setUpvoted(next);
    if (next) speak(`Done. Nearby shops will be alerted about ${requestedItem}.`);
    try {
      const res = await fetch("/api/requests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          item: requestedItem,
          action: next ? "upvote" : "undo",
          lat: coords?.lat,
          lng: coords?.lng,
        }),
      });
      if (res.ok) {
        const d = await res.json();
        if (typeof d.count === "number")
          setDemand({ item: requestedItem, count: d.count });
      }
    } catch {
      /* offline / no backend yet: the optimistic UI above still works */
    }
  }

  function adjustStock(id: string, delta: number) {
    setInventory((inv) =>
      inv.map((i) =>
        i.id === id ? { ...i, stock: Math.max(0, i.stock + delta) } : i
      )
    );
  }

  function addItem(e: FormEvent) {
    e.preventDefault();
    const price = Number(form.price);
    const qty = Number(form.qty);
    if (!form.name.trim() || Number.isNaN(price) || Number.isNaN(qty)) return;
    setInventory((inv) => [
      ...inv,
      {
        id: `custom-${Date.now()}`,
        name: form.name.trim(),
        short: form.name.trim(),
        size: "",
        price,
        stock: qty,
        emoji: "📦",
        barcode: form.barcode,
      },
    ]);
    setForm({ name: "", price: "", qty: "1" });
    setAdding(false);
  }

  /* ---------- shared render pieces ---------- */

  const q = query.trim().toLowerCase();
  const availableOnly = chips.includes("Available Now");
  const selectedCategory = QUICK_CATEGORIES.find((c) => c.label === quickCategory);
  const results = inventory.filter(
    (i) => {
      const itemText = `${i.name} ${i.short}`.toLowerCase();
      const matchesCategory =
        !selectedCategory || selectedCategory.matches.some((term) => itemText.includes(term));

      return (
        (!availableOnly || i.stock > 0) &&
        matchesCategory &&
        (q === "" || itemText.includes(q))
      );
    }
  );

  const itemCard = (item: Item, showShop: boolean) => {
    const itemShopName = item.shopName ?? SHOP.name;

    return (
      <article className="nk-card nk-item" key={item.id}>
      <div className="nk-item-row">
        <div className="nk-thumb" aria-hidden="true">
          {/* Swap for <Image src="/products/atta.jpg" ... /> when you have photos */}
          {item.emoji}
        </div>
        <div className="nk-item-main">
          <div className="nk-item-top">
            <h3 className="nk-item-name">{item.name}</h3>
            <button
              className="nk-icon-btn nk-blue"
              aria-label={`Read out ${item.name}`}
              onClick={() =>
                speak(
                  `${item.name}, ${item.price} rupees, ${item.stock} in stock at ${itemShopName}, ${SHOP.walkMins} minute walk.`,
                  true
                )
              }
            >
              <Icon name="volume" size={15} />
            </button>
          </div>
          {item.size && <div className="nk-small nk-muted">{item.size}</div>}
          {showShop && (
            <div className="nk-item-shop">
              <span className="nk-shopname">
                <Icon name="store" size={13} /> {itemShopName}
              </span>
              <span className="nk-small nk-muted">
                {"· "}
                {SHOP.walkMins} min walk
              </span>
            </div>
          )}
          <div className="nk-item-meta">
            <span
              className={`nk-stock ${item.stock > 0 ? "" : "is-out"}`}
            >
              <i className="nk-dot" />
              {item.stock > 0 ? `${item.stock} In Stock` : "Out of stock"}
            </span>
            <span className="nk-price">₹{item.price}</span>
          </div>
        </div>
      </div>
      <button
        className="nk-btn nk-btn-sm"
        disabled={item.stock <= 0}
        onClick={() => reserve(item)}
      >
        Reserve for Pickup
      </button>
      </article>
    );
  };

  const locationFooter = (
    <footer className="nk-footer">
      <button
        className="nk-footer-loc"
        onClick={() => go("setup")}
        aria-label="Change location"
      >
        <span className="nk-logo-sm">N</span>
        <span className="nk-footer-loc-text">
          <span className="nk-eyebrow">WALKING DISTANCE</span>
          <span className="nk-footer-addr">
            {address} <Icon name="chevronDown" size={14} />
          </span>
        </span>
      </button>
      <button
        className="nk-circle"
        aria-label="Account and settings"
        onClick={() => go("setup")}
      >
        <Icon name="user" size={16} />
      </button>
    </footer>
  );

  /* ---------- screens ---------- */

  const loginScreen = (
    <>
      <div className="nk-pad nk-center nk-login">
        <div className="nk-logo" aria-hidden="true">
          N
        </div>
        <h1 className="nk-title">Welcome to Nukkad</h1>
        <p className="nk-muted nk-tagline">
          {"India's local market, now online and voice-first."}
        </p>

        <div className="nk-field">
          <label htmlFor="nk-mobile" className="nk-label">
            Mobile Number
          </label>
          <div className="nk-phone-row">
            <span className="nk-cc">+91</span>
            <input
              id="nk-mobile"
              className="nk-input"
              type="tel"
              inputMode="numeric"
              autoComplete="tel-national"
              maxLength={10}
              value={phone}
              onChange={(e) => setPhone(e.target.value.replace(/\D/g, ""))}
            />
          </div>
          <button
            className="nk-btn nk-btn-lg"
            disabled={phone.length !== 10}
            onClick={() => go("setup")}
          >
            Continue
          </button>
        </div>

        <p className="nk-terms">
          By continuing, you agree to our Terms of Service &amp; Privacy Policy
        </p>
      </div>
      <div className="nk-grow" />
    </>
  );

  const loginFooter = (
    <footer className="nk-footer">
      <span className="nk-circle" aria-hidden="true">
        <Icon name="back" size={16} />
      </span>
      <strong>Setup your Nukkad</strong>
    </footer>
  );

  const setupScreen = (
    <div className="nk-pad nk-setup">
      <h2 className="nk-h2">Who are you?</h2>
      <div className="nk-roles">
        {(
          [
            { id: "shopper", label: "I am a Shopper", icon: "bag" },
            { id: "shop", label: "I run a Shop", icon: "store" },
          ] as const
        ).map((r) => (
          <button
            key={r.id}
            className={`nk-role ${role === r.id ? "is-on" : ""}`}
            aria-pressed={role === r.id}
            onClick={() => setRole(r.id)}
          >
            {role === r.id && (
              <span className="nk-role-check">
                <Icon name="check" size={12} stroke={3.5} />
              </span>
            )}
            <Icon name={r.icon} size={26} />
            <span>{r.label}</span>
          </button>
        ))}
      </div>

      <h2 className="nk-h2 nk-mt">Accessibility Settings</h2>
      <div className="nk-card nk-setting">
        <span className="nk-setting-ico">
          <Icon name="volume" size={20} />
        </span>
        <div className="nk-grow">
          <div className="nk-setting-title">Spoken Feedback</div>
          <div className="nk-small nk-muted">App will read out results</div>
        </div>
        <Switch on={spoken} onChange={setSpoken} label="Spoken feedback" />
      </div>
      <div className="nk-card nk-setting">
        <span className="nk-setting-ico nk-aa">Aa</span>
        <div className="nk-grow">
          <div className="nk-setting-title">High Contrast &amp; Large Text</div>
          <div className="nk-small nk-muted">Easier to read</div>
        </div>
        <Switch
          on={highContrast}
          onChange={setHighContrast}
          label="High contrast and large text"
        />
      </div>

      <h2 className="nk-h2 nk-mt">Location</h2>
      <p className="nk-muted nk-small nk-loc-note">
        We need your location to find nearby shops and inventory.
      </p>
      <button className="nk-btn nk-btn-outline-dark" onClick={shareLocation}>
        <Icon name="locate" size={16} />
        {locState === "ok"
          ? "Location shared"
          : locState === "denied"
            ? "Couldn't get location. Try again"
            : "Use my current location"}
      </button>

      <button className="nk-btn nk-btn-lg nk-mt" onClick={finishSetup}>
        Continue
      </button>
    </div>
  );

  const homeScreen = (
    <>
      <section className="nk-home-top">
        <h1 className="nk-title nk-left">What do you need?</h1>
        <div className="nk-search-row">
          <label className="nk-search">
            <Icon name="search" size={16} />
            <input
              type="search"
              placeholder="Search for milk, bread, diapers..."
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setQuickCategory(null);
              }}
              aria-label="Search for items"
            />
          </label>
          <button
            className={`nk-mic ${micOn ? "is-live" : ""}`}
            onClick={toggleSearchMic}
            aria-label={micOn ? "Stop listening" : "Search by voice"}
            aria-pressed={micOn}
          >
            <Icon name="mic" size={20} />
          </button>
        </div>
        {voiceNote && (
          <div className="nk-voice-note" role="status">
            <span className="nk-voice-ico">
              <Icon name="volume" size={10} />
            </span>
            {voiceNote}
          </div>
        )}
      </section>

      <section className="nk-shopper-discovery" aria-label="Shop fresh local categories">
        <div className="nk-market-promo">
          <Image
            src="/fresh-market-banner.png"
            alt="Stock up on daily essentials with farm-fresh fruits, vegetables, eggs, and more"
            fill
            sizes="(min-width: 768px) 1180px, 100vw"
            className="nk-market-banner-image"
            priority
          />
          <button
            type="button"
            className="nk-promo-hotspot"
            aria-label="Shop now"
            onClick={() => browseCategory(null)}
          />
        </div>

        <div className="nk-category-grid" role="group" aria-label="Shop by category">
          {QUICK_CATEGORIES.map((category) => (
            <button
              type="button"
              key={category.label}
              className={`nk-category-card nk-category-${category.tone} ${quickCategory === category.label ? "is-on" : ""}`}
              aria-pressed={quickCategory === category.label}
              onClick={() => browseCategory(category.label)}
            >
              <span className="nk-category-art" aria-hidden="true">
                <Image
                  src={category.image}
                  alt=""
                  width={96}
                  height={96}
                  className="nk-category-image"
                />
              </span>
              <span className="nk-category-label">{category.label}</span>
            </button>
          ))}
        </div>
      </section>

      <div className="nk-chips" role="group" aria-label="Filters">
        {CHIPS.map((c) => (
          <button
            key={c}
            className={`nk-chip ${chips.includes(c) ? "is-on" : ""}`}
            aria-pressed={chips.includes(c)}
            onClick={() => toggleChip(c)}
          >
            {c}
          </button>
        ))}
      </div>

    <section className="nk-pad nk-bg nk-home-results">
        <div className="nk-row-between nk-section-head">
          <h2 className="nk-h2 nk-flat">Nearby Availability</h2>
          <button
            className="nk-icon-btn nk-green-text"
            aria-label="Read out nearby results"
            onClick={() =>
              speak(
                results.length
                  ? `${results.length} items nearby: ${results
                      .map((r) => r.name)
                      .join(", ")}`
                  : "Nothing found nearby yet.",
                true
              )
            }
          >
            <Icon name="volume" size={18} />
          </button>
        </div>

        {results.map((i) => itemCard(i, true))}

        <div className="nk-card nk-empty">
          <span className="nk-empty-ico">
            <Icon name="zoomOut" size={20} />
          </span>
          <h3 className="nk-empty-title">
            {selectedCategory
              ? `No ${selectedCategory.label.toLowerCase()} nearby yet.`
              : "Couldn't find what you need?"}
          </h3>
          <p className="nk-small nk-muted">
            {selectedCategory
              ? "Try another category or ask local shops to stock it."
              : "Ask local shops to stock it for you."}
          </p>
          <button
            className="nk-btn nk-btn-sm nk-btn-outline"
            onClick={() => go("request")}
          >
            Request nearby shops
          </button>
        </div>
      </section>
    </>
  );

  const reservationShopName = reservation?.shopName ?? SHOP.fullName;

  const shopScreen = (
    <div className="nk-pad nk-bg nk-grow nk-shop-content">
      {reservation ? (
        <>
          <div className="nk-card nk-reserved">
            <span className="nk-big-check">
              <Icon name="check" size={16} stroke={3.5} />
            </span>
            <h2 className="nk-reserved-title">Item Reserved!</h2>
            <p className="nk-small nk-muted">
              {reservation.short} is waiting for you at {reservationShopName}.
            </p>
            <div className="nk-pay">
              <div>
                <div className="nk-eyebrow">PAY AT SHOP</div>
                <div className="nk-pay-amt">₹{reservation.price}</div>
              </div>
              <a
                className="nk-directions"
                href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${reservationShopName} Lajpat Nagar`)}`}
                target="_blank"
                rel="noreferrer"
              >
                <Icon name="navigate" size={14} /> Directions
              </a>
            </div>
          </div>
          <button className="nk-link" onClick={cancelReservation}>
            Cancel reservation
          </button>
        </>
      ) : (
        <>
          <h2 className="nk-h2">In stock at this shop</h2>
          {inventory.map((i) => itemCard(i, false))}
        </>
      )}
    </div>
  );

  const requestScreen = (
    <>
      <section className="nk-pad nk-center nk-request">
        <div className="nk-wave" aria-hidden="true">
          👋
        </div>
        <h1 className="nk-title">Nobody nearby has it yet.</h1>
        <p className="nk-muted nk-sub">
          {`We couldn't find "${requestedItem}" within a 10-minute walk.`}
        </p>
        <div className="nk-neigh">
          <strong>
            <Icon name="users" size={14} /> {neighbours} neighbours
          </strong>
          <span className="nk-small">have also requested this recently.</span>
        </div>

        <div className="nk-request-cta">
          <button
            className={`nk-btn nk-btn-lg nk-shadow ${upvoted ? "nk-btn-outline" : ""}`}
            onClick={toggleUpvote}
          >
            {upvoted ? "Upvoted. Tap to undo" : "Upvote & Alert Local Shops"}
          </button>
          <p className="nk-note">{"We'll notify you when a nearby shop stocks it."}</p>
        </div>
      </section>

      <section className="nk-pad nk-bg nk-grow nk-request-alerts">
        <h2 className="nk-h2">Your Alerts</h2>
        {ALERTS.map((a) =>
          a.status === "available" ? (
            <article key={a.id} className="nk-card nk-alert is-live">
              <div className="nk-row-between">
                <span className="nk-pill nk-pill-green">AVAILABLE NOW</span>
                <button
                  className="nk-icon-btn nk-blue"
                  aria-label={`Read out alert for ${a.name}`}
                  onClick={() =>
                    speak(`${a.name} is available now at ${SHOP.name}.`, true)
                  }
                >
                  <Icon name="volume" size={15} />
                </button>
              </div>
              <h3 className="nk-alert-title">{a.name}</h3>
              <p className="nk-small nk-muted">{a.note}</p>
              <button className="nk-btn nk-btn-sm nk-btn-fit" onClick={() => go("shop")}>
                View Shop
              </button>
            </article>
          ) : (
            <article key={a.id} className="nk-card nk-alert">
              <div className="nk-row-between">
                <span className="nk-pill nk-pill-grey">PENDING</span>
                <span className="nk-waiting">
                  <Icon name="users" size={13} /> {a.waiting} waiting
                </span>
              </div>
              <h3 className="nk-alert-title">{a.name}</h3>
              <p className="nk-small nk-muted">{a.note}</p>
            </article>
          )
        )}
      </section>
    </>
  );

  const dashboardScreen = (
    <>
      <div className="nk-pad nk-dash-top">
        <button
          className="nk-speak"
          onClick={toggleStockMic}
          aria-pressed={stockMic}
        >
          <Icon name="mic" size={20} />
          {stockMic ? "Listening... tap to stop" : "Speak Stock Update"}
        </button>
        <p className="nk-small nk-muted nk-voice-hint">
          Try: “add 10 milk at 30 rupees” or “new soap quantity 5 price 40”.
        </p>
        <div className="nk-two">
          <button
            className="nk-tile"
            onClick={() => setScanning(true)}
          >
            <Icon name="scan" size={16} /> Scan Item
          </button>
          <button className="nk-tile" onClick={() => setAdding((a) => !a)}>
            <Icon name="plus" size={16} /> Add Manual
          </button>
        </div>
        {notice && (
          <div className="nk-voice-note" role="status">
            {notice}
          </div>
        )}
        {adding && (
          <form className="nk-card nk-add" onSubmit={addItem}>
            <input
              className="nk-input"
              placeholder="Item name"
              aria-label="Item name"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              required
            />
            <div className="nk-two">
              <input
                className="nk-input"
                type="number"
                min={0}
                inputMode="numeric"
                placeholder="Price ₹"
                aria-label="Price in rupees"
                value={form.price}
                onChange={(e) => setForm({ ...form, price: e.target.value })}
                required
              />
              <input
                className="nk-input"
                type="number"
                min={0}
                inputMode="numeric"
                placeholder="Qty"
                aria-label="Quantity"
                value={form.qty}
                onChange={(e) => setForm({ ...form, qty: e.target.value })}
                required
              />
            </div>
            <button className="nk-btn nk-btn-sm" type="submit">
              Add to inventory
            </button>
          </form>
        )}
      </div>

      <div className="nk-pad nk-bg nk-grow nk-dashboard-content">
        <button
          className="nk-radar"
          onClick={() => {
            setForm({ name: "Sugar-free biscuits", price: "", qty: "1" });
            setAdding(true);
            window.scrollTo({ top: 0, behavior: "smooth" });
          }}
        >
          <span>
            <span className="nk-radar-label">DEMAND RADAR</span>
            <span className="nk-radar-text">
              18 people want Sugar-free biscuits
            </span>
          </span>
          <Icon name="chevronRight" size={18} />
        </button>

        <div className="nk-row-between nk-inv-head">
          <h2 className="nk-h2 nk-flat">Your Inventory</h2>
          <span className="nk-small nk-muted">Updated today</span>
        </div>

        {inventory.map((i) => {
          const badge = stockBadge(i.stock);
          const editing = editingId === i.id;
          return (
            <article className="nk-card nk-inv" key={i.id}>
              <div className="nk-thumb nk-thumb-sm" aria-hidden="true">
                {i.id === "butter" || i.id.startsWith("custom") ? (
                  <Icon name="box" size={18} />
                ) : (
                  i.emoji
                )}
              </div>
              <div className="nk-grow">
                <div className="nk-inv-name">{i.short}</div>
                <div className="nk-inv-meta">
                  <span className={`nk-badge is-${badge.tone}`}>{badge.label}</span>
                  <strong className="nk-small">₹{i.price}</strong>
                </div>
              </div>
              {editing && (
                <div className="nk-stepper">
                  <button
                    onClick={() => adjustStock(i.id, -1)}
                    aria-label={`Decrease ${i.short} stock`}
                  >
                    <Icon name="minus" size={14} />
                  </button>
                  <span aria-live="polite">{i.stock}</span>
                  <button
                    onClick={() => adjustStock(i.id, 1)}
                    aria-label={`Increase ${i.short} stock`}
                  >
                    <Icon name="plus" size={14} />
                  </button>
                </div>
              )}
              <button
                className="nk-sq"
                aria-label={editing ? "Done editing" : `Edit ${i.short}`}
                onClick={() => setEditingId(editing ? null : i.id)}
              >
                <Icon name={editing ? "check" : "pencil"} size={14} />
              </button>
            </article>
          );
        })}
      </div>
    </>
  );

  /* ---------- layout ---------- */

  return (
      <main className={`nk ${highContrast ? "nk-hc" : ""}`}>
      <style>{css}</style>
      {scanning && (
        <div className="nk-scan" role="dialog" aria-label="Scan a barcode">
          <div className="nk-scan-bar">
            <span>Point the camera at the barcode</span>
            <button className="nk-btn nk-btn-sm nk-btn-fit" onClick={() => setScanning(false)}>
              Cancel
            </button>
          </div>
          <video ref={videoRef} playsInline muted />
          <div className="nk-scan-frame" aria-hidden="true" />
        </div>
      )}
      <div className="nk-frame">
        <div className={`nk-scroll ${highContrast ? "nk-large" : ""}`}>
          {screen === "shop" && (
            <Header
              title={reservation?.shopName ?? SHOP.fullName}
              sub={
                <span className="nk-open">
                  <i className="nk-dot" /> Open · {SHOP.walkMins} min walk
                </span>
              }
              onBack={() => go("home")}
              right={
                <a
                  className="nk-circle"
                  href={`tel:${SHOP.phone}`}
                  aria-label={`Call ${SHOP.name}`}
                >
                  <Icon name="phone" size={16} />
                </a>
              }
            />
          )}
          {screen === "request" && (
            <Header title="Request Item" onBack={() => go("home")} />
          )}
          {screen === "dashboard" && (
            <Header
              title={SHOP.name}
              sub={
                <button
                  className={`nk-status ${shopOpen ? "" : "is-closed"}`}
                  onClick={() => setShopOpen((o) => !o)}
                  aria-pressed={shopOpen}
                >
                  <i className="nk-dot" /> {shopOpen ? "Store Open" : "Store Closed"}
                </button>
              }
              right={
                <button
                  className="nk-circle"
                  aria-label="Settings"
                  onClick={() => go("setup")}
                >
                  <Icon name="gear" size={16} />
                </button>
              }
            />
          )}

          {screen === "login" && loginScreen}
          {screen === "setup" && setupScreen}
          {screen === "home" && homeScreen}
          {screen === "shop" && shopScreen}
          {screen === "request" && requestScreen}
          {screen === "dashboard" && dashboardScreen}
        </div>

        {screen === "login" && loginFooter}
        {(screen === "setup" || screen === "home") && locationFooter}
      </div>
    </main>
  );
}

/* ------------------------------------------------------------------ */
/* Styles (scoped under .nk so they won't leak into the rest of your   */
/* site)                                                               */
/* ------------------------------------------------------------------ */

const css = `
.nk{
  --green:#0f8421; --green-soft:#e4f2e6; --yellow:#f8cb46;
  --cream:#fff8e8; --cream-line:#f3dfa2;
  --ink:#171717; --muted:#6b6b6b; --line:#e3e3e3;
  --surface:#fff; --bg:#f7f7f7; --red:#c62828; --red-soft:#fde9e9;
  --blue:#4a6a9a;
  min-height:100dvh; background:#ececec; color:var(--ink);
  display:flex; justify-content:center;
}
.nk *, .nk *::before, .nk *::after{ box-sizing:border-box; }
.nk button, .nk input{ font:inherit; color:inherit; }
.nk button{ cursor:pointer; }
.nk button:disabled{ cursor:not-allowed; }
.nk :focus-visible{ outline:3px solid #1a73e8; outline-offset:2px; }
.nk h1,.nk h2,.nk h3,.nk p{ margin:0; }
.nk a{ color:inherit; text-decoration:none; }

.nk-hc{
  --ink:#000; --muted:#2b2b2b; --line:#111; --green:#0a5c17;
  --green-soft:#d3ecd6; --cream-line:#8a6a00; --bg:#fff; --blue:#123a6e;
}
.nk-hc .nk-card, .nk-hc .nk-input, .nk-hc .nk-chip, .nk-hc .nk-search{ border-width:2px; }
.nk-large{ zoom:1.14; }

.nk-frame{
  width:100%; max-width:430px; min-height:100dvh; background:var(--surface);
  display:flex; flex-direction:column; box-shadow:0 0 40px rgba(0,0,0,.12);
}
.nk-scroll{ flex:1; display:flex; flex-direction:column; min-width:0; }
.nk-grow{ flex:1; }
.nk-pad{ padding:20px; }
.nk-bg{ background:var(--bg); }
.nk-center{ text-align:center; }
.nk-mt{ margin-top:24px; }
.nk-small{ font-size:11.5px; line-height:1.4; }
.nk-muted{ color:var(--muted); }
.nk-row-between{ display:flex; align-items:center; justify-content:space-between; gap:8px; }

/* type */
.nk-title{ font-size:24px; font-weight:700; letter-spacing:-.01em; line-height:1.2; }
.nk-title.nk-left{ font-size:22px; text-align:left; }
.nk-h2{ font-size:17px; font-weight:700; margin-bottom:12px; }
.nk-h2.nk-flat{ margin:0; }
.nk-eyebrow{ font-size:9.5px; font-weight:600; letter-spacing:.06em; color:var(--muted); }

/* header + footer */
.nk-header{
  position:sticky; top:0; z-index:5; background:var(--surface);
  display:flex; align-items:center; gap:12px; padding:14px 16px;
  border-bottom:1px solid var(--line);
}
.nk-header-text{ flex:1; min-width:0; }
.nk-header-title{ font-size:16px; font-weight:700; }
.nk-header-sub{ font-size:11px; font-weight:600; }
.nk-open{ color:var(--green); display:inline-flex; align-items:center; gap:5px; }
.nk-status{
  border:0; background:none; padding:0; font-size:11px; font-weight:600;
  color:var(--green); display:inline-flex; align-items:center; gap:5px;
}
.nk-status.is-closed{ color:var(--red); }
.nk-dot{ width:7px; height:7px; border-radius:50%; background:currentColor; display:inline-block; }

.nk-footer{
  position:sticky; bottom:0; z-index:5; background:var(--surface);
  border-top:1px solid var(--line); padding:12px 18px;
  display:flex; align-items:center; justify-content:space-between; gap:12px;
}
.nk-footer-loc{ display:flex; align-items:center; gap:10px; border:0; background:none; padding:0; text-align:left; }
.nk-footer-loc-text{ display:flex; flex-direction:column; }
.nk-footer-addr{ display:inline-flex; align-items:center; gap:4px; font-size:13px; font-weight:700; }
.nk-logo-sm{
  width:34px; height:34px; border-radius:9px; background:var(--yellow); color:#7a5a00;
  display:grid; place-items:center; font-weight:800; font-size:16px;
}

/* buttons */
.nk-circle{
  width:36px; height:36px; border-radius:50%; border:1px solid var(--line);
  background:#f4f4f4; display:grid; place-items:center; flex:none;
}
.nk-btn{
  display:flex; align-items:center; justify-content:center; gap:8px; width:100%;
  border:1px solid transparent; border-radius:7px; background:var(--green); color:#fff;
  font-weight:700; font-size:14px; height:42px;
}
.nk-btn:disabled{ background:#bdbdbd; }
.nk-btn-lg{ height:44px; font-size:15px; }
.nk-btn-sm{ height:36px; font-size:13px; }
.nk-btn-fit{ width:auto; padding:0 16px; }
.nk-btn-outline{ background:#fff; color:var(--green); border-color:var(--green); }
.nk-btn-outline-dark{ background:#fff; color:var(--ink); border:1px solid var(--line); height:42px; font-size:13px; border-radius:9px; }
.nk-shadow{ box-shadow:0 6px 14px rgba(15,132,33,.22); }
.nk-icon-btn{ border:0; background:none; padding:2px; display:grid; place-items:center; }
.nk-blue{ color:var(--blue); }
.nk-green-text{ color:var(--green); }
.nk-link{ margin:14px auto 0; display:block; border:0; background:none; color:var(--muted); font-size:12px; text-decoration:underline; }

/* cards */
.nk-card{ background:var(--surface); border:1px solid var(--line); border-radius:12px; padding:14px; }

/* login */
.nk-login{ padding-top:36px; }
.nk-logo{
  width:66px; height:66px; border-radius:16px; background:var(--yellow); color:var(--green);
  display:grid; place-items:center; font-size:34px; font-weight:800; margin:0 auto 20px;
}
.nk-tagline{ font-size:13.5px; margin:8px 0 26px; }
.nk-field{ text-align:left; }
.nk-label{ display:block; font-size:12px; font-weight:600; margin-bottom:6px; }
.nk-phone-row{ display:flex; gap:8px; margin-bottom:12px; }
.nk-cc{
  min-width:42px; height:42px; padding:0 10px; border-radius:12px; border:1px solid var(--line);
  background:#f4f4f4; display:grid; place-items:center; font-size:13px; font-weight:600;
}
.nk-input{
  flex:1; min-width:0; width:100%; height:42px; padding:0 14px; border-radius:12px;
  border:1px solid var(--line); background:#fff; font-size:15px;
}
.nk-terms{ margin-top:38px; font-size:10.5px; color:var(--muted); }

/* setup */
.nk-roles{ display:grid; grid-template-columns:1fr 1fr; gap:12px; }
.nk-role{
  position:relative; display:flex; flex-direction:column; align-items:center; justify-content:center; gap:12px;
  height:104px; border-radius:12px; border:1.5px solid var(--line); background:#fff;
  color:#9a9a9a; font-size:13px; font-weight:700;
}
.nk-role.is-on{ border-color:var(--green); background:var(--cream); color:var(--ink); }
.nk-role.is-on svg{ color:var(--green); }
.nk-role-check{
  position:absolute; top:8px; right:8px; width:20px; height:20px; border-radius:50%;
  background:var(--green); color:#fff; display:grid; place-items:center;
}
.nk-setting{ display:flex; align-items:center; gap:12px; margin-bottom:12px; padding:12px 14px; border-radius:12px; }
.nk-setting-ico{ width:24px; display:grid; place-items:center; flex:none; }
.nk-aa{ width:22px; height:22px; background:#111; color:#fff; border-radius:4px; font-size:10px; font-weight:700; }
.nk-setting-title{ font-size:14px; font-weight:700; }
.nk-loc-note{ margin-bottom:10px; }
.nk-switch{
  position:relative; width:42px; height:25px; border-radius:99px; border:0; padding:0; flex:none;
  background:#cfcfcf; transition:background .15s;
}
.nk-switch::after{
  content:""; position:absolute; top:3px; left:3px; width:19px; height:19px; border-radius:50%;
  background:#fff; box-shadow:0 1px 2px rgba(0,0,0,.25); transition:transform .15s;
}
.nk-switch[aria-checked="true"]{ background:var(--green); }
.nk-switch[aria-checked="true"]::after{ transform:translateX(17px); }

/* home */
.nk-home-top{ padding:20px 20px 14px; flex:0 0 auto; }
.nk-search-row{ display:flex; gap:10px; margin-top:14px; }
.nk-search{
  flex:1; min-width:0; display:flex; align-items:center; gap:8px; padding:0 12px; height:46px;
  border-radius:12px; border:1px solid var(--line); background:#f3f3f3; color:var(--muted);
}
.nk-search input{ flex:1; min-width:0; border:0; background:none; outline:none; font-size:14px; color:var(--ink); }
.nk-search input:focus-visible{ outline:none; }
.nk-search:focus-within{ outline:3px solid #1a73e8; outline-offset:2px; }
.nk-mic{
  width:46px; height:46px; border-radius:12px; border:0; background:var(--green); color:#fff;
  display:grid; place-items:center; flex:none;
}
.nk-mic.is-live{ background:#c62828; }
.nk-voice-note{
  margin-top:12px; display:flex; align-items:center; gap:8px; padding:8px 10px; border-radius:8px;
  background:var(--cream); border:1px solid var(--cream-line); font-size:12px;
}
.nk-voice-ico{ width:16px; height:16px; border-radius:3px; background:#2b2b2b; color:#fff; display:grid; place-items:center; flex:none; }
.nk-shopper-discovery{ padding:4px 20px 10px; background:#fff; }
.nk-market-promo{
  min-height:178px; position:relative; overflow:hidden; border-radius:16px; background:#2f7d39;
}
.nk-market-banner-image{ object-fit:cover; object-position:left center; }
.nk-promo-hotspot{
  position:absolute; z-index:2; left:3.3%; bottom:10%; width:12%; min-width:110px; height:18%; min-height:34px;
  border:0; border-radius:8px; background:transparent; cursor:pointer;
}
.nk-promo-hotspot:focus-visible{ outline:3px solid #1a73e8; outline-offset:3px; }
.nk-category-grid{ display:grid; grid-template-columns:repeat(4,minmax(0,1fr)); gap:8px; padding:18px 2px 10px; }
.nk-category-card{
  display:flex; flex-direction:column; align-items:center; gap:8px; min-width:0; padding:0 0 4px;
  border:0; background:none; color:var(--ink);
}
.nk-category-art{
  width:70px; height:70px; border-radius:18px; display:grid; place-items:center;
  transition:transform .15s, box-shadow .15s;
}
.nk-category-image{ width:100%; height:100%; object-fit:contain; border-radius:inherit; }
.nk-category-icon{ font-size:30px; line-height:1; }
.nk-category-label{ max-width:96px; font-size:12px; font-weight:700; line-height:1.15; text-align:center; }
.nk-category-blue .nk-category-art{ background:#edf3ff; }
.nk-category-orange .nk-category-art{ background:#fff1df; }
.nk-category-green .nk-category-art{ background:#e9f6eb; }
.nk-category-pink .nk-category-art{ background:#fce8f0; }
.nk-category-card.is-on .nk-category-art{ box-shadow:0 0 0 3px var(--green); transform:translateY(-2px); }
.nk-chips{
  display:flex; flex:0 0 auto; min-height:58px; gap:8px; overflow-x:auto; padding:12px 20px; border-top:1px solid var(--line);
  scrollbar-width:none;
}
.nk-chips::-webkit-scrollbar{ display:none; }
.nk-chip{
  flex:none; height:34px; padding:0 14px; border-radius:99px; border:1px solid var(--line);
  background:#fff; font-size:12.5px; font-weight:600;
}
.nk-chip.is-on{ background:var(--green); border-color:var(--green); color:#fff; font-weight:700; }
.nk-section-head{ margin-bottom:12px; margin-top:4px; }

.nk-item{ margin-bottom:14px; }
.nk-item-row{ display:flex; gap:12px; margin-bottom:12px; }
.nk-thumb{
  width:66px; height:66px; flex:none; border:1px solid var(--line); border-radius:8px;
  background:linear-gradient(135deg,#f6eddc,#e6d8bb); display:grid; place-items:center; font-size:30px;
}
.nk-thumb-sm{ width:40px; height:40px; font-size:20px; background:#f6f6f6; color:var(--muted); }
.nk-item-main{ flex:1; min-width:0; }
.nk-item-top{ display:flex; justify-content:space-between; gap:8px; align-items:flex-start; }
.nk-item-name{ font-size:13.5px; font-weight:700; line-height:1.3; }
.nk-item-shop{ display:flex; justify-content:space-between; align-items:center; margin-top:6px; }
.nk-shopname{ display:inline-flex; align-items:center; gap:5px; font-size:12px; font-weight:700; }
.nk-item-meta{ display:flex; justify-content:space-between; align-items:center; margin-top:6px; }
.nk-stock{ display:inline-flex; align-items:center; gap:5px; font-size:11px; font-weight:700; color:var(--green); }
.nk-stock.is-out{ color:var(--red); }
.nk-price{ font-size:16px; font-weight:700; }

.nk-empty{ text-align:center; display:flex; flex-direction:column; align-items:center; gap:6px; padding:20px 16px 16px; }
.nk-empty-ico{ width:40px; height:40px; border-radius:50%; background:#f0f0f0; display:grid; place-items:center; color:#555; margin-bottom:6px; }
.nk-empty-title{ font-size:14px; font-weight:700; }
.nk-empty .nk-btn{ margin-top:10px; }

/* shop */
.nk-reserved{ text-align:center; padding:20px 16px 16px; display:flex; flex-direction:column; align-items:center; gap:4px; }
.nk-big-check{ width:26px; height:26px; border-radius:50%; background:var(--green); color:#fff; display:grid; place-items:center; margin-bottom:6px; }
.nk-reserved-title{ font-size:18px; font-weight:700; }
.nk-pay{
  width:100%; margin-top:14px; padding:10px 12px; border:1px solid var(--line); border-radius:7px;
  background:#f7f7f7; display:flex; justify-content:space-between; align-items:center; text-align:left;
}
.nk-pay-amt{ font-size:18px; font-weight:700; }
.nk-directions{
  display:inline-flex; align-items:center; gap:6px; background:#e2eee3; color:var(--green);
  font-weight:700; font-size:12.5px; padding:10px 14px; border-radius:7px;
}

/* request */
.nk-request{ padding-top:24px; padding-bottom:24px; display:flex; flex-direction:column; align-items:center; }
.nk-wave{ width:80px; height:80px; border-radius:50%; background:#fff1cf; display:grid; place-items:center; font-size:38px; margin-bottom:22px; }
.nk-sub{ margin-top:8px; font-size:13.5px; line-height:1.45; }
.nk-neigh{
  margin-top:22px; width:100%; padding:14px; border-radius:10px; background:var(--cream);
  border:1px solid var(--cream-line); display:flex; flex-direction:column; align-items:center; gap:3px;
}
.nk-neigh strong{ display:inline-flex; align-items:center; gap:6px; font-size:14px; }
.nk-request-cta{ width:100%; margin-top:54px; }
.nk-note{ margin-top:12px; font-size:10.5px; color:var(--muted); }
.nk-alert{ margin-bottom:12px; display:flex; flex-direction:column; gap:6px; align-items:flex-start; }
.nk-alert > .nk-row-between{ width:100%; }
.nk-alert.is-live{ border-color:var(--green); border-left-width:4px; }
.nk-alert-title{ font-size:16px; font-weight:700; margin-top:4px; }
.nk-alert .nk-btn{ margin-top:6px; }
.nk-pill{ font-size:9.5px; font-weight:700; letter-spacing:.04em; padding:4px 8px; border-radius:5px; }
.nk-pill-green{ background:var(--green-soft); color:var(--green); }
.nk-pill-grey{ background:#efefef; color:#555; }
.nk-waiting{ display:inline-flex; align-items:center; gap:4px; font-size:11px; font-weight:700; }

/* dashboard */
.nk-dash-top{ display:flex; flex-direction:column; gap:10px; }
.nk-speak{
  display:flex; align-items:center; justify-content:center; gap:10px; width:100%; height:54px;
  border:0; border-radius:10px; background:var(--yellow); color:#1a1a1a; font-size:17px; font-weight:700;
}
.nk-two{ display:grid; grid-template-columns:1fr 1fr; gap:10px; }
.nk-tile{
  height:44px; border-radius:10px; border:1px solid var(--line); background:#f4f4f4;
  display:flex; align-items:center; justify-content:center; gap:8px; font-size:13px; font-weight:700;
}
.nk-add{ display:flex; flex-direction:column; gap:10px; }
.nk-radar{
  width:100%; display:flex; align-items:center; justify-content:space-between; gap:12px; text-align:left;
  background:#1c1c1c; color:#fff; border:0; border-radius:10px; padding:14px 16px; margin-bottom:22px;
}
.nk button.nk-radar{ color:#fff; }
.nk-radar-label{ display:block; font-size:10px; font-weight:700; letter-spacing:.08em; color:var(--yellow); margin-bottom:4px; }
.nk-radar-text{ display:block; color:#fff; font-size:15px; font-weight:700; }
.nk-inv-head{ margin-bottom:12px; }
.nk-inv{ display:flex; align-items:center; gap:12px; padding:10px 12px; margin-bottom:10px; }
.nk-inv-name{ font-size:13.5px; font-weight:700; }
.nk-inv-meta{ display:flex; align-items:center; gap:8px; margin-top:5px; }
.nk-badge{ font-size:9.5px; font-weight:700; padding:3px 6px; border-radius:4px; letter-spacing:.02em; }
.nk-badge.is-ok{ background:var(--green-soft); color:var(--green); }
.nk-badge.is-low, .nk-badge.is-out{ background:var(--red-soft); color:var(--red); }
.nk-sq{ width:30px; height:30px; border-radius:7px; border:1px solid var(--line); background:#fff; display:grid; place-items:center; flex:none; }
.nk-stepper{ display:flex; align-items:center; gap:6px; font-weight:700; font-size:13px; }
.nk-stepper button{ width:26px; height:26px; border-radius:6px; border:1px solid var(--line); background:#fff; display:grid; place-items:center; }

/* barcode scanner */
.nk-scan{ position:fixed; inset:0; z-index:50; max-width:480px; margin:0 auto; background:#000; display:flex; flex-direction:column; }
.nk-scan video{ flex:1; min-height:0; width:100%; object-fit:cover; }
.nk-scan-bar{ display:flex; align-items:center; justify-content:space-between; gap:12px; padding:14px 16px; color:#fff; font-size:14px; font-weight:700; }
.nk-scan-frame{ position:absolute; left:50%; top:50%; width:70%; max-width:300px; aspect-ratio:3/2; transform:translate(-50%,-50%); border:3px solid var(--yellow); border-radius:14px; box-shadow:0 0 0 9999px rgba(0,0,0,.45); pointer-events:none; }

/* desktop / laptop layout */
@media (min-width:768px){
  .nk{
    align-items:center; padding:24px;
    background:
      radial-gradient(circle at 12% 8%, rgba(248,203,70,.22), transparent 28rem),
      linear-gradient(135deg,#eef2ed 0%,#e7ece8 100%);
  }
  .nk-frame{
    width:100%; max-width:1180px; min-height:calc(100dvh - 48px); max-height:calc(100dvh - 48px);
    border-radius:24px; overflow:hidden; box-shadow:0 18px 55px rgba(25,45,30,.18);
  }
  .nk-scroll{ overflow-y:auto; }
  .nk-header{ padding:18px 28px; }
  .nk-footer{ padding:14px 28px; }
  .nk-pad{ padding:28px 36px; }
  .nk-login{ width:100%; max-width:500px; margin:0 auto; padding-top:48px; }
  .nk-setup{ width:100%; max-width:760px; margin:0 auto; }
  .nk-home-top{ padding:34px 36px 24px; }
  .nk-shopper-discovery{ width:100%; max-width:1180px; margin:0 auto; padding:10px 36px 14px; }
  .nk-market-promo{ min-height:220px; border-radius:20px; }
  .nk-category-grid{ gap:20px; padding:24px 20px 12px; }
  .nk-category-art{ width:96px; height:96px; border-radius:24px; }
  .nk-category-icon{ font-size:42px; }
  .nk-category-label{ max-width:none; font-size:14px; }
  .nk-chips{ padding:14px 36px; }
  .nk-home-results{ padding:28px 36px 36px; }
  .nk-shop-content, .nk-request-alerts, .nk-dashboard-content{ width:100%; max-width:960px; margin:0 auto; }
  .nk-request{ width:100%; max-width:700px; margin:0 auto; }
  .nk-request-cta{ max-width:460px; }
  .nk-dash-top{ width:100%; max-width:860px; margin:0 auto; padding:28px 36px 20px; }
}

@media (min-width:960px){
  .nk-home-results{ display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:16px 18px; align-content:start; }
  .nk-home-results > .nk-section-head,
  .nk-home-results > .nk-empty{ grid-column:1 / -1; }
  .nk-home-results > .nk-item{ margin-bottom:0; }

  .nk-request-alerts{ display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:16px; align-content:start; }
  .nk-request-alerts > .nk-h2{ grid-column:1 / -1; }
  .nk-request-alerts > .nk-alert{ margin-bottom:0; }

  .nk-dashboard-content{ display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:16px 18px; align-content:start; }
  .nk-dashboard-content > .nk-radar,
  .nk-dashboard-content > .nk-inv-head{ grid-column:1 / -1; }
  .nk-dashboard-content > .nk-inv{ margin-bottom:0; }
}

@media (prefers-reduced-motion:reduce){
  .nk *{ transition:none !important; }
}
`;
